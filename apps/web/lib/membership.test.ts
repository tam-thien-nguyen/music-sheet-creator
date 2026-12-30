import { afterEach, expect, test, vi } from "vitest";
import { sendPassword } from "./membership";

const answerWith = (answer: () => Response | Promise<Response>) => {
  const sent = vi.fn<(path: string, init: RequestInit) => Promise<Response>>(async () => answer());
  vi.stubGlobal("fetch", sent);
  return sent;
};

afterEach(() => vi.unstubAllGlobals());

test("the right password causes no problem", async () => {
  const sent = answerWith(() => Response.json({ isMember: true }));
  expect(await sendPassword("mèo con ăn phở")).toBeUndefined();
  expect(sent.mock.calls[0][0]).toBe("/api/login");
  expect(JSON.parse(String(sent.mock.calls[0][1].body))).toEqual({ password: "mèo con ăn phở" });
});

test.each<[string, () => Response | Promise<Response>, string]>([
  ["it is wrong", () => Response.json({ error: "wrong-password" }, { status: 403 }), "wrong-password"],
  ["there were too many tries", () => Response.json({ error: "too-many" }, { status: 429 }), "too-many"],
  ["the owner has set none", () => Response.json({ error: "no-password" }, { status: 500 }), "not-ready"],
  ["the answer is no JSON", () => new Response("<html>", { status: 502 }), "not-ready"],
  ["there is no network", () => Promise.reject(new TypeError("Failed to fetch")), "not-ready"],
])("the page knows when %s", async (_, answer, problem) => {
  answerWith(answer);
  expect(await sendPassword("guess")).toBe(problem);
});
