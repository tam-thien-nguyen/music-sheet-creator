import { arrangeLeftHand } from "./arrange";
import { interpolate } from "./numbers";
import type { Format, Note, PlayedNote, Score } from "./types";

const GRACE_SECONDS = 0.07;

/** The sheet as notes to play, at the pace of the recording. A lead sheet plays its chords, so a wrong one is heard. */
export function toPlayback(score: Score, format: Format): PlayedNote[] {
  const { accompaniment } = score;
  const right = accompaniment.type === "recorded" && format === "piano" ? accompaniment.right : [];
  const left = arrangeLeftHand(
    format === "piano" ? score : { ...score, accompaniment: { type: "arranged", pattern: "block" } },
  );
  const starts = score.timing.map(({ start }) => start);
  const times = score.timing.map(({ time }) => time);
  const play = (note: Note, hand: PlayedNote["hand"]): PlayedNote[] => {
    const start = interpolate(starts, times, note.start);
    const end = interpolate(starts, times, note.start + note.duration);
    const grace = (note.grace ?? []).map((pitch, i, all) => ({
      start: Math.max(0, start - (all.length - i) * GRACE_SECONDS),
      end: start - (all.length - i - 1) * GRACE_SECONDS,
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
