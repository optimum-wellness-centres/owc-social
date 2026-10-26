import { join } from "node:path";
import { alphaBBox, cutoutPackshot, webpToPng } from "../../media/cutout.js";
import { cacheProductImages, getProductByHandle } from "../../shopify/products.js";
import type { Product } from "../../shopify/types.js";
import type { CreativeInput } from "../types.js";
import type { NpnData } from "../remotion/compositions/NpnEducation.js";
import { makeSoundtrack } from "../audio/soundtrack.js";
import type { ProjectBuild } from "./types.js";

/**
 * "What does an NPN mean?": deterministic Remotion motion + the real supplier packshots.
 * Packshot label coordinates (x/y/w/h, in the 1000px source) were located by eye on the original files.
 * labelNpn is the number read off the label image; the compliance check must match it to Shopify.
 */
/**
 * Grid: one ATP Lab 3-view packshot, a Metagenics bottle, a Younited (Unytii) bottle and one HD/LIFT tub. Hero: Myoprime.
 * `box` is the NPN text on the label in source-image pixels (found by eye on the original files).
 * `labelNpn` is what the label image actually prints; validateClaims requires it to equal Shopify's NPN.
 * Metagenics images are white-background JPGs, cut out by fal's mask applied to the original pixels.
 */
/** `box`/`labelNpn` are omitted when the render prints no NPN (no ring is drawn; the chip shows Shopify's NPN). */
interface Shot { handle: string; image: number; cutout?: boolean; size?: number; box?: { x: number; y: number; w: number; h: number }; labelNpn?: string }
const GRID: Shot[] = [
  { handle: "mind-mag-1", image: 1, box: { x: 432, y: 717, w: 86, h: 42 }, labelNpn: "80091599" },
  { handle: "zinc-a-g", image: 1, cutout: true, box: { x: 662, y: 1526, w: 210, h: 44 }, labelNpn: "80000498" },
  { handle: "nac-plus", image: 1, cutout: true, size: 1800, box: { x: 548, y: 1318, w: 204, h: 50 }, labelNpn: "80124055" },
  // LIFT/HD render: native transparent webp (converted to png), prints no NPN, so no ring.
  { handle: "pre-hd-black", image: 1, size: 1280 },
];
const HERO: Shot = { handle: "myoprime", image: 1, box: { x: 440, y: 650, w: 78, h: 40 }, labelNpn: "80079423" };
const ALL = [...GRID, HERO];

const EXPLAINER = [
  { title: "Reviewed by Health Canada", body: "An NPN is an 8-digit number that indicates the product has been reviewed and assessed." },
  { title: "No number, no review", body: "Without one on the label, Health Canada hasn't reviewed it for safety and efficacy." },
  { title: "A licence, not a promise", body: "It doesn't guarantee results for you." },
];
const LOOKUP_TITLE = "Licensed products are on public record.";
const LOOKUP_BODY = "Health Canada lists them in a public database, so the details can always be checked.";

const CAPTION = `What does an NPN actually mean? 🇨🇦

If a supplement is licensed for sale in Canada, the label carries a Natural Product Number: 8 digits, issued by Health Canada.

Health Canada says it indicates the product has been reviewed and assessed. No number on the label? Then Health Canada hasn't reviewed that product for safety and efficacy.

It's a licence, not a promise of results, but it's the first thing worth checking. Licensed products are on public record, so you can always look an NPN up in Health Canada's Licensed Natural Health Products Database.

Save this for your next trip down the supplement aisle.

#NPN #healthcanada #canadiansupplements`;

export async function buildFirstReel(): Promise<ProjectBuild> {
  const audioPath = "generated/audio/npn-soundtrack.wav";
  await makeSoundtrack(audioPath);
  const products: Product[] = [];
  const files: Array<{ from: string; to: string }> = [];
  const packs: NpnData["packshots"] = [];
  for (const s of ALL) {
    const p = await getProductByHandle(s.handle);
    if (!p) throw new Error(`Shopify product "${s.handle}" not found.`);
    const cached = await cacheProductImages(p);
    products.push(cached);
    const original = cached.images[s.image - 1]!.localPath!;
    const input = /\.webp$/i.test(original) ? await webpToPng(original) : original;
    const src = s.cutout ? await cutoutPackshot(input, join("generated/product-cache", s.handle, `cutout-${s.image}.png`)) : input;
    files.push({ from: src, to: `packshots/${s.handle}.png` });
    packs.push({ src: `packshots/${s.handle}.png`, srcSize: s.size ?? (s.cutout ? 2000 : 1000), npn: s.labelNpn ?? p.facts.npn!, box: s.box, bbox: await alphaBBox(src) });
  }
  const data: NpnData = {
    exampleNpn: GRID[0]!.labelNpn!,
    explainer: EXPLAINER,
    lookupTitle: LOOKUP_TITLE,
    lookupBody: LOOKUP_BODY,
    hero: packs[packs.length - 1]!,
    handle: "@optimum.mm.collective",
    packshots: packs.slice(0, GRID.length),
  };
  const input: CreativeInput = { template: "npn-education", hook: "Buying supplements in Canada?", format: "reel", durationSeconds: 24, audioPath, data: data as unknown as Record<string, unknown> };
  return {
    slug: "npn-reel",
    input,
    products: products.map((product, i) => ({ product, labelNpn: ALL[i]!.labelNpn })),
    files,
    texts: ["Buying supplements in Canada?", "Look for these", "Eight digits.", "Printed right on the label.", ...EXPLAINER.flatMap((e) => [e.title, e.body]), "Check the label.", LOOKUP_TITLE, LOOKUP_BODY, CAPTION],
    npnsShown: [data.exampleNpn, ...products.map((p) => p.facts.npn!)],
    caption: CAPTION,
    posterSeconds: 19.2,
    coverSeconds: 1.4,
  };
}
