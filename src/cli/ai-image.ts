import { parseArgs } from "node:util";
import { generateImage } from "../ai/bytedance/index.js";
import { fail } from "./util.js";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { out: { type: "string" }, ratio: { type: "string", default: "9:16" }, fast: { type: "boolean", default: false }, ref: { type: "string", multiple: true } } });

async function main() {
  const prompt = positionals.join(" ");
  if (!prompt || !values.out) throw new Error('Usage: pnpm ai:image "prompt" --out generated/x.png [--ratio 9:16] [--fast] [--ref file]');
  const r = await generateImage({ prompt, outPath: values.out, aspectRatio: values.ratio as never, fast: values.fast, referenceImages: values.ref });
  console.log(`✓ ${r.path} (${r.model})`);
}
main().catch(fail);
