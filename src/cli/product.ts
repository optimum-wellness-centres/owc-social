import { cacheProductImages, searchProducts } from "../shopify/products.js";
import { fail } from "./util.js";

async function main() {
  const query = process.argv.slice(2).filter((a) => !a.startsWith("--")).join(" ");
  if (!query) throw new Error('Usage: pnpm product:get "magnesium glycinate" [--json] [--no-images]');
  const json = process.argv.includes("--json");
  const results = await searchProducts(query, 8);
  if (!results.length) throw new Error(`No products match "${query}".`);
  for (const p0 of results) {
    const p = process.argv.includes("--no-images") ? p0 : await cacheProductImages(p0);
    if (json) { console.log(JSON.stringify(p, null, 2)); continue; }
    console.log(`\n${p.title}  [${p.vendor}]  ${p.price?.min} ${p.price?.currency}\n  handle: ${p.handle}\n  NPN: ${p.facts.npn ?? "—"}  status: ${p.facts.regulatoryStatus ?? "—"}`);
    p.images.forEach((im, i) => console.log(`  image ${i + 1}: ${im.width}x${im.height} ${im.localPath ?? im.url}`));
  }
}
main().catch(fail);
