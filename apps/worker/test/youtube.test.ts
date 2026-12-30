import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import worker from "../src/index";

const VIDEO = "aqz-KE-bpKQ";

const ask = (path: string, method = "GET") =>
  worker.fetch(new Request<unknown, IncomingRequestCfProperties>(`https://sheet.test${path}`, { method }), env);

const answerWith = (answer: () => Response | Promise<Response>) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer());

afterEach(() => vi.restoreAllMocks());

test("the sound comes through with its title, and the key stays in the Worker", async () => {
  const headers = { "content-type": "audio/mp4", "x-title": "H%C3%A0%20N%E1%BB%99i", server: "BaseHTTP" };
  const youtube = answerWith(() => new Response("sound", { headers }));
  const response = await ask(`/api/youtube/${VIDEO}`);

  expect(response.status).toBe(200);
  expect(await response.text()).toBe("sound");
  expect(response.headers.get("content-type")).toBe("audio/mp4");
  expect(response.headers.get("x-title")).toBe("H%C3%A0%20N%E1%BB%99i");
  expect(response.headers.has("server")).toBe(false);
  expect(youtube).toHaveBeenCalledExactlyOnceWith(`https://youtube.test/sound/${VIDEO}`, {
    headers: { authorization: "Bearer test-key" },
  });
});

test.each(["download", "too-long", "blocked"])("the reason %s reaches the page", async (error) => {
  answerWith(() => Response.json({ error }, { status: 422 }));
  const response = await ask(`/api/youtube/${VIDEO}`);
  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({ error });
});

test.each([
  ["nobody answers", () => Promise.reject(new TypeError("fetch failed"))],
  ["the tunnel is closed", () => new Response("<html>Error 1033</html>", { status: 530 })],
  ["the key is wrong", () => Response.json({ error: "key" }, { status: 401 })],
])("YouTube is off when %s", async (_, answer) => {
  answerWith(answer);
  const response = await ask(`/api/youtube/${VIDEO}`);
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "youtube-off" });
});

test.each([
  ["a short code", "/api/youtube/abc"],
  ["a whole address", "/api/youtube/https%3A%2F%2F192.168.1.1"],
  ["more behind the code", `/api/youtube/${VIDEO}/more`],
  ["another path", "/api/other"],
])("%s is not found and never leaves the Worker", async (_, path) => {
  const youtube = answerWith(() => new Response("sound"));
  expect((await ask(path)).status).toBe(404);
  expect((await ask(`/api/youtube/${VIDEO}`, "POST")).status).toBe(404);
  expect(youtube).not.toHaveBeenCalled();
});
