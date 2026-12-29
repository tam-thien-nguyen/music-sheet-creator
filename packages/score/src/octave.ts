import { cheapestPath } from "./numbers";
import type { Note } from "./types";

/** A part of the right hand that is written an octave lower. `to` is the first note after it. */
export type HighPassage = { from: number; to: number };

/** D6, on two ledger lines, is the highest note that reads well. */
const HIGHEST = 86;
/** Written an octave lower, C5 lands on middle C. Anything below that needs ledger lines again. */
const LOWEST = 72;
/** What a change to 8va or back costs, in semitones that a note lies outside of its comfortable range. */
const SWITCH = 10;

/** Finds where the melody stays too high to read. A single high note, or a short dip, is not worth a switch. */
export function highPassages(melody: Note[]): HighPassage[] {
  const costs = melody.map(({ pitch }) => {
    const asIs = Math.min(12, Math.max(0, pitch - HIGHEST));
    // Up to D6 there was no need for 8va, but a few such notes in between can stay in it.
    const lowered = Math.min(3, Math.max(0, HIGHEST + 1 - pitch)) + Math.max(0, LOWEST - pitch);
    return [asIs, lowered];
  });
  // The first row makes the song start as it is.
  const path = cheapestPath([[0, Infinity], ...costs], (from, to) => (from === to ? 0 : SWITCH)).slice(1);
  const switches = melody.filter((_, i) => path[i] !== (path[i - 1] ?? 0)).map((note) => note.start);
  return switches.flatMap((from, i) => (i % 2 ? [] : [{ from, to: switches[i + 1] ?? Infinity }]));
}
