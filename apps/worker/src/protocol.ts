/** What the page and the Worker have to agree on. */

/** The Worker sends only these words. The page has the sentences, in every language. */
export type ApiError = {
  error:
    | "login"
    | "wrong-password"
    | "too-many"
    | "no-password"
    | "download"
    | "too-long"
    | "blocked"
    | "youtube-off"
    | "engine"
    | "no-transcriber";
};

/** The answer to `GET /api/login`, and to `POST /api/login` with `{ password }` when it is the right one. */
export type Membership = { isMember: boolean };

/** The title of a video, percent-encoded, because headers know only Latin letters. */
export const TITLE_HEADER = "x-title";

/** The answer to `POST /api/jobs`, which takes a WAV file: one channel, 16 bits, 44.1 kHz. */
export type Job = { id: string };
