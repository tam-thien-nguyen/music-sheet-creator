import { TITLE_HEADER, type ApiError } from "@music-sheet-creator/worker/protocol";
import { useState } from "react";
import { ask } from "./membership";
import { titleOf, videoIdOf } from "./source";

/** A song that somebody brought. Its sound stays in the browser, under an address that ends with the page. */
export type Recording = {
  title: string;
  sound: Blob;
  /** Where the browser plays `sound` from. */
  url: string;
  length: number;
};

/** What can go wrong. The sentences are in `messages`. */
export type SourceProblem = Extract<ApiError["error"], "download" | "too-long" | "blocked" | "youtube-off"> | "link" | "no-audio";

/** In seconds, like the limit in services/youtube. The sound of a longer song is too big for Cloudflare. */
const LONGEST = 15 * 60;

class SourceError extends Error {
  /** No problem is told when the page asks for the password instead. */
  constructor(readonly problem?: SourceProblem) {
    super(problem);
  }
}

/** The song that the visitor brought last, from a YouTube link or a file. */
export function useRecording() {
  const [state, setState] = useState<{ recording?: Recording; isBusy: boolean; problem?: SourceProblem }>({
    isBusy: false,
  });
  const { recording } = state;

  /** Returns nothing after a failure, and then the old song stays. */
  const bring = async (source: string | File): Promise<Recording | undefined> => {
    setState({ recording, isBusy: true });
    try {
      const next = await (typeof source === "string" ? fromYoutube(source) : fromFile(source));
      if (recording) URL.revokeObjectURL(recording.url);
      setState({ recording: next, isBusy: false });
      return next;
    } catch (error) {
      setState({ recording, isBusy: false, problem: error instanceof SourceError ? error.problem : "download" });
      return undefined;
    }
  };

  return { ...state, bring };
}

async function fromYoutube(link: string): Promise<Recording> {
  const videoId = videoIdOf(link);
  if (!videoId) throw new SourceError("link");
  const response = await ask(`/api/youtube/${videoId}`);
  if (response.status === 401) throw new SourceError();
  if (!response.ok) {
    const { error }: Partial<ApiError> = await response.json().catch(() => ({}));
    throw new SourceError(error === "download" || error === "too-long" || error === "blocked" ? error : "youtube-off");
  }
  return open(await response.blob(), decodeURIComponent(response.headers.get(TITLE_HEADER) ?? videoId));
}

const fromFile = (file: File) => open(file, titleOf(file.name));

async function open(sound: Blob, title: string): Promise<Recording> {
  const url = URL.createObjectURL(sound);
  try {
    const length = await lengthOf(url);
    if (length > LONGEST) throw new SourceError("too-long");
    return { title, sound, url, length };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function lengthOf(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const element = new Audio();
    element.preload = "metadata";
    element.onloadedmetadata = () => resolve(element.duration);
    element.onerror = () => reject(new SourceError("no-audio"));
    element.src = url;
  });
}
