import { loadConfig } from "../config.js";
import { InstagramClient, MetaApiError } from "../instagram/client.js";
import { checkPublishPermission, getMe } from "../instagram/auth.js";
import { fail } from "./util.js";

async function main() {
  const cfg = loadConfig();
  const client = new InstagramClient(cfg);
  console.log(`Graph API: graph.instagram.com/${cfg.META_GRAPH_API_VERSION}`);

  const me = await getMe(client);
  console.log(`✓ Token accepted`);
  console.log(`  Account:      @${me.username}${me.name ? ` (${me.name})` : ""}`);
  console.log(`  Account ID:   ${me.user_id}`);
  console.log(`  Account type: ${me.account_type ?? "unknown"}`);
  if (me.followers_count !== undefined) console.log(`  Followers:    ${me.followers_count}   Media: ${me.media_count}`);

  if (me.account_type && !/BUSINESS|MEDIA_CREATOR/i.test(me.account_type)) {
    throw new Error("This is a personal account. Switch to Business or Creator in Instagram: Settings > Account type and tools.");
  }
  if (!cfg.INSTAGRAM_ACCOUNT_ID) {
    console.log(`\n⚠ INSTAGRAM_ACCOUNT_ID is not set. Add this to .env:\n  INSTAGRAM_ACCOUNT_ID=${me.user_id}`);
  } else if (cfg.INSTAGRAM_ACCOUNT_ID !== me.user_id) {
    throw new Error(`INSTAGRAM_ACCOUNT_ID (${cfg.INSTAGRAM_ACCOUNT_ID}) does not match the token's account (${me.user_id}). Update .env.`);
  } else {
    console.log("✓ INSTAGRAM_ACCOUNT_ID matches token");
  }

  const perm = await checkPublishPermission(client, me.user_id);
  if (perm.ok) {
    console.log(`✓ Publishing permission confirmed (instagram_business_content_publish)`);
    console.log(`  Publish quota used: ${perm.limit.quota_usage}/${perm.limit.config.quota_total} in last 24h`);
  } else {
    console.error(`✗ Cannot confirm publishing permission:\n  ${perm.error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log("\nAll good. Ready to publish.");
}

main().catch((e) => (e instanceof MetaApiError ? fail(e) : fail(e)));
