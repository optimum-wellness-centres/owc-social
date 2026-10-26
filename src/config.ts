import { z } from "zod";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env file; rely on the real environment
}

const schema = z.object({
  INSTAGRAM_ACCESS_TOKEN: z.string().min(20, "INSTAGRAM_ACCESS_TOKEN is missing"),
  INSTAGRAM_ACCOUNT_ID: z.string().regex(/^\d+$/, "INSTAGRAM_ACCOUNT_ID must be numeric").optional(),
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_GRAPH_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v26.0"),
  DEBUG: z.string().optional(),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(opts: { requireAccountId?: boolean } = {}): Config {
  const parsed = schema.safeParse(
    Object.fromEntries(Object.entries(process.env).map(([k, v]) => [k, v || undefined])),
  );
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment (see .env.example):\n${lines.join("\n")}`);
  }
  if (opts.requireAccountId && !parsed.data.INSTAGRAM_ACCOUNT_ID) {
    throw new Error("INSTAGRAM_ACCOUNT_ID is not set. Run `pnpm instagram:check` to find it.");
  }
  return parsed.data;
}

export const debugEnabled = () => process.env.DEBUG === "1";

const shopifySchema = z.object({
  SHOPIFY_STORE_DOMAIN: z.string().endsWith(".myshopify.com"),
  SHOPIFY_CLIENT_ID: z.string().min(1),
  SHOPIFY_CLIENT_SECRET: z.string().min(1),
  SHOPIFY_API_VERSION: z.string().default("2026-07"),
});
export type ShopifyConfig = z.infer<typeof shopifySchema>;

export function loadShopifyConfig(): ShopifyConfig {
  const parsed = shopifySchema.safeParse(process.env);
  if (!parsed.success) throw new Error(`Shopify env invalid (SHOPIFY_STORE_DOMAIN/CLIENT_ID/CLIENT_SECRET): ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  return parsed.data;
}

const arkSchema = z.object({
  ARK_API_KEY: z.string().min(10, "ARK_API_KEY is missing"),
  ARK_BASE_URL: z.string().url().default("https://ark.ap-southeast.bytepluses.com/api/v3"),
  BYTEDANCE_IMAGE_MODEL: z.string().default("dola-seedream-5-0-pro-260628"),
  BYTEDANCE_IMAGE_FAST_MODEL: z.string().default("dola-seedream-5-0-flash-260915"),
  BYTEDANCE_VIDEO_MODEL: z.string().default("dreamina-seedance-2-5-260628"),
  BYTEDANCE_VIDEO_FAST_MODEL: z.string().default("dreamina-seedance-2-0-fast-260128"),
});
export type ArkConfig = z.infer<typeof arkSchema>;

export function loadArkConfig(): ArkConfig {
  const parsed = arkSchema.safeParse(Object.fromEntries(Object.entries(process.env).map(([k, v]) => [k, v || undefined])));
  if (!parsed.success) throw new Error(`Ark env invalid: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
  return parsed.data;
}
