import { parseArgs } from "node:util";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { resolveProjectDir } from "../creative/project-dir.js";
import { publishReelFlow } from "../instagram/publish-flow.js";
import { fail } from "./util.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { project: { type: "string" }, caption: { type: "string" }, "dry-run": { type: "boolean", default: false }, yes: { type: "boolean", default: false }, "no-feed": { type: "boolean", default: false } },
});

/** Publish a rendered creative: `pnpm content:publish --project first-reel` or `pnpm content:publish generated/<dir>/reel.mp4`. */
async function main() {
  const ref = values.project ?? positionals[0];
  if (!ref) throw new Error("Usage: pnpm content:publish --project <name> | <path/to/reel.mp4> [--dry-run] [--yes]");
  const isFile = /\.(mp4|mov)$/i.test(ref);
  const dir = await resolveProjectDir(isFile ? ref.replace(/\/[^/]+$/, "") : ref);
  const video = isFile ? ref : join(dir, "reel.mp4");
  await stat(video).catch(() => { throw new Error(`${video} not found. Render first: pnpm creative:render <project>`); });
  const caption = values.caption ?? (await readFile(join(dir, "caption.txt"), "utf8").catch(() => "")).trim();
  if (!caption) throw new Error(`No caption: add ${join(dir, "caption.txt")} or pass --caption.`);
  await publishReelFlow({ source: video, caption, dryRun: values["dry-run"], yes: values.yes, shareToFeed: !values["no-feed"] });
}
main().catch(fail);
