import { ArkClient, download, toImageInput } from "./client.js";
import type { AspectRatio, GenerateImageOptions } from "./types.js";

// Explicit pixel sizes per ratio (Seedream 4.x+ accepts 1K/2K/4K or WxH within ~1280x720..4096x4096 total pixels).
const SIZE: Record<AspectRatio, string> = {
  "9:16": "1440x2560",
  "4:5": "1792x2240",
  "1:1": "2048x2048",
  "16:9": "2560x1440",
  "3:4": "1728x2304",
  adaptive: "2K",
};

export async function generateImage(opts: GenerateImageOptions, client = new ArkClient()): Promise<{ path: string; model: string }> {
  const model = opts.fast ? client.cfg.BYTEDANCE_IMAGE_FAST_MODEL : client.cfg.BYTEDANCE_IMAGE_MODEL;
  const size = SIZE[opts.aspectRatio ?? "9:16"];
  console.log(`Seedream image → model=${model} size=${size} refs=${opts.referenceImages?.length ?? 0}`);
  const res = await client.request<{ data: Array<{ url?: string; b64_json?: string }>; usage?: unknown }>("POST", "/images/generations", {
    model,
    prompt: opts.prompt,
    size,
    output_format: "png",
    response_format: "url",
    watermark: false,
    sequential_image_generation: "disabled",
    ...(opts.referenceImages?.length ? { image: await Promise.all(opts.referenceImages.map(toImageInput)) } : {}),
  });
  const first = res.data[0];
  if (!first?.url) throw new Error("Ark returned no image URL.");
  // Result URLs are ephemeral: persist immediately.
  await download(first.url, opts.outPath);
  await client.log({ kind: "image", model, size, prompt: opts.prompt, out: opts.outPath, refs: opts.referenceImages ?? [], usage: res.usage });
  return { path: opts.outPath, model };
}
