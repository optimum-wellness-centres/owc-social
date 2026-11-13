import { z } from "zod";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env file; rely on the real environment
}

const numericId = (name: string) => z.string().regex(/^\d+$/, `${name} must be numeric`).optional();

const schema = z.object({
  // OMMC: Instagram API with Instagram Login (graph.instagram.com), 60-day user token.
  INSTAGRAM_ACCESS_TOKEN: z.string().min(20, "INSTAGRAM_ACCESS_TOKEN looks too short").optional(),
  INSTAGRAM_ACCOUNT_ID: numericId("INSTAGRAM_ACCOUNT_ID"),
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  // OMMC (preferred): Business Suite system user token (graph.facebook.com). Overrides INSTAGRAM_ACCESS_TOKEN when set.
  OMMC_SYSTEM_USER_TOKEN: z.string().min(20, "OMMC_SYSTEM_USER_TOKEN looks too short").optional(),
  OMMC_INSTAGRAM_ACCOUNT_ID: numericId("OMMC_INSTAGRAM_ACCOUNT_ID"),
  OMMC_PAGE_ID: numericId("OMMC_PAGE_ID"),
  OMMC_AD_ACCOUNT_ID: z.string().regex(/^act_\d+$/, "OMMC_AD_ACCOUNT_ID must look like act_123").optional(),
  // OWC: Business Suite system user token (graph.facebook.com).
  OWC_SYSTEM_USER_TOKEN: z.string().min(20, "OWC_SYSTEM_USER_TOKEN looks too short").optional(),
  OWC_INSTAGRAM_ACCOUNT_ID: numericId("OWC_INSTAGRAM_ACCOUNT_ID"),
  OWC_PAGE_ID: numericId("OWC_PAGE_ID"),
  OWC_AD_ACCOUNT_ID: z.string().regex(/^act_\d+$/, "OWC_AD_ACCOUNT_ID must look like act_123").optional(),
  META_GRAPH_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v26.0"),
  DEBUG: z.string().optional(),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(): Config {
  const parsed = schema.safeParse(
    Object.fromEntries(Object.entries(process.env).map(([k, v]) => [k, v || undefined])),
  );
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment (see .env.example):\n${lines.join("\n")}`);
  }
  return parsed.data;
}

export const ACCOUNTS = ["ommc", "owc"] as const;
export type AccountName = (typeof ACCOUNTS)[number];

/** Everything the Instagram code needs to talk to one account. */
export interface Account {
  name: AccountName;
  /** "instagram" = Instagram Login (graph.instagram.com); "facebook" = Facebook/system-user token (graph.facebook.com). */
  api: "instagram" | "facebook";
  token: string;
  igId?: string;
  version: string;
  /** env var holding the IG account ID, for error messages. */
  igIdVar: string;
  /** Ad account (act_…) for this brand, if configured. */
  adAccountId?: string;
}

export function parseAccountName(v: string | undefined): AccountName {
  const name = (v ?? "ommc").toLowerCase();
  if (!(ACCOUNTS as readonly string[]).includes(name)) throw new Error(`Unknown --account "${v}". Use one of: ${ACCOUNTS.join(", ")}.`);
  return name as AccountName;
}

export function loadAccount(name: AccountName = "ommc", opts: { requireAccountId?: boolean } = {}): Account {
  const cfg = loadConfig();
  const version = cfg.META_GRAPH_API_VERSION;
  let acct: Account;
  if (name === "owc") {
    acct = { name, api: "facebook", token: req(cfg.OWC_SYSTEM_USER_TOKEN, "OWC_SYSTEM_USER_TOKEN"), igId: cfg.OWC_INSTAGRAM_ACCOUNT_ID, version, igIdVar: "OWC_INSTAGRAM_ACCOUNT_ID", adAccountId: cfg.OWC_AD_ACCOUNT_ID };
  } else if (cfg.OMMC_SYSTEM_USER_TOKEN) {
    // Note: graph.facebook.com uses the IG *business account* ID, which differs from the Instagram Login user_id in INSTAGRAM_ACCOUNT_ID.
    acct = { name, api: "facebook", token: cfg.OMMC_SYSTEM_USER_TOKEN, igId: cfg.OMMC_INSTAGRAM_ACCOUNT_ID, version, igIdVar: "OMMC_INSTAGRAM_ACCOUNT_ID", adAccountId: cfg.OMMC_AD_ACCOUNT_ID };
  } else {
    acct = { name, api: "instagram", token: req(cfg.INSTAGRAM_ACCESS_TOKEN, "INSTAGRAM_ACCESS_TOKEN or OMMC_SYSTEM_USER_TOKEN"), igId: cfg.INSTAGRAM_ACCOUNT_ID, version, igIdVar: "INSTAGRAM_ACCOUNT_ID" };
  }
  if (opts.requireAccountId && !acct.igId) {
    throw new Error(`${acct.igIdVar} is not set. Run \`pnpm instagram:check --account ${name}\` to find it.`);
  }
  return acct;
}

function req(v: string | undefined, name: string): string {
  if (!v) throw new Error(`${name} is missing from .env (see .env.example).`);
  return v;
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
