import type { Product } from "../../shopify/types.js";
import type { CreativeInput } from "../types.js";

export interface ProjectBuild {
  slug: string;
  input: CreativeInput;
  products: Array<{ product: Product; labelNpn?: string }>;
  /** Files copied into the Remotion public dir ("to" is the staticFile path). */
  files: Array<{ from: string; to: string }>;
  texts: string[];
  npnsShown: string[];
  caption: string;
  posterSeconds: number;
  /** Cover frame for the Instagram grid/Reels tab (a moment with the hook headline fully visible). */
  coverSeconds: number;
}
