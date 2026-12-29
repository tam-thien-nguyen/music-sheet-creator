import { expect, test } from "vitest";
import { arrangeLeftHand, parseChord, type Meter, type Score } from "./index";
import { FOUR, major, written, type Written } from "./perform";

/** Empty bars with chords. */
function song(meter: Meter, chords: [start: number, name: string][], pattern: "broken" | "block", bars = 1): Score {
  return {
    version: 1,
    title: "",
    composer: "",
    tempo: 120,
    length: (bars * meter.beats * 16) / meter.unit,
    timing: [],
    meters: [{ start: 0, value: meter }],
    keys: [{ start: 0, value: major("C") }],
    chords: chords.map(([start, name]) => ({ start, value: parseChord(name) ?? null })),
    melody: [],
    accompaniment: { type: "arranged", pattern },
  };
}
const pitches = (meter: Meter, chords: [number, string][]) =>
  arrangeLeftHand(song(meter, chords, "broken")).map((note) => note.pitch);

test("a broken chord walks up and down in eighths", () => {
  const notes = arrangeLeftHand(song(FOUR, [[0, "C"]], "broken"));
  expect(written(notes)).toEqual([36, 43, 48, 52, 55, 52, 48, 43].map((pitch, i): Written => [2 * i, 2, pitch]));
  expect(new Set(notes.map((note) => note.id)).size).toBe(8);
});

test("a broken chord fits the time it has", () => {
  expect(pitches(FOUR, [[0, "C"], [8, "G"]])).toEqual([36, 43, 48, 43, 43, 50, 55, 50]);
  expect(pitches({ beats: 3, unit: 4 }, [[0, "C"]])).toEqual([36, 43, 48, 52, 48, 43]);
  expect(pitches({ beats: 6, unit: 8 }, [[0, "C"], [6, "F"]])).toEqual([36, 43, 48, 41, 48, 53]);
  expect(pitches({ beats: 9, unit: 8 }, [[0, "C"]])).toEqual([36, 43, 48, 52, 55, 60, 55, 52, 48]);
});

test("the bass is the lowest note, and a seventh takes the place of the root above it", () => {
  expect(pitches(FOUR, [[0, "Bm/D"]])).toEqual([38, 47, 50, 54, 59, 54, 50, 47]);
  expect(pitches(FOUR, [[0, "C7"]])).toEqual([36, 43, 46, 52, 55, 52, 46, 43]);
  expect(pitches(FOUR, [[0, "Am7/G"]]).slice(0, 5)).toEqual([43, 52, 55, 57, 60]);
});

test("the pattern starts again in every bar, and stops where there is no chord", () => {
  const notes = arrangeLeftHand(song(FOUR, [[0, "none"], [16, "C"], [40, "none"]], "broken", 4));
  expect(notes.map((note) => [note.start, note.pitch])).toEqual([
    [16, 36], [18, 43], [20, 48], [22, 52], [24, 55], [26, 52], [28, 48], [30, 43],
    [32, 36], [34, 43], [36, 48], [38, 43],
  ]);
});

test("a block chord is held in close position", () => {
  const notes = arrangeLeftHand(song(FOUR, [[0, "C"], [24, "G7/B"]], "block", 2));
  expect(written(notes)).toEqual([
    [0, 16, 48], [0, 16, 52], [0, 16, 55],
    [16, 8, 48], [16, 8, 52], [16, 8, 55],
    [24, 8, 47], [24, 8, 50], [24, 8, 53], [24, 8, 55],
  ]);
});

test("a recorded left hand is played as it is", () => {
  const left = [{ id: "l0", start: 0, duration: 4, pitch: 40 }];
  const score = song(FOUR, [[0, "C"]], "broken");
  expect(arrangeLeftHand({ ...score, accompaniment: { type: "recorded", left, right: [] } })).toEqual(left);
});
