import { confirm } from "../../cli/util.js";
import { ArkClient, download, toImageInput } from "./client.js";
import type { GenerateVideoOptions, VideoTask } from "./types.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Seedance image-to-video / text-to-video. Asynchronous: create task → poll → download.
 * Prints exactly what will be billed and asks first, unless opts.yes.
 */
export async function generateVideo(opts: GenerateVideoOptions, client = new ArkClient()): Promise<{ path: string; model: string; taskId: string }> {
  const model = opts.fast ? client.cfg.BYTEDANCE_VIDEO_FAST_MODEL : client.cfg.BYTEDANCE_VIDEO_MODEL;
  if (opts.firstFrame && opts.referenceImages?.length) throw new Error("Ark doesn't allow mixing first/last-frame and reference-image modes.");

  const inputs = [opts.firstFrame && "first_frame", opts.lastFrame && "last_frame", ...(opts.referenceImages ?? []).map(() => "reference_image")].filter(Boolean);
  console.log(`\nSeedance video generation (billed):\n  Model:      ${model}\n  Duration:   ${opts.duration ?? 5}s\n  Resolution: ${opts.resolution ?? "720p"} (${opts.aspectRatio ?? "9:16"})\n  Audio:      ${opts.generateAudio ? "generated" : "none"}\n  Inputs:     ${inputs.length ? inputs.join(", ") : "text only"}\n  Prompt:     ${opts.prompt.slice(0, 160)}${opts.prompt.length > 160 ? "…" : ""}\n  (Price isn't exposed by the API; check the BytePlus console. Results are logged to generated/ai-ledger.jsonl.)`);
  if (!opts.yes && !(await confirm("Run this generation?"))) throw new Error("Cancelled; nothing was generated.");

  const content: Array<Record<string, unknown>> = [{ type: "text", text: opts.prompt }];
  if (opts.firstFrame) content.push({ type: "image_url", image_url: { url: await toImageInput(opts.firstFrame) }, role: "first_frame" });
  if (opts.lastFrame) content.push({ type: "image_url", image_url: { url: await toImageInput(opts.lastFrame) }, role: "last_frame" });
  for (const r of opts.referenceImages ?? []) content.push({ type: "image_url", image_url: { url: await toImageInput(r) }, role: "reference_image" });

  const created = await client.request<{ id: string }>("POST", "/contents/generations/tasks", {
    model,
    content,
    ratio: opts.aspectRatio ?? "9:16",
    duration: opts.duration ?? 5,
    resolution: opts.resolution ?? "720p",
    generate_audio: opts.generateAudio ?? false,
    watermark: false,
  });
  console.log(`  Task ${created.id} created`);

  const start = Date.now();
  let task: VideoTask;
  while (true) {
    task = await client.request<VideoTask>("GET", `/contents/generations/tasks/${created.id}`);
    process.stdout.write(`  [${Math.round((Date.now() - start) / 1000)}s] ${task.status}   \r`);
    if (["succeeded", "failed", "expired", "cancelled"].includes(task.status)) break;
    if (Date.now() - start > 15 * 60_000) throw new Error(`Timed out waiting for task ${created.id}.`);
    await sleep(8_000);
  }
  console.log();
  await client.log({ kind: "video", model, taskId: created.id, status: task.status, duration: opts.duration ?? 5, resolution: opts.resolution ?? "720p", prompt: opts.prompt, usage: task.usage, out: opts.outPath });
  if (task.status !== "succeeded" || !task.content?.video_url) throw new Error(`Video task ${task.status}: ${task.error?.message ?? "no detail"} (${task.error?.code ?? "?"})`);
  await download(task.content.video_url, opts.outPath);
  return { path: opts.outPath, model, taskId: created.id };
}
