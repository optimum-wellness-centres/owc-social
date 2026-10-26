import { InstagramClient, MetaApiError } from "./client.js";
import type { ContainerInfo, MediaInfo } from "./types.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface CreateReelOptions {
  igId: string;
  videoUrl: string;
  caption: string;
  shareToFeed?: boolean;
  thumbOffsetMs?: number;
}

export async function createReelContainer(client: InstagramClient, o: CreateReelOptions): Promise<string> {
  const res = await client.post<{ id: string }>(`${o.igId}/media`, {
    media_type: "REELS",
    video_url: o.videoUrl,
    caption: o.caption,
    share_to_feed: String(o.shareToFeed ?? true),
    ...(o.thumbOffsetMs !== undefined ? { thumb_offset: String(Math.round(o.thumbOffsetMs)) } : {}),
  });
  return res.id;
}

/** Docs suggest polling ~once a minute for up to 5 min; we poll faster at first and allow up to 10 min for big files. */
export async function waitForContainer(
  client: InstagramClient,
  containerId: string,
  opts: { intervalMs?: number; timeoutMs?: number; onTick?: (status: string, elapsedS: number) => void } = {},
): Promise<ContainerInfo> {
  const interval = opts.intervalMs ?? 5_000;
  const timeout = opts.timeoutMs ?? 10 * 60_000;
  const start = Date.now();
  while (true) {
    const info = await client.get<ContainerInfo>(containerId, { fields: "status_code,status" });
    opts.onTick?.(info.status_code, Math.round((Date.now() - start) / 1000));
    switch (info.status_code) {
      case "FINISHED":
        return info;
      case "ERROR":
        throw new Error(`Container processing failed: ${info.status ?? "no detail"}\n  ${explainContainerStatus(info.status)}`);
      case "EXPIRED":
        throw new Error("Container expired (not published within 24h). Create a new one.");
      case "PUBLISHED":
        return info;
      case "IN_PROGRESS":
        break;
    }
    if (Date.now() - start > timeout) throw new Error(`Timed out after ${timeout / 1000}s waiting for container ${containerId} (still IN_PROGRESS).`);
    await sleep(interval);
  }
}

function explainContainerStatus(status?: string): string {
  const s = (status ?? "").toLowerCase();
  if (s.includes("2207026") || s.includes("format") || s.includes("codec")) return "Invalid codec/format — run `pnpm reel:normalize` and retry.";
  if (s.includes("2207003") || s.includes("download") || s.includes("timeout")) return "Meta could not download the video in time. Check the URL is public, fast, and stays up during processing.";
  if (s.includes("2207057") || s.includes("thumbnail")) return "Thumbnail/cover problem.";
  return "Check video against Reel specs (`pnpm instagram:publish <file> --dry-run`).";
}

export async function publishContainer(client: InstagramClient, igId: string, containerId: string): Promise<string> {
  const res = await client.post<{ id: string }>(`${igId}/media_publish`, { creation_id: containerId });
  return res.id;
}

export async function getMedia(client: InstagramClient, mediaId: string): Promise<MediaInfo> {
  // The media can take a moment to become readable after publish.
  let last: unknown;
  for (let i = 0; i < 5; i++) {
    try {
      return await client.get<MediaInfo>(mediaId, { fields: "id,permalink,media_product_type,media_type,timestamp" });
    } catch (e) {
      last = e;
      if (!(e instanceof MetaApiError)) throw e;
      await sleep(3_000);
    }
  }
  throw last;
}
