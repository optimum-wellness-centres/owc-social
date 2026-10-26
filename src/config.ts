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
