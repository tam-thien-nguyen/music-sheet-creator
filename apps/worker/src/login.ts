import type { ApiError, Membership } from "./protocol";

const COOKIE = "member";
/** When it ends, and the signature under that. */
const COOKIE_VALUE = new RegExp(`(?:^|; )${COOKIE}=(\\d{10})\\.([\\da-f]{64})(?:;|$)`);
const YEAR = 365 * 24 * 60 * 60;
/** One password opens the page for everybody, so it must be too long to guess. */
const SHORTEST = 12;

/** Trades the shared password for a cookie that lasts a year, or until the password changes. */
export async function logIn(request: Request, env: Env): Promise<Response> {
  const { success } = await env.PASSWORD_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "" });
  if (!success) return failure(429, "too-many");
  if (!hasPassword(env)) {
    console.error(`APP_PASSWORD needs at least ${SHORTEST} characters`);
    return failure(500, "no-password");
  }
  const body = await request.json<{ password?: unknown } | null>().catch(() => null);
  const password = body?.password;
  if (typeof password !== "string" || !(await isSame(password, env.APP_PASSWORD))) return failure(403, "wrong-password");

  const expires = String(now() + YEAR);
  const signature = await crypto.subtle.sign("HMAC", await signingKey(env), bytes(expires));
  // Safari takes a secure cookie only over https, and this computer has none.
  const secure = new URL(request.url).hostname === "localhost" ? "" : "; Secure";
  const cookie = `${COOKIE}=${expires}.${toHex(signature)}; Path=/api; Max-Age=${YEAR}; HttpOnly; SameSite=Strict${secure}`;
  return Response.json({ isMember: true } satisfies Membership, { headers: { "set-cookie": cookie } });
}

export async function isMember(request: Request, env: Env): Promise<boolean> {
  const [, expires, signature] = request.headers.get("cookie")?.match(COOKIE_VALUE) ?? [];
  if (!expires || Number(expires) < now() || !hasPassword(env)) return false;
  return crypto.subtle.verify("HMAC", await signingKey(env), fromHex(signature), bytes(expires));
}

const hasPassword = (env: Env) => (env.APP_PASSWORD ?? "").length >= SHORTEST;

/** Comes from the password, so that a new password ends all old cookies. */
const signingKey = (env: Env) =>
  crypto.subtle.importKey("raw", bytes(env.APP_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

/** Compares digests, so the time taken does not depend on where the texts differ. */
async function isSame(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([a, b].map((text) => crypto.subtle.digest("SHA-256", bytes(text))));
  return crypto.subtle.timingSafeEqual(left, right);
}

const now = () => Math.floor(Date.now() / 1000);
const bytes = (text: string) => new TextEncoder().encode(text);
const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));

const failure = (status: number, error: ApiError["error"]) => Response.json({ error } satisfies ApiError, { status });
