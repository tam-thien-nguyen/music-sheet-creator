import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { transcribe } from "./listening";

const wav = new Blob(["sound"]);
const heard = { engine: "SheetSage2" };
type Answer = { status: number; body?: unknown } | "offline";

/** The answers come in this order, and the last one again and again. */
function api(...answers: Answer[]) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (address: string, init?: RequestInit) => {
    init?.signal?.throwIfAborted();
    asked.push(`${init?.method ?? "GET"} ${address}`);
    const answer = answers.length > 1 ? answers.shift()! : answers[0];
    if (answer === "offline") throw new TypeError("Failed to fetch");
    return Response.json(answer.body ?? {}, { status: answer.status });
  });
  return asked;
}

const sent: Answer = { status: 201, body: { id: "a1" } };
const busy: Answer = { status: 202 };

async function listen(signal = new AbortController().signal) {
  const result = transcribe(wav, signal).then(
    (value) => ({ value }),
    (error: Error) => ({ error: error.message }),
  );
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  return result;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("asks until the sheet is written", async () => {
  const asked = api(sent, busy, busy, { status: 200, body: heard });
  expect(await listen()).toEqual({ value: heard });
  expect(asked).toEqual(["POST /api/jobs", "GET /api/jobs/a1", "GET /api/jobs/a1", "GET /api/jobs/a1"]);
});

test("goes on after the network was gone for a while", async () => {
  api(sent, busy, "offline", "offline", { status: 502 }, busy, { status: 200, body: heard });
  expect(await listen()).toEqual({ value: heard });
});

test.each<[string, Answer[], string]>([
  ["the song cannot be sent", ["offline"], "no-transcriber"],
  ["no AI is on", [{ status: 502 }], "no-transcriber"],
  ["the AI disappears", [sent, busy, { status: 502 }], "no-transcriber"],
  ["the password is out of date", [{ status: 401 }], "login"],
  ["the password changes on the way", [sent, busy, { status: 401 }], "login"],
  ["the AI cannot hear the song", [sent, busy, { status: 422 }], "engine"],
])("gives up when %s", async (_, answers, problem) => {
  api(...answers);
  expect(await listen()).toEqual({ error: problem });
});

test("asks no more when another song takes its place", async () => {
  const asked = api(sent, busy);
  const replaced = new AbortController();
  setTimeout(() => replaced.abort(), 5000);
  expect(await listen(replaced.signal)).toHaveProperty("error");
  expect(asked).toHaveLength(3);
});
