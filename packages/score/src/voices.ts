import { groupByStart } from "./timeline";
import type { Note, Score } from "./types";

/** Notes on one stem. They start and end together on paper, whatever the player did. */
export type Strike = { start: number; end: number; notes: Note[] };

/** Notes that start together become one chord, which ends when the next one starts. */
export function strike(notes: Note[]): Strike[] {
  return groupByStart(notes).map((together, i, all) => {
    const { start } = together[0];
    const longest = Math.max(...together.map((note) => note.duration));
    return { start, end: Math.min(start + longest, all[i + 1]?.[0].start ?? Infinity), notes: together };
  });
}

/** Everything that can be corrected: the upper and the inner voice of the right hand, and a recorded left hand. */
export function voicesOf(score: Score): Strike[][] {
  const { upper, inner } = rightHand(score);
  const { accompaniment } = score;
  return [upper, inner, accompaniment.type === "recorded" ? accompaniment.left : []].map(strike);
}

/** The right hand: the melody with what moves along below it, and the rest, which needs stems of its own. */
function rightHand({ melody, accompaniment }: Score): { upper: Note[]; inner: Note[] } {
  const right = accompaniment.type === "recorded" ? accompaniment.right : [];
  const lengths = new Map(melody.map((note) => [note.start, note.duration]));
  const movesAlong = (note: Note) => lengths.get(note.start) === note.duration;
  return { upper: [...melody, ...right.filter(movesAlong)], inner: right.filter((note) => !movesAlong(note)) };
}
