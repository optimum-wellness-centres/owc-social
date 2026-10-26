import { createInterface } from "node:readline/promises";
import type { VideoReport } from "../media/validate-video.js";

export function printReport(r: VideoReport) {
  for (const [k, v] of Object.entries(r.info)) console.log(`  ${k.padEnd(9)} ${v}`);
  for (const w of r.warnings) console.log(`  ⚠  ${w}`);
  for (const e of r.errors) console.log(`  ✗  ${e}`);
}

export async function confirm(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${question} [y/N] `);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

export function fail(e: unknown): never {
  console.error(`\n✗ ${(e as Error).message}`);
  if (process.env.DEBUG === "1") console.error((e as Error).stack);
  process.exit(1);
}
