import type { ShopifyConfig } from "../config.js";

/** Minimal Admin GraphQL client using the client-credentials grant (same flow as optimum-atlas/tools/catalog_admin). */
export class ShopifyClient {
  private token?: { value: string; expiresAt: number };
  constructor(private cfg: ShopifyConfig) {}

  private async getToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value;
    const res = await fetch(`https://${this.cfg.SHOPIFY_STORE_DOMAIN}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: this.cfg.SHOPIFY_CLIENT_ID, client_secret: this.cfg.SHOPIFY_CLIENT_SECRET, grant_type: "client_credentials" }),
    });
    if (!res.ok) throw new Error(`Shopify rejected the token request (HTTP ${res.status}). Check SHOPIFY_CLIENT_ID/SECRET.`);
    const j = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: j.access_token, expiresAt: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  async graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const res = await fetch(`https://${this.cfg.SHOPIFY_STORE_DOMAIN}/admin/api/${this.cfg.SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-shopify-access-token": await this.getToken() },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) throw new Error(`Shopify HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = (await res.json()) as { data?: T; errors?: Array<{ message: string }> };
    if (j.errors?.length) throw new Error(`Shopify GraphQL: ${j.errors.map((e) => e.message).join("; ")}`);
    return j.data as T;
  }
}
