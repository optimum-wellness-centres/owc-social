import { normalizeReel } from "../media/normalize.js";
import { validateVideo } from "../media/validate-video.js";
import { fail, printReport } from "./util.js";

async function main() {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error("Usage: pnpm reel:normalize <input> <output.mp4>");
  await normalizeReel(input, output);
  console.log(`\nValidating ${output}`);
  const r = await validateVideo(output);
  printReport(r);
  if (r.errors.length) process.exit(1);
}
main().catch(fail);
