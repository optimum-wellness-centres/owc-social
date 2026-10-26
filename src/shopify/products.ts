import { createWriteStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { join } from "node:path";
import { loadShopifyConfig } from "../config.js";
import { ShopifyClient } from "./client.js";
import type { Product, ProductImage } from "./types.js";

const PRODUCT_FIELDS = `
  id handle title vendor description tags
  priceRangeV2 { minVariantPrice { amount currencyCode } maxVariantPrice { amount currencyCode } }
  featuredMedia { preview { image { url width height altText } } }
  media(first: 20) { nodes { mediaContentType ... on MediaImage { image { url width height altText } } } }
  variants(first: 20) { nodes { id title sku price } }
  metafields(first: 50) { nodes { namespace key value } }
`;

interface RawProduct {
  id: string; handle: string; title: string; vendor: string; description: string; tags: string[];
  priceRangeV2: { minVariantPrice: { amount: string; currencyCode: string }; maxVariantPrice: { amount: string } };
  featuredMedia?: { preview?: { image?: { url: string; width: number; height: number; altText?: string } } };
  media: { nodes: Array<{ mediaContentType: string; image?: { url: string; width: number; height: number; altText?: string } }> };
  variants: { nodes: Array<{ id: string; title: string; sku?: string; price: string }> };
  metafields: { nodes: Array<{ namespace: string; key: string; value: string }> };
}

const img = (i?: { url: string; width: number; height: number; altText?: string }): ProductImage | undefined =>
  i && { url: i.url, width: i.width, height: i.height, alt: i.altText ?? undefined };

function normalize(r: RawProduct): Product {
  const metafields = Object.fromEntries(r.metafields.nodes.map((m) => [`${m.namespace}.${m.key}`, m.value]));
  return {
    id: r.id, handle: r.handle, title: r.title, vendor: r.vendor, description: r.description, tags: r.tags,
    price: { min: r.priceRangeV2.minVariantPrice.amount, max: r.priceRangeV2.maxVariantPrice.amount, currency: r.priceRangeV2.minVariantPrice.currencyCode },
    featuredImage: img(r.featuredMedia?.preview?.image),
    images: r.media.nodes.filter((m) => m.mediaContentType === "IMAGE").map((m) => img(m.image)!).filter(Boolean),
    variants: r.variants.nodes,
    metafields,
    facts: {
      npn: /^\d{8}$/.test(metafields["supplement.npn"] ?? "") ? metafields["supplement.npn"] : undefined,
      regulatoryStatus: metafields["compliance.regulatory_status"],
      recommendedUse: metafields["supplement.recommended_use"],
      medicinalIngredients: metafields["supplement.medicinal_ingredients"],
      cautions: metafields["supplement.cautions_warnings"],
    },
  };
}

export async function searchProducts(query: string, first = 10): Promise<Product[]> {
  const client = new ShopifyClient(loadShopifyConfig());
  const data = await client.graphql<{ products: { nodes: RawProduct[] } }>(
    `query($q: String!, $first: Int!) { products(first: $first, query: $q) { nodes { ${PRODUCT_FIELDS} } } }`,
    { q: query, first },
  );
  return data.products.nodes.map(normalize);
}

export async function getProductByHandle(handle: string): Promise<Product | null> {
  const client = new ShopifyClient(loadShopifyConfig());
  const data = await client.graphql<{ productByHandle: RawProduct | null }>(
    `query($h: String!) { productByHandle(handle: $h) { ${PRODUCT_FIELDS} } }`,
    { h: handle },
  );
  return data.productByHandle ? normalize(data.productByHandle) : null;
}

/** Download every product image at full resolution into a cache dir. Never modifies sources. */
export async function cacheProductImages(p: Product, dir = "generated/product-cache"): Promise<Product> {
  const out = join(dir, p.handle);
  await mkdir(out, { recursive: true });
  const images = await Promise.all(
    p.images.map(async (im, i) => {
      const ext = new URL(im.url).pathname.split(".").pop() ?? "jpg";
      const path = join(out, `${String(i + 1).padStart(2, "0")}.${ext}`);
      const exists = await stat(path).then(() => true, () => false);
      if (!exists) {
        const res = await fetch(im.url);
        if (!res.ok || !res.body) throw new Error(`Could not download ${im.url} (HTTP ${res.status})`);
        await pipeline(Readable.fromWeb(res.body as never), createWriteStream(path));
      }
      return { ...im, localPath: path };
    }),
  );
  return { ...p, images, featuredImage: images[0] ?? p.featuredImage };
}
