import { appendFile, readFile, mkdir } from "node:fs/promises";

const FILE = "compliance/label-mismatches.md";

export interface Mismatch {
  handle: string;
  title: string;
  labelNpn: string;
  shopifyNpn: string;
  imageUrl?: string;
}

/** Append a row to the open-mismatches table unless this handle/label NPN pair is already listed. */
export async function recordMismatches(items: Mismatch[], how = "flagged by validateClaims during render"): Promise<string[]> {
  if (!items.length) return [];
  await mkdir("compliance", { recursive: true });
  const md = await readFile(FILE, "utf8").catch(() => "");
  const added: string[] = [];
  for (const m of items) {
    if (md.includes(`\`${m.handle}\``) && md.includes(m.labelNpn)) continue;
    const row = `| ${new Date().toISOString().slice(0, 10)} | ${m.title} (\`${m.handle}\`) | ${m.labelNpn} | ${m.shopifyNpn} | ${m.imageUrl ? `[image](${m.imageUrl})` : "—"} | ${how} |`;
    // Insert after the last row of the "Open" table (the line before "## Resolved").
    const idx = md.indexOf("\n## Resolved");
    if (idx === -1) await appendFile(FILE, `\n${row}\n`);
    else {
      const { writeFile } = await import("node:fs/promises");
      const cur = await readFile(FILE, "utf8");
      const at = cur.indexOf("\n## Resolved");
      await writeFile(FILE, `${cur.slice(0, at).trimEnd()}\n${row}\n${cur.slice(at)}`);
    }
    added.push(m.handle);
  }
  return added;
}
