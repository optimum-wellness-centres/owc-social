import { parseArgs } from "node:util";
import { PROJECTS } from "../creative/projects/index.js";
import { renderCreative } from "../creative/render.js";
import { fail, printReport } from "./util.js";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { still: { type: "string" } } });

async function main() {
  const name = positionals[0];
  if (!name || !PROJECTS[name]) throw new Error(`Usage: pnpm creative:render <${Object.keys(PROJECTS).join("|")}> [--still <seconds>]`);
  const build = await PROJECTS[name]!();
  let last = -1;
  const res = await renderCreative(build, {
    project: name,
    stillAt: values.still ? Number(values.still) : undefined,
    onProgress: (p) => { const pct = Math.floor(p * 10) * 10; if (pct !== last) { last = pct; process.stdout.write(`  ${pct}%\r`); } },
  });
  if ("still" in res) return void console.log(`\nStill: ${res.still}`);
  console.log(`\n✓ Rendered ${res.dir}/\n  reel.mp4, thumbnail.png, caption.txt, metadata.json`);
  printReport(res.report!);
  if (res.report!.errors.length) process.exit(1);
}
main().catch(fail);
