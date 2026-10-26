export interface ProductImage {
  url: string;
  width: number;
  height: number;
  alt?: string;
  /** Local cached path, set by cacheProductImages(). */
  localPath?: string;
}

export interface Product {
  id: string;
  handle: string;
  title: string;
  vendor: string;
  description: string;
  price?: { min: string; max: string; currency: string };
  featuredImage?: ProductImage;
  images: ProductImage[];
  variants: Array<{ id: string; title: string; sku?: string; price: string }>;
  tags: string[];
  /** Raw metafields keyed "namespace.key". */
  metafields: Record<string, string>;
  /** Structured facts. Only populated from data we actually hold; never inferred. */
  facts: {
    npn?: string;
    regulatoryStatus?: string;
    recommendedUse?: string;
    medicinalIngredients?: string;
    cautions?: string;
  };
}
