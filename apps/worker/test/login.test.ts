import { afterEach, expect, test, vi } from "vitest";
import { answerWith, askAsStranger, cookieOf, logIn, PASSWORD } from "./client";

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const isMember = async (cookie: string | undefined, settings?: Partial<Env>) => {
  const response = await askAsStranger("/api/login", { headers: cookie ? { cookie } : {} }, settings);
  return (await response.json<{ isMember: boolean }>()).isMember;
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("the right password opens the page, and the page cannot read the cookie", async () => {
  const response = await logIn({ password: PASSWORD });
  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toMatch(/; Path=\/api; Max-Age=31536000; HttpOnly; SameSite=Strict; Secure$/);
  expect(await isMember(cookieOf(response))).toBe(true);
  expect(await isMember(`language=vi; ${cookieOf(response)}; other=1`)).toBe(true);
});

test.each([
  ["a wrong password", { password: "another password" }],
  ["no password", {}],
  ["a password that is not text", { password: [PASSWORD] }],
  ["a body that is not JSON", PASSWORD],
])("%s is refused", async (_, body) => {
  const response = await logIn(body);
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "wrong-password" });
  expect(response.headers.has("set-cookie")).toBe(false);
});

test.each([[""], [undefined], ["too short"]])("nobody gets in while the password is %j", async (APP_PASSWORD) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const cookie = cookieOf(await logIn({ password: PASSWORD }));
  const response = await logIn({ password: APP_PASSWORD }, { APP_PASSWORD });
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: "no-password" });
  expect(await isMember(cookie, { APP_PASSWORD })).toBe(false);
});

test("one address gets a limited number of guesses", async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) statuses.push((await logIn({ password: "guess" }, { address: "192.0.2.1" })).status);
  expect(statuses).toEqual([...Array(10).fill(403), 429]);
  expect((await logIn({ password: PASSWORD }, { address: "192.0.2.1" })).status).toBe(429);
  expect((await logIn({ password: PASSWORD }, { address: "192.0.2.2" })).status).toBe(200);
});

test("a new password and the end of the year close the page again", async () => {
  const cookie = cookieOf(await logIn({ password: PASSWORD }));
  expect(await isMember(cookie, { APP_PASSWORD: "a newer password" })).toBe(false);
  vi.useFakeTimers({ now: Date.now() + YEAR_MS - 60_000, toFake: ["Date"] });
  expect(await isMember(cookie)).toBe(true);
  vi.setSystemTime(Date.now() + 120_000);
  expect(await isMember(cookie)).toBe(false);
});

test("nobody can write a cookie without the password", async () => {
  const [expires, signature] = cookieOf(await logIn({ password: PASSWORD })).replace("member=", "").split(".");
  const flipped = signature.replace(/.$/, (last) => (last === "0" ? "1" : "0"));
  for (const value of [
    `${Number(expires) + 1}.${signature}`,
    `${expires}.${flipped}`,
    `${expires}.`,
    expires,
    "true",
  ]) {
    expect(await isMember(`member=${value}`)).toBe(false);
  }
  expect(await isMember(`not-member=${expires}.${signature}`)).toBe(false);
  expect(await isMember(undefined)).toBe(false);
});

test.each([
  ["GET", "/api/youtube/aqz-KE-bpKQ"],
  ["POST", "/api/jobs"],
  ["GET", "/api/jobs/Zk3-w_7Qf0aB2cD4eF6gH8"],
  ["GET", "/api/other"],
  ["DELETE", "/api/login"],
])("a stranger is turned away from %s %s, and nothing leaves the Worker", async (method, path) => {
  const home = answerWith(() => new Response("sound"));
  const response = await askAsStranger(path, { method });
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "login" });
  expect(home).not.toHaveBeenCalled();
});
