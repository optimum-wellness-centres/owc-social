import type { Product } from "../shopify/types.js";

export interface ClaimCheckInput {
  /** Every string that will appear on screen or in the caption. */
  texts: string[];
  /** Products shown/mentioned, and the NPN as printed on their label if we show the label. */
  products?: Array<{ product: Product; labelNpn?: string }>;
  /** Any NPN rendered in the creative. */
  npnsShown?: string[];
}

export interface ClaimCheckResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  /** Everything we are asserting, for metadata.json. */
  claimsUsed: string[];
  /** Label-vs-Shopify NPN disagreements (also logged to compliance/label-mismatches.md by the renderer). */
  mismatches: Array<{ handle: string; title: string; labelNpn: string; shopifyNpn: string; imageUrl?: string }>;
}

// Placeholder for the future Health Canada claims engine. Today: block the obvious disease/therapeutic language and
// verify every NPN we display against data we actually hold. Extend with per-product authorizedClaims later.
const THERAPEUTIC = /\b(cure[sd]?|cures|treat(s|ed|ing|ment)?|prevent(s|ed|ing|ion)?|heal(s|ed|ing)?|diagnos\w*|reverse[sd]?|detox\w*|anti-?(cancer|inflammatory|viral)|boosts? (your )?immun\w*|relieves?|alleviat\w*|clinically proven|guarantee[sd]?)\b/i;
// "doesn't guarantee", "not a guarantee" etc. are disclaimers, not claims.
const NEGATED_ABSOLUTE = /(?:does(?:n't| not)|isn't|is not|not an?|no)\s+(?:\w+\s+){0,2}guarantee\w*/gi;
const NUMERIC_EFFECT = /\b\d+\s?%\s+(more|less|better|faster)\b/i;

export function validateClaims(input: ClaimCheckInput): ClaimCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const mismatches: ClaimCheckResult["mismatches"] = [];

  for (const t of input.texts) {
    const m = THERAPEUTIC.exec(t.replace(NEGATED_ABSOLUTE, ""));
    if (m) errors.push(`Therapeutic/absolute language "${m[0]}" in: "${t.slice(0, 80)}". Needs a product-specific authorized claim.`);
    if (NUMERIC_EFFECT.test(t)) errors.push(`Unsupported numeric effect claim in: "${t.slice(0, 80)}".`);
  }

  for (const n of input.npnsShown ?? []) {
    if (!/^\d{8}$/.test(n)) errors.push(`NPN "${n}" is not exactly 8 digits.`);
    else if (!(input.products ?? []).some((p) => p.product.facts.npn === n)) errors.push(`NPN ${n} is shown but doesn't match any product's verified Shopify NPN.`);
  }

  for (const { product, labelNpn } of input.products ?? []) {
    if (!product.facts.npn) errors.push(`${product.title}: no valid NPN on record.`);
    else if (!/^Verified/.test(product.facts.regulatoryStatus ?? "")) warnings.push(`${product.title}: regulatory status is "${product.facts.regulatoryStatus ?? "unknown"}", not verified.`);
    if (labelNpn && product.facts.npn && labelNpn !== product.facts.npn) {
      errors.push(`${product.title}: NPN printed on the label image (${labelNpn}) differs from Shopify (${product.facts.npn}). Resolve before showing this packshot. Logged in compliance/label-mismatches.md.`);
      mismatches.push({ handle: product.handle, title: product.title, labelNpn, shopifyNpn: product.facts.npn, imageUrl: product.images[0]?.url });
    }
  }

  return { ok: errors.length === 0, errors, warnings, claimsUsed: input.texts, mismatches };
}
