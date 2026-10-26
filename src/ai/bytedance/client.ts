import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname, extname } from "node:path";
import { debugEnabled, loadArkConfig, type ArkConfig } from "../../config.js";

export class ArkError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

const LEDGER = "generated/ai-ledger.jsonl";

/** Thin REST client for Volcano/BytePlus Ark. Auth is a bearer API key. */
export class ArkClient {
  readonly cfg: ArkConfig;
  constructor(cfg: ArkConfig = loadArkConfig()) {
    this.cfg = cfg;
  }

  async request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    if (debugEnabled()) console.error(`[debug] ark ${method} ${path} ${body ? JSON.stringify(redactBody(body)) : ""}`);
    const res = await fetch(`${this.cfg.ARK_BASE_URL}${path}`, {
      method,
      headers: { authorization: `Bearer ${this.cfg.ARK_API_KEY}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (debugEnabled()) console.error(`[debug] <- ${res.status} ${text.slice(0, 600)}`);
    let json: { error?: { code?: string; message?: string } } & Record<string, unknown> = {};
    try {
      json = JSON.parse(text);
    } catch {
      /* non-JSON */
    }
    if (!res.ok || json.error) {
      const e = json.error;
      throw new ArkError(explainArkError(res.status, e?.code, e?.message ?? text.slice(0, 200)), res.status, e?.code);
    }
    return json as T;
  }

  /** Append a line to the ledger so every generative call is auditable. */
  async log(entry: Record<string, unknown>) {
    await mkdir(dirname(LEDGER), { recursive: true });
    await appendFile(LEDGER, JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
  }
}

function redactBody(b: unknown): unknown {
  return JSON.parse(JSON.stringify(b, (_k, v) => (typeof v === "string" && v.startsWith("data:") ? `${v.slice(0, 30)}…(${v.length} chars)` : v)));
}

function explainArkError(status: number, code?: string, msg?: string): string {
  const m = `${code ?? status}: ${msg}`;
  if (status === 401 || /auth|api.?key/i.test(code ?? "")) return `Ark rejected the API key (${m}). Check ARK_API_KEY and that ARK_BASE_URL matches the key's region.`;
  if (/ModelNotOpen|not.*activated|NotFound/i.test(code ?? "")) return `Model not available to this account (${m}). Check BYTEDANCE_*_MODEL in .env.`;
  if (/InputImageSensitive|SensitiveContent|Moderation/i.test(code ?? "")) return `Blocked by Ark content moderation (${m}).`;
  if (status === 429) return `Ark rate limit / quota (${m}).`;
  return `Ark error ${m}`;
}

/** Local path → data URI; URLs and data URIs pass through. */
export async function toImageInput(ref: string): Promise<string> {
  if (/^(https?:|data:|asset:)/.test(ref)) return ref;
  const ext = extname(ref).slice(1).toLowerCase().replace("jpg", "jpeg");
  return `data:image/${ext};base64,${(await readFile(ref)).toString("base64")}`;
}

export async function download(url: string, outPath: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status}) for ${url.slice(0, 80)}…`);
  await mkdir(dirname(outPath), { recursive: true });
  const { writeFile } = await import("node:fs/promises");
  await writeFile(outPath, Buffer.from(await res.arrayBuffer()));
}
