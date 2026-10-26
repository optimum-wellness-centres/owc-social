import { createServer, type Server } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { basename } from "node:path";
import { debugEnabled } from "../config.js";

/** Anything that can turn a local file into a public URL. Swap for R2/S3 later without touching publish logic. */
export interface HostedMedia {
  url: string;
  close(): Promise<void>;
}
export interface MediaHost {
  host(filePath: string): Promise<HostedMedia>;
}

function haveCloudflared(): boolean {
  try {
    execFileSync("cloudflared", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function startStaticServer(filePath: string, size: number): Promise<{ server: Server; port: number }> {
  const server = createServer((req, res) => {
    if (debugEnabled()) console.error(`[debug] ${req.method} ${req.url} range=${req.headers.range ?? "-"} ua=${req.headers["user-agent"] ?? "-"}`);
    if (req.url?.split("?")[0] !== "/reel.mp4") {
      res.writeHead(404).end();
      return;
    }
    const base = { "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "no-store" };
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    if (range) {
      const start = range[1] ? Number(range[1]) : size - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end || start >= size) {
        res.writeHead(416, { "content-range": `bytes */${size}` }).end();
        return;
      }
      res.writeHead(206, { ...base, "content-length": end - start + 1, "content-range": `bytes ${start}-${end}/${size}` });
      if (req.method === "HEAD") return void res.end();
      createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { ...base, "content-length": size });
    if (req.method === "HEAD") return void res.end();
    createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve({ server, port: (server.address() as { port: number }).port }));
  });
}

function startQuickTunnel(port: number): Promise<{ proc: ChildProcess; url: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`], { stdio: ["ignore", "ignore", "pipe"] });
    let buf = "";
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error("cloudflared did not produce a tunnel URL within 30s."));
    }, 30_000);
    proc.stderr!.on("data", (d: Buffer) => {
      buf += d.toString();
      if (debugEnabled()) process.stderr.write(`[cloudflared] ${d}`);
      // Wait for registration, not just the URL banner: resolving the hostname early gets NXDOMAIN cached locally.
      const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(buf);
      if (m && buf.includes("Registered tunnel connection")) {
        clearTimeout(timer);
        resolve({ proc, url: m[0] });
      }
    });
    proc.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      reject(new Error(`cloudflared exited early (code ${code}).`));
    });
  });
}

/** Poll until the public URL actually serves the file (tunnel DNS can lag a few seconds). */
export async function waitForPublicUrl(url: string, timeoutMs = 20_000): Promise<boolean> {
  const start = Date.now();
  let lastErr = "";
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { method: "HEAD" });
      if (res.ok) return true;
      lastErr = `HTTP ${res.status}`;
    } catch (e) {
      lastErr = (e as Error).message;
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  console.warn(`  ⚠  Could not reach the public URL from this machine (${lastErr}). Continuing: Meta resolves it from its own network, and container status will tell us if it can't fetch it.`);
  return false;
}

/** Verify an already-hosted URL looks like something Meta can fetch. */
export async function checkRemoteUrl(url: string): Promise<string[]> {
  const warnings: string[] = [];
  if (!url.startsWith("https://")) warnings.push("URL is not HTTPS; Meta may reject it.");
  const res = await fetch(url, { method: "HEAD", redirect: "follow" }).catch((e) => {
    throw new Error(`Could not reach ${url}: ${(e as Error).message}`);
  });
  if (!res.ok) throw new Error(`URL returned HTTP ${res.status}. It must be publicly retrievable without auth.`);
  const type = res.headers.get("content-type") ?? "";
  if (!/video|octet-stream/.test(type)) warnings.push(`Content-Type is "${type}", expected video/mp4.`);
  return warnings;
}

export const cloudflareQuickTunnelHost: MediaHost = {
  async host(filePath) {
    if (!haveCloudflared()) throw new Error("cloudflared is not installed. Install with: brew install cloudflared");
    const { size } = await stat(filePath);
    const { server, port } = await startStaticServer(filePath, size);
    let tunnel: { proc: ChildProcess; url: string };
    try {
      tunnel = await startQuickTunnel(port);
    } catch (e) {
      server.close();
      throw e;
    }
    const url = `${tunnel.url}/reel.mp4`;
    const close = async () => {
      tunnel.proc.removeAllListeners("close");
      tunnel.proc.kill();
      await new Promise<void>((r) => server.close(() => r()));
    };
    try {
      console.log(`Hosting ${basename(filePath)} at ${url}`);
      await waitForPublicUrl(url);
    } catch (e) {
      await close();
      throw e;
    }
    return { url, close };
  },
};
