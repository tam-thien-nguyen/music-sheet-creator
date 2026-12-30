import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import worker from "../src/index";

const JOB = "Zk3-w_7Qf0aB2cD4eF6gH8";

const ask = (path: string, init?: RequestInit<IncomingRequestCfProperties>) =>
  worker.fetch(new Request<unknown, IncomingRequestCfProperties>(`https://sheet.test${path}`, init), env);

const answerWith = (answer: () => Response | Promise<Response>) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer());

afterEach(() => vi.restoreAllMocks());

test("a song goes to the AI, with the key of the Worker", async () => {
  const heard: string[] = [];
  const transcriber = vi.spyOn(globalThis, "fetch").mockImplementation(async (_, init) => {
    heard.push(await new Response(init?.body).text());
    return Response.json({ id: JOB }, { status: 201 });
  });
  const response = await ask("/api/jobs", { method: "POST", body: "sound", headers: { authorization: "Bearer other" } });

  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ id: JOB });
  expect(heard).toEqual(["sound"]);
  expect(transcriber.mock.calls[0][0]).toBe("https://transcriber.test/jobs");
  expect(transcriber.mock.calls[0][1]?.headers).toEqual({ authorization: "Bearer other-key" });
});

test.each([
  ["it is still being heard", 202, {}],
  ["it is finished", 200, { engine: "SheetSage2" }],
  ["the AI could not hear it", 422, { error: "engine" }],
])("the page learns that %s", async (_, status, body) => {
  const transcriber = answerWith(() => Response.json(body, { status }));
  const response = await ask(`/api/jobs/${JOB}`);
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual(body);
  // The next question must reach the AI again.
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(transcriber.mock.calls[0][0]).toBe(`https://transcriber.test/jobs/${JOB}`);
});

test.each([
  ["nobody answers", () => Promise.reject(new TypeError("fetch failed"))],
  ["the tunnel is closed", () => new Response("<html>Error 1033</html>", { status: 530 })],
  ["the key is wrong", () => Response.json({ error: "key" }, { status: 401 })],
  ["too many songs wait", () => Response.json({ error: "busy" }, { status: 503 })],
  ["the AI was restarted", () => Response.json({ error: "path" }, { status: 404 })],
])("there is no transcriber when %s", async (_, answer) => {
  answerWith(answer);
  const response = await ask(`/api/jobs/${JOB}`);
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "no-transcriber" });
});

test.each([
  ["GET", "/api/jobs"],
  ["POST", `/api/jobs/${JOB}`],
  ["GET", "/api/jobs/short"],
  ["GET", `/api/jobs/${JOB}/more`],
  ["GET", "/api/jobs/..%2F..%2Fconfig0000000"],
])("%s %s is not found and never leaves the Worker", async (method, path) => {
  const transcriber = answerWith(() => new Response("{}"));
  expect((await ask(path, { method })).status).toBe(404);
  expect(transcriber).not.toHaveBeenCalled();
});
