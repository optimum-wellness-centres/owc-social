import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import { parseAccountName } from "../config.js";
import { publishReelFlow } from "../instagram/publish-flow.js";
import { fail } from "./util.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    account: { type: "string", default: "ommc" },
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
  if (!source) throw new Error("Usage: pnpm instagram:publish <file.mp4> [--caption \"..\" | --caption-file f.txt] [--account ommc|owc] [--dry-run] [--yes]\n       pnpm instagram:publish-url <https://...mp4> [same options]");
  const caption = values["caption-file"] ? (await readFile(values["caption-file"], "utf8")).trim() : (values.caption ?? "");
  await publishReelFlow({ account: parseAccountName(values.account), source, isUrl: values.url || /^https?:\/\//.test(source), caption, dryRun: values["dry-run"], yes: values.yes, shareToFeed: !values["no-feed"] });
}
main().catch(fail);
