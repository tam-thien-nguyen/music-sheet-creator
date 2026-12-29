import type { Key, Meter, Note, Transcription } from "./types";

/** Start and duration in sixteenths, then the pitch. */
export type Written = [start: number, duration: number, pitch: number];

/** A tune as it is written, to be played by a robot for the tests. */
export type Tune = {
  /** One for each bar. */
  meters: Meter[];
  /** Beats of the first bar that are missing. */
  missing?: number;
  vocal?: Written[];
  instrumental?: Written[];
  piano?: Written[];
  keys?: [start: number, key: Key][];
  chords?: [start: number, chord: string][];
  /** Seconds per quarter note at a place in the tune. */
  quarter?: (start: number) => number;
  /** How far the player is off, in seconds. */
  jitter?: number;
  /** The beats that the model reports. */
  hears?: (position: number, meter: Meter) => boolean;
};

export const FOUR: Meter = { beats: 4, unit: 4 };
export const major = (tonic: Key["tonic"]): Key => ({ tonic, mode: "major" });

/** Numbers from 0 to 1 that are the same in every run. */
export function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

export function perform(tune: Tune): Transcription {
  const { quarter = () => 0.5, jitter = 0, missing = 0, hears = () => true } = tune;
  const next = random(7);
  const second = (at: number) => {
    let time = 1.5 + Math.min(0, at) * (quarter(0) / 4);
    for (let step = 0; step < at; step++) time += (Math.min(1, at - step) * quarter(step)) / 4;
    return time;
  };
  const played = (written: Written[] = []) =>
    written.map(([start, duration, pitch]) => {
      const early = (2 * next() - 1) * jitter;
      // Fingers leave a little before the next note.
      return { start: second(start) + early, end: second(start + duration) - 0.02 + early, pitch };
    });

  const beats: Transcription["beats"] = [];
  let at = 0;
  tune.meters.forEach((meter, bar) => {
    for (let position = bar === 0 ? 1 + missing : 1; position <= meter.beats; position++) {
      if (hears(position, meter)) beats.push({ time: second(at), position, meter });
      at += 16 / meter.unit;
    }
  });
  return {
    engine: "robot",
    duration: second(at),
    beats,
    keys: (tune.keys ?? []).map(([start, key]) => ({ time: second(start), key })),
    chords: (tune.chords ?? []).map(([start, chord]) => ({ time: second(start), chord })),
    notes: [
      ...played(tune.vocal).map((note) => ({ ...note, source: "vocal" as const })),
      ...played(tune.instrumental).map((note) => ({ ...note, source: "instrumental" as const })),
    ],
    ...(tune.piano && { piano: played(tune.piano).map((note) => ({ ...note, velocity: 70 })) }),
  };
}

export const written = (notes: Note[]) =>
  notes.map((note): Written => [note.start, note.duration, note.pitch]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);

/** Notes one after the other. Pitch 0 is a silence. */
export function line(start: number, ...steps: [duration: number, pitch: number][]): Written[] {
  let at = start;
  return steps
    .map(([duration, pitch]): Written => [(at += duration) - duration, duration, pitch])
    .filter(([, , pitch]) => pitch > 0);
}
