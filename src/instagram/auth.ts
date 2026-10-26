import { InstagramClient, MetaApiError } from "./client.js";
import type { Config } from "../config.js";
import type { MeResponse, PublishLimit } from "./types.js";

export function getMe(client: InstagramClient): Promise<MeResponse> {
  return client.get<MeResponse>("me", { fields: "user_id,username,account_type,name,followers_count,media_count" });
}

/**
 * content_publishing_limit requires instagram_business_content_publish,
 * so a success proves the token can publish. Returns null if it can't.
 */
export async function checkPublishPermission(client: InstagramClient, igId: string): Promise<{ ok: true; limit: PublishLimit } | { ok: false; error: MetaApiError }> {
  try {
    const res = await client.get<{ data: PublishLimit[] }>(`${igId}/content_publishing_limit`, { fields: "quota_usage,config" });
    return { ok: true, limit: res.data[0]! };
  } catch (e) {
    if (e instanceof MetaApiError) return { ok: false, error: e };
    throw e;
  }
}

/** Refresh a long-lived token (must be >=24h old and unexpired). Returns the new token + lifetime. */
export async function refreshToken(cfg: Config): Promise<{ access_token: string; expires_in: number }> {
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", cfg.INSTAGRAM_ACCESS_TOKEN);
  const res = await fetch(url);
  const json = (await res.json()) as { access_token?: string; expires_in?: number; error?: { message: string } };
  if (!res.ok || !json.access_token) {
    throw new Error(`Token refresh failed: ${json.error?.message ?? res.status}. If the token is older than 60 days, generate a new one in the dashboard.`);
  }
  return { access_token: json.access_token, expires_in: json.expires_in ?? 0 };
}
