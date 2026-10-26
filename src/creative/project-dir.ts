import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export const GENERATED = "generated";

export const projectDirFor = (slug: string, date = new Date()) => join(GENERATED, `${date.toISOString().slice(0, 10)}-${slug}`);

/** Accepts a directory path, a "YYYY-MM-DD-slug" name, or a project name ("first-reel"); returns the newest match. */
export async function resolveProjectDir(ref: string): Promise<string> {
  if (ref.includes("/")) return ref.replace(/\/(reel\.mp4)?$/, "");
  const names = (await readdir(GENERATED).catch(() => [])).sort().reverse();
  for (const n of names) {
    if (n === ref) return join(GENERATED, n);
    try {
      const meta = JSON.parse(await readFile(join(GENERATED, n, "metadata.json"), "utf8")) as { project?: string };
      if (meta.project === ref) return join(GENERATED, n);
    } catch {
      /* not a project dir */
    }
  }
  throw new Error(`No generated project matches "${ref}". Run \`pnpm creative:render ${ref}\` first.`);
}
