import { execFile } from "node:child_process";
import { copyFile, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { recordMismatches } from "../compliance/mismatch-log.js";
import { validateClaims } from "../compliance/validate-claims.js";
import { validateVideo } from "../media/validate-video.js";
import { projectDirFor } from "./project-dir.js";
import type { ProjectBuild } from "./projects/types.js";
import { FORMATS, type CompositionProps } from "./types.js";

const run = promisify(execFile);
const ENTRY = resolve("src/creative/remotion/index.ts");

export interface RenderOptions {
  project: string;
  /** Render only the thumbnail/frame at this second (fast iteration). */
  stillAt?: number;
  /** Extra metadata entries (e.g. generated assets from ByteDance). */
  generatedAssets?: Array<Record<string, unknown>>;
  /** Files to copy into the public dir in addition to the project's own. */
  extraFiles?: Array<{ from: string; to: string }>;
  onProgress?: (pct: number) => void;
}

export async function renderCreative(build: ProjectBuild, opts: RenderOptions) {
  const check = validateClaims({ texts: build.texts, products: build.products, npnsShown: build.npnsShown });
  const logged = await recordMismatches(check.mismatches);
  if (logged.length) console.log(`  ⚠  Logged ${logged.length} label/Shopify NPN mismatch(es) to compliance/label-mismatches.md`);
  if (!check.ok) throw new Error(`Claim validation failed:\n  - ${check.errors.join("\n  - ")}`);
  for (const w of check.warnings) console.log(`  ⚠  ${w}`);

  const dir = projectDirFor(build.slug);
  const pub = join(dir, "public");
  await rm(pub, { recursive: true, force: true });
  const assets: Record<string, string> = {};
  for (const f of [...build.files, ...(opts.extraFiles ?? [])]) {
    await mkdir(dirname(join(pub, f.to)), { recursive: true });
    await copyFile(f.from, join(pub, f.to));
    assets[f.to.replace(/\.[^.]+$/, "").split("/").pop()!] = f.to;
  }
  // Optional brand logo / soundtrack, picked up when present.
  for (const [key, path] of [["logo", "assets/brand/logo.png"], ["audio", build.input.audioPath ?? ""]] as const) {
    if (path && (await stat(path).then(() => true, () => false))) {
      const to = `${key}/${path.split("/").pop()}`;
      await mkdir(join(pub, key), { recursive: true });
      await copyFile(path, join(pub, to));
      assets[key] = to;
    }
  }

  const { product: _p, ...inputNoProduct } = build.input;
  const props: CompositionProps = { input: inputNoProduct, assets, data: build.input.data };
  await mkdir(dir, { recursive: true });

  console.log("Bundling…");
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir: pub });
  const composition = await selectComposition({ serveUrl, id: build.input.template, inputProps: props as unknown as Record<string, unknown> });
  const fmt = FORMATS[build.input.format];

  const thumb = join(dir, "thumbnail.png");
  await renderStill({ composition, serveUrl, output: thumb, frame: Math.round(build.posterSeconds * fmt.fps), inputProps: props as unknown as Record<string, unknown> });
  if (opts.stillAt !== undefined) {
    const out = join(dir, `still-${opts.stillAt}s.png`);
    await renderStill({ composition, serveUrl, output: out, frame: Math.round(opts.stillAt * fmt.fps), inputProps: props as unknown as Record<string, unknown> });
    return { dir, still: out };
  }

  console.log(`Rendering ${composition.width}x${composition.height} @ ${composition.fps}fps, ${composition.durationInFrames} frames…`);
  const raw = join(dir, "reel.raw.mp4");
  await renderMedia({
    composition, serveUrl, outputLocation: raw, codec: "h264", inputProps: props as unknown as Record<string, unknown>,
    pixelFormat: "yuv420p", crf: 16, x264Preset: "slow", colorSpace: "bt709",
    onProgress: ({ progress }) => opts.onProgress?.(progress),
  });

  // Faststart + ensure an AAC track exists so every downstream consumer behaves the same.
  const reel = join(dir, "reel.mp4");
  const hasAudio = Boolean(assets.audio);
  await run("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, ...(hasAudio ? [] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]), "-map", "0:v", "-map", hasAudio ? "0:a?" : "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", reel]);
  await rm(raw);

  await writeFile(join(dir, "caption.txt"), build.caption + "\n");
  const report = await validateVideo(reel);
  const metadata = {
    project: opts.project,
    slug: build.slug,
    createdAt: new Date().toISOString(),
    topic: build.input.hook,
    coverSeconds: build.coverSeconds,
    template: build.input.template,
    products: build.products.map(({ product, labelNpn }) => ({ id: product.id, handle: product.handle, title: product.title, vendor: product.vendor, npn: product.facts.npn, labelNpn, regulatoryStatus: product.facts.regulatoryStatus, imageUsed: product.images[0]?.url })),
    generatedAssets: opts.generatedAssets ?? [],
    claimsUsed: check.claimsUsed,
    renderSettings: { format: build.input.format, width: composition.width, height: composition.height, fps: composition.fps, frames: composition.durationInFrames, codec: "h264", crf: 16, audio: hasAudio ? assets.audio : "silent AAC track" },
    validation: report,
  };
  await writeFile(join(dir, "metadata.json"), JSON.stringify(metadata, null, 2) + "\n");
  return { dir, reel, thumb, report };
}
