import { isMember, logIn } from "./login";
import { TITLE_HEADER, type ApiError, type Membership } from "./protocol";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method === "POST" && pathname === "/api/login") return logIn(request, env);
    const mayEnter = await isMember(request, env);
    if (request.method === "GET" && pathname === "/api/login") {
      return Response.json({ isMember: mayEnter } satisfies Membership, { headers: { "cache-control": "no-store" } });
    }
    // Everything below asks a computer at home.
    if (!mayEnter) return Response.json({ error: "login" } satisfies ApiError, { status: 401 });

    const [, videoId] = pathname.match(/^\/api\/youtube\/([\w-]{11})$/) ?? [];
    if (request.method === "GET" && videoId) return youtubeSound(videoId, env);
    if (request.method === "POST" && pathname === "/api/jobs") {
      return askTranscriber("/jobs", env, { method: "POST", body: request.body });
    }
    const [, job] = pathname.match(/^\/api(\/jobs\/[\w-]{22})$/) ?? [];
    if (request.method === "GET" && job) return askTranscriber(job, env);
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;

/** Passes the sound on as it comes, without reading it. */
async function youtubeSound(videoId: string, env: Env): Promise<Response> {
  const answer = await fetch(`${env.YOUTUBE_URL}/sound/${videoId}`, {
    headers: { authorization: `Bearer ${env.YOUTUBE_KEY}` },
  }).catch(() => undefined);

  if (answer?.ok) {
    // The same video again within a day comes from the browser. YouTube blocks a home that asks too often.
    const headers = new Headers({ "cache-control": "private, max-age=86400" });
    for (const name of ["content-type", "content-length", TITLE_HEADER]) {
      const value = answer.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(answer.body, { headers });
  }
  // Only the YouTube part uses this status. Everything else comes from a closed tunnel or a wrong key.
  if (answer?.status === 422) return new Response(answer.body, { status: 422, headers: { "content-type": "application/json" } });
  return Response.json({ error: "youtube-off" } satisfies ApiError, { status: 502 });
}

/** Passes the song and the answer on without reading them. */
async function askTranscriber(path: string, env: Env, init?: RequestInit): Promise<Response> {
  const answer = await fetch(env.TRANSCRIBER_URL + path, {
    ...init,
    headers: { authorization: `Bearer ${env.TRANSCRIBER_KEY}` },
  }).catch(() => undefined);

  // 202 tells that the song is still being heard, 422 that the AI could not hear it.
  if (answer && (answer.ok || answer.status === 422)) {
    return new Response(answer.body, {
      status: answer.status,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
  // A closed tunnel, a wrong key, too many songs, or a restart that forgot this one.
  return Response.json({ error: "no-transcriber" } satisfies ApiError, { status: 502 });
}
