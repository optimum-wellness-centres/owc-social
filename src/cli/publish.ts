import { parseArgs } from "node:util";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../config.js";
import { InstagramClient } from "../instagram/client.js";
import { getMe } from "../instagram/auth.js";
import { createReelContainer, getMedia, publishContainer, waitForContainer } from "../instagram/publish-reel.js";
import { validateVideo } from "../media/validate-video.js";
import { checkRemoteUrl, cloudflareQuickTunnelHost, type HostedMedia } from "../media/host-media.js";
import { confirm, fail, printReport } from "./util.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: "boolean", default: false },
    caption: { type: "string" },
    "caption-file": { type: "string" },
    "dry-run": { type: "boolean", default: false },
    yes: { type: "boolean", default: false },
    "no-feed": { type: "boolean", default: false },
  },
});

async function main() {
  const source = positionals[0];
  if (!source) throw new Error("Usage: pnpm instagram:publish <file.mp4> [--caption \"..\" | --caption-file f.txt] [--dry-run] [--yes]\n       pnpm instagram:publish-url <https://...mp4> [same options]");
  const isUrl = values.url || /^https?:\/\//.test(source);

  const caption = values["caption-file"] ? (await readFile(values["caption-file"], "utf8")).trim() : (values.caption ?? "");
  if (caption.length > 2200) throw new Error(`Caption is ${caption.length} chars; limit is 2200.`);
  const hashtags = caption.match(/#\w+/g)?.length ?? 0;
  if (hashtags > 30) throw new Error(`Caption has ${hashtags} hashtags; limit is 30.`);
  const shareToFeed = !values["no-feed"];

  const cfg = loadConfig({ requireAccountId: true });
  const client = new InstagramClient(cfg);
  const igId = cfg.INSTAGRAM_ACCOUNT_ID!;
  const me = await getMe(client);
  if (me.user_id !== igId) throw new Error(`INSTAGRAM_ACCOUNT_ID (${igId}) does not match token's account (${me.user_id}).`);

  // 1. Validate the video (download remote URLs to a temp file for inspection).
  let localPath = source;
  let tmp: string | undefined;
  if (isUrl) {
    console.log("Checking remote URL…");
    for (const w of await checkRemoteUrl(source)) console.log(`  ⚠  ${w}`);
    tmp = await mkdtemp(join(tmpdir(), "ommc-"));
    localPath = join(tmp, "remote.mp4");
    const res = await fetch(source);
    await writeFile(localPath, Buffer.from(await res.arrayBuffer()));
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
  if (values["dry-run"]) {
    console.log(`\n✓ Dry run OK — nothing was posted.${summary}`);
    return;
  }

  // 2. Make the video public.
  let hosted: HostedMedia | undefined;
  const videoUrl = isUrl ? source : (hosted = await cloudflareQuickTunnelHost.host(source)).url;
  try {
    // 3. Create container and wait for processing.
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
    if (!values.yes && !(await confirm("Publish this Reel to Instagram now?"))) {
      console.log("Aborted. Container left unpublished (expires in 24h).");
      return;
    }
    const mediaId = await publishContainer(client, igId, containerId);
    const media = await getMedia(client, mediaId);
    console.log(`\n✓ Published!\n  Media ID:  ${media.id}\n  Type:      ${media.media_product_type ?? media.media_type}\n  Permalink: ${media.permalink ?? "(not available yet)"}`);
  } finally {
    await hosted?.close();
  }
}

main().catch(fail);
