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
const SHOTS = [
  { handle: "mind-mag-1", image: 1, box: { x: 432, y: 716, w: 86, h: 46 }, labelNpn: "80091599" },
  { handle: "myoprime", image: 1, box: { x: 440, y: 650, w: 78, h: 40 }, labelNpn: "80079423" },
];

const EXPLAINER = [
  { title: "Reviewed by Health Canada", body: "An NPN is an 8-digit number that indicates the product has been reviewed and assessed." },
  { title: "No number, no review", body: "Without one on the label, Health Canada hasn't reviewed it for safety and efficacy." },
  { title: "A licence, not a promise", body: "It doesn't guarantee results for you." },
];
const LOOKUP = "Then search the number in Health Canada's licensed natural health products database.";

const CAPTION = `What does an NPN actually mean? 🇨🇦

If a supplement is licensed for sale in Canada, the label carries a Natural Product Number: 8 digits, issued by Health Canada.

Health Canada says it indicates the product has been reviewed and assessed. No number on the label? Then Health Canada hasn't reviewed that product for safety and efficacy.

It's a licence, not a promise of results, but it's the first thing worth checking. You can search any NPN in Health Canada's Licensed Natural Health Products Database.

Save this for your next trip down the supplement aisle.

#NPN #healthcanada #canadiansupplements`;

export async function buildFirstReel(): Promise<ProjectBuild> {
  const audioPath = "generated/audio/npn-soundtrack.wav";
  await makeSoundtrack(audioPath);
  const products: Product[] = [];
  for (const s of SHOTS) {
    const p = await getProductByHandle(s.handle);
    if (!p) throw new Error(`Shopify product "${s.handle}" not found.`);
    products.push(await cacheProductImages(p));
  }
  const data: NpnData = {
    exampleNpn: SHOTS[0]!.labelNpn,
    explainer: EXPLAINER,
    lookup: LOOKUP,
    handle: "@optimum.mm.collective",
    packshots: SHOTS.map((s, i) => ({ src: `packshots/${s.handle}.png`, srcSize: 1000, npn: s.labelNpn, box: s.box })),
  };
  const input: CreativeInput = { template: "npn-education", hook: "Buying supplements in Canada?", format: "reel", durationSeconds: 19, audioPath, data: data as unknown as Record<string, unknown> };
  return {
    slug: "npn-reel",
    input,
    products: products.map((product, i) => ({ product, labelNpn: SHOTS[i]!.labelNpn })),
    files: SHOTS.map((s, i) => ({ from: products[i]!.images[s.image - 1]!.localPath!, to: `packshots/${s.handle}.png` })),
    texts: ["Buying supplements in Canada?", "Look for these", "Eight digits.", "Printed right on the label.", ...EXPLAINER.flatMap((e) => [e.title, e.body]), "Check the label.", LOOKUP, CAPTION],
    npnsShown: [data.exampleNpn, ...SHOTS.map((s) => s.labelNpn)],
    caption: CAPTION,
    posterSeconds: 15.9,
  };
}
