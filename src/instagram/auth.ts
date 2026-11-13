import { InstagramClient, MetaApiError } from "./client.js";
import type { Account } from "../config.js";
import type { MeResponse, PublishLimit } from "./types.js";

/**
 * Identify the Instagram account behind the client.
 * - Instagram Login (OMMC): GET /me returns the IG user.
 * - Facebook/system-user token (OWC): /me is the system user, so read the IG account by ID,
 *   or discover it from the Pages the system user can see.
 */
export async function getMe(client: InstagramClient): Promise<MeResponse> {
  const acct = client.account;
  if (acct.api === "instagram") {
    return client.get<MeResponse>("me", { fields: "user_id,username,account_type,name,followers_count,media_count" });
  }
  const igId = acct.igId ?? (await discoverIgId(client));
  const ig = await client.get<{ id: string; username: string; name?: string; followers_count?: number; media_count?: number }>(igId, {
    fields: "id,username,name,followers_count,media_count",
  });
  // Only professional (Business/Creator) accounts are reachable this way, so the type is implied.
  return { user_id: ig.id, username: ig.username, name: ig.name, followers_count: ig.followers_count, media_count: ig.media_count, account_type: "BUSINESS" };
}

async function discoverIgId(client: InstagramClient): Promise<string> {
  const res = await client.get<{ data: { id: string; name: string; instagram_business_account?: { id: string } }[] }>("me/accounts", {
    fields: "id,name,instagram_business_account",
  });
  const linked = res.data.filter((p) => p.instagram_business_account);
  if (linked.length === 0) throw new Error("No Instagram account is linked to the Pages this token can see. Assign the Page + Instagram account to the system user.");
  if (linked.length > 1) {
    const list = linked.map((p) => `  ${p.instagram_business_account!.id}  (Page: ${p.name})`).join("\n");
    throw new Error(`Several Instagram accounts are available; set ${client.account.igIdVar} to one of:\n${list}`);
  }
  return linked[0]!.instagram_business_account!.id;
}

/**
 * content_publishing_limit requires the publish permission,
 * so a success proves the token can publish.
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

/** Refresh a long-lived Instagram Login token (must be >=24h old and unexpired). OMMC only; system user tokens don't expire. */
export async function refreshToken(acct: Account): Promise<{ access_token: string; expires_in: number }> {
  if (acct.api !== "instagram") throw new Error(`The ${acct.name} account uses a system user token that never expires; nothing to refresh.`);
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", acct.token);
  const res = await fetch(url);
  const json = (await res.json()) as { access_token?: string; expires_in?: number; error?: { message: string } };
  if (!res.ok || !json.access_token) {
    throw new Error(`Token refresh failed: ${json.error?.message ?? res.status}. If the token is older than 60 days, generate a new one in the dashboard.`);
  }
  return { access_token: json.access_token, expires_in: json.expires_in ?? 0 };
}
