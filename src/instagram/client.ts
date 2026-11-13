import { debugEnabled, type Account } from "../config.js";
import type { MetaErrorBody } from "./types.js";

export class MetaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: MetaErrorBody,
  ) {
    super(message);
  }
  get code() {
    return this.body?.error.code;
  }
  get subcode() {
    return this.body?.error.error_subcode;
  }
}

const SECRET_PARAMS = ["access_token", "client_secret"];

function redact(url: URL): string {
  const u = new URL(url);
  for (const p of SECRET_PARAMS) if (u.searchParams.has(p)) u.searchParams.set(p, "***");
  return u.toString();
}

export class InstagramClient {
  constructor(readonly account: Account) {}

  get base() {
    const host = this.account.api === "facebook" ? "graph.facebook.com" : "graph.instagram.com";
    return `https://${host}/${this.account.version}`;
  }

  async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    return this.request<T>("GET", path, params);
  }

  async post<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    return this.request<T>("POST", path, params);
  }

  private async request<T>(method: "GET" | "POST", path: string, params: Record<string, string>): Promise<T> {
    const url = new URL(`${this.base}/${path.replace(/^\//, "")}`);
    const all = { ...params, access_token: this.account.token };
    let init: RequestInit = { method };
    if (method === "GET") {
      for (const [k, v] of Object.entries(all)) url.searchParams.set(k, v);
    } else {
      init = { method, body: new URLSearchParams(all), headers: { "content-type": "application/x-www-form-urlencoded; charset=utf-8" } };
    }
    if (debugEnabled()) {
      const shown = method === "POST" ? { ...all, access_token: "***" } : "";
      console.error(`[debug] ${method} ${redact(url)}`, shown ? JSON.stringify(shown) : "");
    }
    const res = await fetch(url, init);
    const text = await res.text();
    if (debugEnabled()) console.error(`[debug] <- ${res.status} ${scrubTokens(text)}`);
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new MetaApiError(`Non-JSON response (HTTP ${res.status})`, res.status);
    }
    if (!res.ok || (json as Partial<MetaErrorBody>).error) {
      const body = json as MetaErrorBody;
      throw new MetaApiError(explainError(body, res.status, this.account), res.status, body);
    }
    return json as T;
  }
}

/** Mask anything that looks like a Meta access token (EAA… / IG… long strings). */
export function scrubTokens(s: string): string {
  return s.replace(/\b(EAA|IGAA|IG)[A-Za-z0-9]{20,}/g, (m) => `${m.slice(0, 4)}…(redacted)`);
}

/** Translate Meta's error payloads into actionable messages. Raw JSON only shown with DEBUG=1. */
export function explainError(body: MetaErrorBody, httpStatus: number, account?: Account): string {
  const e = body.error ?? { message: `HTTP ${httpStatus}` };
  // Meta sometimes echoes the token back (e.g. "Malformed access token EAA…"); never print it.
  const raw = scrubTokens(`${e.message}${e.error_user_msg ? ` — ${e.error_user_msg}` : ""} (code ${e.code ?? "?"}${e.error_subcode ? `/${e.error_subcode}` : ""})`);
  const msg = (e.message ?? "").toLowerCase();
  const fb = account?.api === "facebook";
  const idVar = account?.igIdVar ?? "INSTAGRAM_ACCOUNT_ID";
  const tokenVar = account?.name === "owc" ? "OWC_SYSTEM_USER_TOKEN" : "OMMC_SYSTEM_USER_TOKEN";
  let hint = "";
  if (e.code === 190 || msg.includes("access token")) {
    hint = fb
      ? `System user token is invalid or revoked. Business Suite > Settings > Users > System users > claude-automation > Generate token, then update ${tokenVar} in .env (one line, no quotes).`
      : e.error_subcode === 463 || msg.includes("expired")
        ? "Access token expired. Generate a new one in the App Dashboard (Instagram > API setup with Instagram business login > Generate token)."
        : "Access token is invalid. Re-generate it in the App Dashboard and update INSTAGRAM_ACCESS_TOKEN.";
  } else if (e.code === 10 || e.code === 200 || msg.includes("permission")) {
    hint = fb
      ? "Missing permission or asset access. The system user needs the Instagram account assigned, and a token with instagram_basic + instagram_content_publish."
      : "Missing permission. The token needs instagram_business_basic and instagram_business_content_publish — re-generate it after enabling both for the app.";
  } else if (e.code === 4 || e.code === 17 || e.code === 32 || e.code === 613) {
    hint = "API rate limit hit. Wait and retry (publishing cap is 100 API posts / 24h).";
  } else if (e.code === 100 && (msg.includes("object with id") || msg.includes("does not exist") || msg.includes("cannot be loaded"))) {
    hint = `${idVar} is wrong or not accessible by this token. Use the ID printed by \`pnpm instagram:check${fb ? " --account owc" : ""}\`.`;
  } else if (e.code === 100 && msg.includes("professional")) {
    hint = "The Instagram account is a personal account. Switch it to Business or Creator in Instagram: Settings > Account type and tools.";
  } else if (e.code === 2207026 || e.error_subcode === 2207026) {
    hint = "Unsupported video format (codec/container). Run `pnpm reel:normalize <in> <out.mp4>` and retry.";
  } else if (e.error_subcode === 2207003 || e.error_subcode === 2207052) {
    hint = "Meta could not download the video from the URL. Make sure it is public HTTPS, returns video/mp4, and stays up.";
  } else if (e.error_subcode === 2207001 || e.code === 2) {
    hint = "Transient Meta-side error. Retry in a minute.";
  } else if (e.code === 803 || msg.includes("unsupported get request") || msg.includes("unknown path")) {
    hint = fb
      ? "Endpoint/version problem, or the system user can't see this object. Check META_GRAPH_API_VERSION and the system user's assigned assets."
      : "Endpoint/version problem. Check META_GRAPH_API_VERSION, and that this app uses Instagram business login (graph.instagram.com).";
  } else if (!fb && msg.includes("page")) {
    hint = "Meta mentions a Page. Instagram Login should not need one — confirm the token came from 'API setup with Instagram business login', not the Facebook Login flow.";
  }
  return hint ? `${hint}\n  Meta said: ${raw}` : `Meta API error: ${raw}`;
}
