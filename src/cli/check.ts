import { parseArgs } from "node:util";
import { loadAccount, parseAccountName } from "../config.js";
import { InstagramClient, MetaApiError } from "../instagram/client.js";
import { checkPublishPermission, getMe } from "../instagram/auth.js";
import { fail } from "./util.js";

const { values } = parseArgs({ options: { account: { type: "string", default: "ommc" } } });

/** Read-only diagnostic: `pnpm instagram:check [--account ommc|owc]`. Never posts anything. */
async function main() {
  const acct = loadAccount(parseAccountName(values.account));
  const client = new InstagramClient(acct);
  console.log(`Account:   ${acct.name}`);
  console.log(`Graph API: ${new URL(client.base).host}/${acct.version}`);

  if (acct.api === "facebook") {
    const sys = await client.get<{ id: string; name: string }>("me", { fields: "id,name" });
    console.log(`✓ Token accepted (system user: ${sys.name})`);
    const perms = await client.get<{ data: { permission: string; status: string }[] }>("me/permissions");
    const granted = perms.data.filter((p) => p.status === "granted").map((p) => p.permission);
    console.log(`  Permissions: ${granted.join(", ")}`);
    const missing = ["instagram_basic", "instagram_content_publish"].filter((p) => !granted.includes(p));
    if (missing.length) console.log(`  ⚠ Missing for publishing: ${missing.join(", ")}`);
    console.log(`  Ads: ${granted.includes("ads_management") ? "can create/edit ads (ads_management)" : granted.includes("ads_read") ? "read-only (ads_read)" : "no ads permission"}`);
  }

  const me = await getMe(client);
  console.log(`✓ Instagram account reachable`);
  console.log(`  Account:      @${me.username}${me.name ? ` (${me.name})` : ""}`);
  console.log(`  Account ID:   ${me.user_id}`);
  console.log(`  Account type: ${me.account_type ?? "unknown"}`);
  if (me.followers_count !== undefined) console.log(`  Followers:    ${me.followers_count}   Media: ${me.media_count}`);

  if (me.account_type && !/BUSINESS|MEDIA_CREATOR/i.test(me.account_type)) {
    throw new Error("This is a personal account. Switch to Business or Creator in Instagram: Settings > Account type and tools.");
  }
  if (!acct.igId) {
    console.log(`\n⚠ ${acct.igIdVar} is not set. Add this to .env:\n  ${acct.igIdVar}=${me.user_id}`);
  } else if (acct.igId !== me.user_id) {
    throw new Error(`${acct.igIdVar} (${acct.igId}) does not match the token's account (${me.user_id}). Update .env.`);
  } else {
    console.log(`✓ ${acct.igIdVar} matches token`);
  }

  const perm = await checkPublishPermission(client, me.user_id);
  if (perm.ok) {
    console.log(`✓ Publishing permission confirmed`);
    console.log(`  Publish quota used: ${perm.limit.quota_usage}/${perm.limit.config.quota_total} in last 24h`);
  } else {
    console.error(`✗ Cannot confirm publishing permission:\n  ${perm.error.message}`);
    process.exitCode = 1;
    return;
  }

  if (acct.api === "facebook") {
    const adId = acct.adAccountId;
    if (adId) {
      try {
        const ad = await client.get<{ name: string; account_status: number; currency: string; spend_cap?: string }>(adId, { fields: "name,account_status,currency,spend_cap" });
        const status = ad.account_status === 1 ? "active" : `status ${ad.account_status}`;
        console.log(`✓ Ad account ${adId}: ${ad.name} (${status}, ${ad.currency})`);
        console.log(`  Account spending limit: ${ad.spend_cap && ad.spend_cap !== "0" ? `${Number(ad.spend_cap) / 100} ${ad.currency}` : "⚠ none set"}`);
      } catch (e) {
        console.error(`⚠ Ad account not readable: ${(e as Error).message}`);
      }
    } else {
      console.log(`⚠ No ad account configured for ${acct.name} (ads checks skipped).`);
    }
  }
  console.log("\nAll good. Ready to publish.");
}

main().catch((e) => (e instanceof MetaApiError ? fail(e) : fail(e)));
