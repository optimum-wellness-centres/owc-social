import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { confirm, printReport } from "../cli/util.js";
import { loadConfig } from "../config.js";
import { checkRemoteUrl, cloudflareQuickTunnelHost, type HostedMedia } from "../media/host-media.js";
import { validateVideo } from "../media/validate-video.js";
import { getMe } from "./auth.js";
import { InstagramClient } from "./client.js";
import { createReelContainer, getMedia, publishContainer, waitForContainer } from "./publish-reel.js";

export interface PublishOptions {
  /** Local .mp4/.mov path, or an https URL when `isUrl`. */
  source: string;
  isUrl?: boolean;
  caption: string;
  dryRun?: boolean;
  yes?: boolean;
  shareToFeed?: boolean;
}

/** The one place a Reel gets published. Used by `instagram:publish`, `instagram:publish-url` and `content:publish`. */
export async function publishReelFlow(o: PublishOptions) {
  const { source, caption } = o;
  const isUrl = o.isUrl ?? /^https?:\/\//.test(source);
  if (caption.length > 2200) throw new Error(`Caption is ${caption.length} chars; limit is 2200.`);
  const hashtags = caption.match(/#\w+/g)?.length ?? 0;
  if (hashtags > 30) throw new Error(`Caption has ${hashtags} hashtags; limit is 30.`);
  const shareToFeed = o.shareToFeed ?? true;

  const cfg = loadConfig({ requireAccountId: true });
  const client = new InstagramClient(cfg);
  const igId = cfg.INSTAGRAM_ACCOUNT_ID!;
  const me = await getMe(client);
  if (me.user_id !== igId) throw new Error(`INSTAGRAM_ACCOUNT_ID (${igId}) does not match token's account (${me.user_id}).`);

  // 1. Validate (download remote URLs to a temp file for inspection).
  let localPath = source;
  let tmp: string | undefined;
  if (isUrl) {
    console.log("Checking remote URL…");
    for (const w of await checkRemoteUrl(source)) console.log(`  ⚠  ${w}`);
    tmp = await mkdtemp(join(tmpdir(), "ommc-"));
    localPath = join(tmp, "remote.mp4");
    await writeFile(localPath, Buffer.from(await (await fetch(source)).arrayBuffer()));
  }
  console.log(`\nValidating ${source}`);
  const report = await validateVideo(localPath);
  printReport(report);
  if (tmp) await rm(tmp, { recursive: true, force: true });
  if (report.errors.length) throw new Error("Video does not meet Reel specs (see ✗ above). Fix with `pnpm reel:normalize`.");

  const summary = `
Account:       @${me.username} (${igId})
Caption:       ${caption ? caption.split("\n")[0]!.slice(0, 100) + (caption.length > 100 ? "…" : "") + `  [${caption.length} chars]` : "(none)"}
Video:         ${source}
share_to_feed: ${shareToFeed}`;
  if (o.dryRun) {
    console.log(`\n✓ Dry run OK — nothing was posted.${summary}`);
    return null;
  }

  // 2. Public URL.
  let hosted: HostedMedia | undefined;
  const videoUrl = isUrl ? source : (hosted = await cloudflareQuickTunnelHost.host(source)).url;
  try {
    // 3. Container + processing.
    const containerId = await createReelContainer(client, { igId, videoUrl, caption, shareToFeed });
    console.log(`Container created: ${containerId}`);
    let lastStatus = "";
    await waitForContainer(client, containerId, {
      onTick: (s, t) => {
        if (s !== lastStatus || t % 30 < 5) console.log(`  [${t}s] ${s}`);
        lastStatus = s;
      },
    });
    console.log("✓ Meta finished processing the video");

    // 4. Confirm, then publish.
    console.log(`\nAbout to PUBLISH:${summary}\n`);
    if (!o.yes && !(await confirm("Publish this Reel to Instagram now?"))) {
      console.log("Aborted. Container left unpublished (expires in 24h).");
      return null;
    }
    const mediaId = await publishContainer(client, igId, containerId);
    const media = await getMedia(client, mediaId);
    console.log(`\n✓ Published!\n  Media ID:  ${media.id}\n  Type:      ${media.media_product_type ?? media.media_type}\n  Permalink: ${media.permalink ?? "(not available yet)"}`);
    return media;
  } finally {
    await hosted?.close();
  }
}
