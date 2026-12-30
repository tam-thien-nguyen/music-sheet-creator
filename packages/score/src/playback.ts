import { arrangeLeftHand } from "./arrange";
import type { Format, Note, PlayedNote, Score } from "./types";

/**
 * The second in the recording at which a place in the score, in sixteenths, was played. Copies no arrays, because a
 * long song asks ten thousand times.
 */
export function timeAt({ timing }: Pick<Score, "timing">, start: number): number {
  const after = timing.findIndex((beat) => beat.start > start);
  const next = after === -1 ? timing.length - 1 : Math.max(1, after);
  const [from, to] = [timing[next - 1], timing[next]];
  return from.time + ((start - from.start) * (to.time - from.time)) / (to.start - from.start);
}

/** The sheet as notes to play, at the pace of the recording. A lead sheet plays its chords, so a wrong one is heard. */
export function toPlayback(score: Score, format: Format): PlayedNote[] {
  const { accompaniment } = score;
  const right = accompaniment.type === "recorded" && format === "piano" ? accompaniment.right : [];
  const left = arrangeLeftHand(
    format === "piano" ? score : { ...score, accompaniment: { type: "arranged", pattern: "block" } },
  );
  const play = (note: Note, hand: PlayedNote["hand"]): PlayedNote[] => {
    const start = Math.max(0, timeAt(score, note.start) + (note.roll ?? 0));
    const end = timeAt(score, note.start + note.duration);
    const grace = (note.grace ?? []).map(({ pitch, early }, i, all) => ({
      start: Math.max(0, start - early),
      end: start - (all[i + 1]?.early ?? 0),
      pitch,
      hand,
    }));
    return [...grace.filter((quick) => quick.end > quick.start), { start, end, pitch: note.pitch, hand }];
  };
  return [...score.melody, ...right]
    .flatMap((note) => play(note, "right"))
    .concat(left.flatMap((note) => play(note, "left")))
    .sort((a, b) => a.start - b.start);
}
