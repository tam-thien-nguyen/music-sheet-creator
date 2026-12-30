import { env } from "cloudflare:workers";
import { vi } from "vitest";
import worker from "../src/index";

export const PASSWORD = "a password for tests";

type Init = RequestInit<IncomingRequestCfProperties>;

/** Asks as somebody who has not given the password. */
export const askAsStranger = (path: string, init?: Init, settings: Partial<Env> = {}) =>
  worker.fetch(new Request<unknown, IncomingRequestCfProperties>(`https://sheet.test${path}`, init), { ...env, ...settings });

/** Every guess comes from another address, unless a test says otherwise. */
export const logIn = (body: unknown, { address = crypto.randomUUID() as string, ...settings }: Partial<Env> & { address?: string } = {}) =>
  askAsStranger(
    "/api/login",
    { method: "POST", headers: { "cf-connecting-ip": address }, body: typeof body === "string" ? body : JSON.stringify(body) },
    settings,
  );

/** What a browser sends back of a cookie. */
export const cookieOf = (response: Response) => response.headers.get("set-cookie")!.split(";")[0];

/** Asks as somebody who has given the password. */
export async function ask(path: string, init?: Init): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("cookie", cookieOf(await logIn({ password: PASSWORD })));
  return askAsStranger(path, { ...init, headers });
}

export const answerWith = (answer: () => Response | Promise<Response>) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer());
