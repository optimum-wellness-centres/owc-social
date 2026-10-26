import { execFile } from "node:child_process";
import { join, resolve } from "node:path";
import { resolveProjectDir } from "../creative/project-dir.js";
import { fail } from "./util.js";

async function main() {
  const ref = process.argv[2];
  if (!ref) throw new Error("Usage: pnpm creative:open <project>");
  const dir = await resolveProjectDir(ref);
  const file = resolve(join(dir, "reel.mp4"));
  console.log(file);
  execFile("open", [file]);
}
main().catch(fail);
