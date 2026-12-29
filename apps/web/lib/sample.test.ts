import { timeAt, toPlayback } from "@music-sheet-creator/score";
import { expect, test } from "vitest";
import { samples } from "./sample";

const songs = Object.values(samples);

test.each(songs)("$title is a sound score of more than a minute", (score) => {
  expect(timeAt(score, score.length)).toBeGreaterThan(60);
  const { accompaniment } = score;
  const hands = accompaniment.type === "recorded" ? [accompaniment.left, accompaniment.right] : [];
  for (const notes of [score.melody, ...hands]) {
    for (const { start, duration, pitch } of notes) {
      expect(duration).toBeGreaterThan(0);
      expect(start + duration).toBeLessThanOrEqual(score.length);
      expect(pitch).toBeGreaterThanOrEqual(21);
      expect(pitch).toBeLessThanOrEqual(108);
    }
  }
  score.melody.slice(1).forEach((note, i) => {
    expect(note.start).toBeGreaterThanOrEqual(score.melody[i].start + score.melody[i].duration);
  });
});

test.each(songs)("$title plays both hands in both formats", (score) => {
  for (const format of ["lead", "piano"] as const) {
    const hands = toPlayback(score, format).map((note) => note.hand);
    expect(new Set(hands)).toEqual(new Set(["left", "right"]));
  }
});

test("the samples show what a real song brings: a sung tune, two recorded hands, a flat chord", () => {
  expect(samples.song.accompaniment.type).toBe("arranged");
  expect(samples.solo.accompaniment.type).toBe("recorded");
  expect(samples.song.chords.map(({ value }) => value?.root)).toContain("Bb");
});
