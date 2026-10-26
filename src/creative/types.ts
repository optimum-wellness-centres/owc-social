import type { Product } from "../shopify/types.js";

export type CreativeTemplate = "question" | "comparison" | "product-feature" | "ingredient-spotlight" | "npn-education" | "review" | "offer";
export type CreativeFormat = "reel" | "portrait-post" | "square";

export interface CreativeInput {
  template: CreativeTemplate;
  product?: Product;
  hook: string;
  headline?: string;
  subheadline?: string;
  points?: string[];
  review?: { text: string; author?: string; rating?: number };
  offer?: { text: string; expiry?: string };
  durationSeconds?: number;
  format: CreativeFormat;
  /** Optional soundtrack (path relative to repo). The creative must work muted. */
  audioPath?: string;
  /** Template-specific data; typed per template in compositions. */
  data?: Record<string, unknown>;
}

export const FORMATS: Record<CreativeFormat, { width: number; height: number; fps: number }> = {
  reel: { width: 1080, height: 1920, fps: 30 },
  "portrait-post": { width: 1080, height: 1350, fps: 30 },
  square: { width: 1080, height: 1080, fps: 30 },
};

/** Props handed to every Remotion composition. Serializable only. */
export interface CompositionProps {
  input: Omit<CreativeInput, "product"> & { product?: { title: string; npn?: string; vendor: string } };
  /** Paths relative to the Remotion public dir (staticFile). */
  assets: Record<string, string>;
  [key: string]: unknown;
}
