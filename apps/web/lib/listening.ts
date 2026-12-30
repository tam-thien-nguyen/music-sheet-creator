import { fromTranscription, type Score, type Transcription } from "@music-sheet-creator/score";
import type { ApiError, Job } from "@music-sheet-creator/worker/protocol";
import { useRef, useState } from "react";
import { ask } from "./membership";
import type { Recording } from "./recording";

/** How far the AI is with a recording. It cannot tell how much is left, so only the start is known. */
export type Listening = { step: "busy"; since: number } | { step: "failed"; problem: ListeningProblem };

/** What can go wrong. The sentences are in `messages`. */
export type ListeningProblem = "no-audio" | "no-beat" | Extract<ApiError["error"], "login" | "engine" | "no-transcriber">;

const PAUSE_MS = 2000;
/** A phone loses its network for a moment and finds it again. */
const MISSES = 15;

class ListeningError extends Error {
  constructor(readonly problem: ListeningProblem) {
    super(problem);
  }
}

/** Has the AI write a sheet. A new recording takes the place of the one before, even when that one is not finished. */
export function useListening(onScore: (score: Score) => void) {
  const [listening, setListening] = useState<Listening>();
  const latest = useRef<AbortController>(undefined);

  const listen = async ({ sound, title }: Recording) => {
    latest.current?.abort();
    const { signal } = (latest.current = new AbortController());
    setListening({ step: "busy", since: Date.now() });
    try {
      const heard = await transcribe(await extractAudio(sound), signal);
      const score = fromTranscription(heard, title);
      if (signal.aborted) return;
      setListening(undefined);
      onScore(score);
    } catch (error) {
      if (signal.aborted) return;
      setListening({ step: "failed", problem: problemOf(error) });
    }
  };

  return { listening, listen };
}

function problemOf(error: unknown): ListeningProblem {
  if (error instanceof ListeningError) return error.problem;
  // This one comes from fromTranscription.
  return error instanceof Error && error.message === "no-beat" ? "no-beat" : "engine";
}

/** What the AI takes: a WAV file with one channel, 16 bits and 44.1 kHz. */
async function extractAudio(sound: Blob): Promise<Blob> {
  // Most visitors only look at the samples.
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Output, WavOutputFormat } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(sound), formats: ALL_FORMATS });
  const target = new BufferTarget();
  try {
    const conversion = await Conversion.init({
      input,
      output: new Output({ format: new WavOutputFormat(), target }),
      video: { discard: true },
      audio: { codec: "pcm-s16", numberOfChannels: 1, sampleRate: 44100 },
      showWarnings: false,
    });
    await conversion.execute();
    return new Blob([target.buffer!], { type: "audio/wav" });
  } catch {
    throw new ListeningError("no-audio");
  } finally {
    input.dispose();
  }
}

/** Sends the sound and asks until there is an answer. */
export async function transcribe(wav: Blob, signal: AbortSignal): Promise<Transcription> {
  const sent = await ask("/api/jobs", { method: "POST", body: wav, signal }).catch(() => undefined);
  if (sent?.status === 401) throw new ListeningError("login");
  if (!sent?.ok) throw new ListeningError("no-transcriber");
  const { id }: Job = await sent.json();

  for (let misses = 0; misses < MISSES; ) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    signal.throwIfAborted();
    const answer = await ask(`/api/jobs/${id}`, { signal }).catch(() => undefined);
    if (answer?.status === 200) return answer.json();
    if (answer?.status === 422) throw new ListeningError("engine");
    if (answer?.status === 401) throw new ListeningError("login");
    misses = answer?.status === 202 ? 0 : misses + 1;
  }
  throw new ListeningError("no-transcriber");
}
