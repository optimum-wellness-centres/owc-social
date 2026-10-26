import { execFile } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, extname } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const exists = (p: string) => stat(p).then(() => true, () => false);

/**
 * Cut a packshot out of its (white) background. fal's BiRefNet provides the *mask only*; ffmpeg's alphamerge
 * applies that mask to the ORIGINAL pixels, so the label, logo and dosage text are never regenerated or altered.
 * A 1px erode + slight blur removes the white halo against dark backgrounds. Cached on disk.
 */
export async function cutoutPackshot(inputPath: string, outPath: string, opts: { force?: boolean } = {}): Promise<string> {
  if (!opts.force && (await exists(outPath))) return outPath;
  await mkdir(dirname(outPath), { recursive: true });
  const maskPath = outPath.replace(/\.png$/, ".mask.png");
  if (opts.force || !(await exists(maskPath))) await fetchMask(inputPath, maskPath);

  // The model can't tell white label areas from a white backdrop and punches holes in them. Keep only its OUTER
  // silhouette: anything not reachable from the image border through (near-)transparent pixels is solid product.
  const { w, h, alpha } = await readAlpha(maskPath);
  const outside = new Uint8Array(w * h);
  const stack: number[] = [];
  const seed = (i: number) => { if (alpha[i]! < 250 && !outside[i]) { outside[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    if (x > 0) seed(i - 1);
    if (x < w - 1) seed(i + 1);
    if (i >= w) seed(i - w);
    if (i < w * (h - 1)) seed(i + w);
  }
  const filled = Buffer.alloc(w * h);
  let holes = 0;
  for (let i = 0; i < w * h; i++) {
    // Outside-connected pixels keep the model's soft edge; everything enclosed by the silhouette becomes fully opaque.
    if (!outside[i]) { if (alpha[i]! < 255) holes++; filled[i] = 255; } else filled[i] = alpha[i]!;
  }
  console.log(`  cutout ${w}x${h}: filled ${holes} enclosed pixels`);
  const rawPath = outPath.replace(/\.png$/, ".filled.gray");
  await writeFile(rawPath, filled);
  await run("ffmpeg", ["-y", "-loglevel", "error", "-i", inputPath, "-f", "rawvideo", "-pix_fmt", "gray", "-s", `${w}x${h}`, "-i", rawPath, "-filter_complex", "[1:v]erosion,gblur=sigma=0.8[a];[0:v]format=rgb24[c];[c][a]alphamerge", "-frames:v", "1", outPath]);
  return outPath;
}

async function fetchMask(inputPath: string, maskPath: string) {
  const key = process.env.FAL_KEY;
  if (!key) throw new Error("FAL_KEY is not set (needed once per product to cut out a white-background packshot).");
  const mime = extname(inputPath).toLowerCase() === ".png" ? "image/png" : "image/jpeg";
  const data = `data:${mime};base64,${(await readFile(inputPath)).toString("base64")}`;
  console.log(`  fal BiRefNet mask: ${inputPath}`);
  const res = await fetch("https://fal.run/fal-ai/birefnet/v2", {
    method: "POST",
    headers: { authorization: `Key ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ image_url: data, model: "General Use (Heavy)", operating_resolution: "2048x2048", output_format: "png", refine_foreground: true }),
  });
  if (!res.ok) throw new Error(`fal cutout failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  const url = ((await res.json()) as { image?: { url?: string } }).image?.url;
  if (!url) throw new Error("fal returned no image.");
  await writeFile(maskPath, Buffer.from(await (await fetch(url)).arrayBuffer()));
}

async function readAlpha(pngPath: string): Promise<{ w: number; h: number; alpha: Buffer }> {
  const { stdout: dims } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", pngPath]);
  const [w, h] = dims.trim().split(",").map(Number) as [number, number];
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", pngPath, "-vf", "alphaextract,format=gray", "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: w * h + 1024 });
  return { w, h, alpha: stdout };
}

/** Visible bounds of a PNG's alpha (x0,y0,x1,y1), read from the raw alpha plane. */
export async function alphaBBox(pngPath: string, threshold = 40): Promise<{ x0: number; y0: number; x1: number; y1: number }> {
  const { w, h, alpha: stdout } = await readAlpha(pngPath);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (stdout[y * w + x]! > threshold) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error(`${pngPath} has no visible pixels.`);
  return { x0, y0, x1, y1 };
}

/** Chrome renders webp fine, but a .png in the public dir keeps everything uniform. Pixels (incl. alpha) are unchanged. */
export async function webpToPng(webpPath: string): Promise<string> {
  const out = webpPath.replace(/\.webp$/i, ".png");
  if (!(await exists(out))) await run("ffmpeg", ["-y", "-loglevel", "error", "-i", webpPath, "-frames:v", "1", out]);
  return out;
}
