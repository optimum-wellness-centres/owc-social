import { loadAccount } from "../config.js";
import { refreshToken } from "../instagram/auth.js";
import { readFile, writeFile } from "node:fs/promises";
import { fail } from "./util.js";

async function main() {
  const { access_token, expires_in } = await refreshToken(loadAccount("ommc"));
  const env = await readFile(".env", "utf8");
  await writeFile(".env", env.replace(/^INSTAGRAM_ACCESS_TOKEN=.*$/m, `INSTAGRAM_ACCESS_TOKEN=${access_token}`));
  console.log(`✓ Token refreshed and written to .env (valid ~${Math.round(expires_in / 86400)} days).`);
}
main().catch(fail);
