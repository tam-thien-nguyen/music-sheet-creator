import type { Bar } from "./bars";
import { median } from "./numbers";
import type { Grace, Note, Transcription } from "./types";

type HeardNote = Transcription["notes"][number];

const MIDDLE_C = 60;
const GRACE_SECONDS = 0.12;

/** The tune of a song: the voice, and the instruments in bars where nobody sings. */
export function songMelody(heard: HeardNote[], bars: Bar[], stepAt: (time: number) => number): Note[] {
  const place = (note: HeardNote) => {
    const from = Math.max(0, Math.round(stepAt(note.start)));
    const to = Math.max(from + 1, Math.round(stepAt(note.end)));
    return { ...note, seconds: note.end - note.start, from, to };
  };
  const vocal = heard.filter((note) => note.source === "vocal");
  // A man sings an octave below where his part is written.
  const middle = median(vocal.map((note) => note.pitch));
  const lift = middle < MIDDLE_C ? 12 * Math.ceil((MIDDLE_C - middle) / 12) : 0;
  const sung = vocal.map((note) => place({ ...note, pitch: note.pitch + lift }));
  const quiet = bars.filter(({ start, length }) => !sung.some((note) => note.from < start + length && note.to > start));
  const played = heard
    .filter((note) => note.source === "instrumental")
    .map(place)
    .filter((note) => quiet.some(({ start, length }) => start <= note.from && note.from < start + length));

  const line: (ReturnType<typeof place> & { grace?: Grace[] })[] = [];
  for (const note of [...sung, ...played].sort((a, b) => a.start - b.start)) {
    const before = line.at(-1);
    if (before?.from !== note.from) line.push(note);
    else if (before.start < note.start && before.seconds < GRACE_SECONDS && before.pitch !== note.pitch) {
      const early = note.start - before.start;
      const earlier = (before.grace ?? []).map((quick) => ({ ...quick, early: quick.early + early }));
      line.splice(-1, 1, { ...note, grace: [...earlier, { pitch: before.pitch, early }] });
    } else if (note.seconds > before.seconds) line.splice(-1, 1, note);
  }
  return line.map(({ from, to, pitch, grace }, i) => {
    const next = line[i + 1]?.from ?? Infinity;
    return { id: `m${i}`, start: from, duration: (next <= to + 1 ? next : to) - from, pitch, ...(grace && { grace }) };
  });
}
