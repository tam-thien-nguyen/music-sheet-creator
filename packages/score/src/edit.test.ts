import { describe, expect, test } from "vitest";
import { applyEdit, findNote, parseChord, toAbc } from "./index";
import type { Accompaniment, Edit, Meter, Note, Score } from "./index";
import { FOUR, major, written, type Written } from "./perform";

const THREE: Meter = { beats: 3, unit: 4 };

const notes = (prefix: string, all: Written[]) =>
  all.map(([start, duration, pitch], i): Note => ({ id: `${prefix}${i}`, start, duration, pitch }));

const recorded = (left: Written[], right: Written[] = []): Accompaniment => {
  return { type: "recorded", left: notes("l", left), right: notes("r", right) };
};

function song(melody: Written[], parts: Partial<Score> = {}): Score {
  return {
    version: 1,
    title: "Tune",
    composer: "",
    tempo: 120,
    length: 16,
    timing: [],
    meters: [{ start: 0, value: FOUR }],
    keys: [{ start: 0, value: major("C") }],
    chords: [{ start: 0, value: null }],
    accompaniment: { type: "arranged", pattern: "broken" },
    melody: notes("m", melody),
    ...parts,
  };
}

/** Quarter notes that fill whole bars of 4/4. */
const quarters = (bars: number, parts: Partial<Score> = {}) =>
  song(Array.from({ length: 4 * bars }, (_, i) => [4 * i, 4, 60 + (i % 8)]), { length: 16 * bars, ...parts });

const edited = (score: Score, ...edits: Edit[]) => edits.reduce(applyEdit, score);
const melody = (score: Score) => written(score.melody);
const hands = ({ accompaniment }: Score) =>
  accompaniment.type === "recorded" && { left: written(accompaniment.left), right: written(accompaniment.right) };
const meters = (score: Score) => score.meters.map(({ start, value }) => `${start}: ${value.beats}/${value.unit}`);

describe("notes of the melody", () => {
  const tune = song([[0, 4, 60], [4, 4, 62], [12, 4, 64]]);

  test("change their pitch, and the quick notes before them go along", () => {
    const score = edited(song([[0, 4, 60]]), { type: "changeNote", id: "m0", pitch: 61 });
    expect(melody(score)).toEqual([[0, 4, 61]]);
    const grace = [{ pitch: 58, early: 0.14 }, { pitch: 59, early: 0.07 }];
    const withGrace = { ...tune, melody: [{ ...tune.melody[0], grace }] };
    const higher = applyEdit(withGrace, { type: "changeNote", id: "m0", pitch: 72 });
    expect(higher.melody[0].grace).toEqual([{ pitch: 70, early: 0.14 }, { pitch: 71, early: 0.07 }]);
  });

  test("grow until the next note, never over it", () => {
    const longer = (id: string, duration: number) => applyEdit(tune, { type: "changeNote", id, duration });
    expect(melody(longer("m1", 6))).toEqual([[0, 4, 60], [4, 6, 62], [12, 4, 64]]);
    expect(melody(longer("m1", 12))).toEqual([[0, 4, 60], [4, 8, 62], [12, 4, 64]]);
    expect(longer("m0", 8)).toBe(tune);
  });

  test("start earlier at the cost of the note before", () => {
    const score = applyEdit(tune, { type: "changeNote", id: "m1", start: 3 });
    expect(melody(score)).toEqual([[0, 3, 60], [3, 4, 62], [12, 4, 64]]);
  });

  test("come into a silence, and also into a held note", () => {
    const add = (start: number) =>
      applyEdit(tune, { type: "addNote", id: "new", hand: "right", start, duration: 8, pitch: 67 });
    expect(melody(add(8))).toEqual([[0, 4, 60], [4, 4, 62], [8, 4, 67], [12, 4, 64]]);
    expect(melody(add(6))).toEqual([[0, 4, 60], [4, 2, 62], [6, 6, 67], [12, 4, 64]]);
    expect(findNote(add(8), "new")).toMatchObject({ start: 8, pitch: 67 });
  });

  test("leave", () => {
    expect(melody(applyEdit(tune, { type: "removeNote", id: "m1" }))).toEqual([[0, 4, 60], [12, 4, 64]]);
  });
});

test.each<[string, Edit]>([
  ["a note that is not there", { type: "changeNote", id: "x", pitch: 60 }],
  ["the same pitch", { type: "changeNote", id: "m0", pitch: 60 }],
  ["a pitch that no piano has", { type: "changeNote", id: "m0", pitch: 109 }],
  ["a place before the song", { type: "changeNote", id: "m0", start: -1 }],
  ["a place after the song", { type: "changeNote", id: "m1", start: 15 }],
  ["the place of another note", { type: "changeNote", id: "m0", start: 8 }],
  ["no length", { type: "changeNote", id: "m0", duration: 0 }],
  ["a second note in the melody", { type: "addNote", id: "n", hand: "right", start: 0, duration: 4, pitch: 67 }],
  ["a note in a left hand made from chords", { type: "addNote", id: "n", hand: "left", start: 0, duration: 4, pitch: 48 }],
  ["removing nothing", { type: "removeNote", id: "x" }],
  ["the chord that is there already", { type: "setChord", start: 4, chord: null }],
  ["removing no chord", { type: "removeChord", start: 4 }],
  ["a bar line where one is", { type: "startBar", start: 0 }],
  ["a bar line after the song", { type: "startBar", start: 16 }],
  ["the same meter", { type: "setMeter", start: 4, meter: FOUR }],
  ["the same key", { type: "transpose", semitones: 0 }],
  ["more than the piano has", { type: "transpose", semitones: 48 }],
  ["the same left hand", { type: "setPattern", pattern: "broken" }],
])("%s changes nothing", (_, edit) => {
  const score = song([[0, 4, 60], [8, 4, 62]]);
  expect(applyEdit(score, edit)).toBe(score);
});

describe("notes on one stem", () => {
  const score = song([[0, 4, 76], [8, 8, 74]], {
    accompaniment: recorded([[0, 8, 48], [0, 8, 55], [8, 8, 50]], [[0, 4, 72], [8, 4, 65]]),
  });

  test("share their length, but not their pitch", () => {
    const left = edited(score, { type: "changeNote", id: "l1", duration: 4, pitch: 52 });
    expect(hands(left)).toMatchObject({ left: [[0, 4, 48], [0, 4, 52], [8, 8, 50]] });
    const right = edited(score, { type: "changeNote", id: "r0", duration: 6 });
    expect(melody(right)[0]).toEqual([0, 6, 76]);
    expect(hands(right)).toMatchObject({ right: [[0, 6, 72], [8, 4, 65]] });
  });

  test("move together, and an inner voice moves alone", () => {
    const together = applyEdit(score, { type: "changeNote", id: "m0", start: 2 });
    expect([melody(together)[0], hands(together)]).toMatchObject([[2, 4, 76], { right: [[2, 4, 72], [8, 4, 65]] }]);
    const inner = applyEdit(score, { type: "changeNote", id: "r1", start: 10 });
    expect([melody(inner), hands(inner)]).toMatchObject([melody(score), { right: [[0, 4, 72], [10, 4, 65]] }]);
  });

  test("take a new one in, with their length", () => {
    const add = (hand: "right" | "left", start: number, pitch: number) =>
      applyEdit(score, { type: "addNote", id: "new", hand, start, duration: 1, pitch });
    expect(hands(add("left", 0, 52))).toMatchObject({ left: [[0, 8, 48], [0, 8, 52], [0, 8, 55], [8, 8, 50]] });
    expect(hands(add("right", 0, 69))).toMatchObject({ right: [[0, 4, 69], [0, 4, 72], [8, 4, 65]] });
    expect(add("left", 0, 48)).toBe(score);
    expect(add("right", 0, 76)).toBe(score);
  });

  test("a note held by the pedal has the length that is written", () => {
    const pedal = song([[0, 16, 72]], { accompaniment: recorded([[0, 16, 48], [4, 4, 55]]) });
    expect(findNote(pedal, "l0")).toMatchObject({ start: 0, duration: 4 });
    expect(applyEdit(pedal, { type: "changeNote", id: "l0", duration: 6 })).toBe(pedal);
  });
});

test("a chord lasts until the next one, also when one between them goes", () => {
  const [c, g, am] = ["C", "G7", "Am/E"].map((name) => parseChord(name)!);
  const score = edited(
    quarters(2),
    { type: "setChord", start: 0, chord: c },
    { type: "setChord", start: 16, chord: am },
    { type: "setChord", start: 8, chord: g },
  );
  expect(score.chords).toEqual([{ start: 0, value: c }, { start: 8, value: g }, { start: 16, value: am }]);
  expect(applyEdit(score, { type: "removeChord", start: 8 }).chords).toEqual([score.chords[0], score.chords[2]]);
  expect(applyEdit(score, { type: "setChord", start: 8, chord: c }).chords).toEqual([score.chords[0], score.chords[2]]);
});

describe("bar lines", () => {
  const startBar = (score: Score, start: number) => applyEdit(score, { type: "startBar", start });

  test.each([
    ["a beat later in the first bar leaves a pickup", 4, ["4: 4/4"], 36],
    ["a beat before the second bar does too", 12, ["12: 4/4"], 44],
    ["a beat before a later bar makes the bar before it short", 28, ["0: 4/4", "16: 3/4", "28: 4/4"], 44],
    ["a beat after one makes the bar before it long", 20, ["0: 5/4", "20: 4/4"], 36],
    ["half a bar away makes a short bar", 24, ["0: 4/4", "16: 2/4", "24: 4/4"], 40],
    ["an eighth away is counted in eighths", 30, ["0: 4/4", "16: 7/8", "30: 4/4"], 46],
  ])("%s", (_, start, changes, length) => {
    const score = quarters(2, { length: 32 });
    const moved = startBar(score, start);
    expect(meters(moved)).toEqual(changes);
    expect(moved.length).toBe(length);
    expect(moved.melody).toEqual(score.melody);
  });

  test("a second correction takes the first one back", () => {
    const score = quarters(4);
    expect(startBar(startBar(score, 28), 32)).toEqual(score);
    expect(startBar(startBar(score, 36), 32)).toEqual(score);
    expect(startBar(startBar(score, 4), 0)).toEqual(score);
    expect(startBar(startBar(score, 12), 0)).toEqual(score);
  });

  test("later changes of meter move along", () => {
    const score = quarters(5, { meters: [{ start: 0, value: FOUR }, { start: 48, value: THREE }] });
    expect(meters(startBar(score, 28))).toEqual(["0: 4/4", "16: 3/4", "28: 4/4", "44: 3/4"]);
    expect(meters(startBar(score, 4))).toEqual(["4: 4/4", "52: 3/4"]);
  });

  test("an odd bar can be made normal again", () => {
    const meters = [{ start: 0, value: FOUR }, { start: 16, value: { beats: 5, unit: 4 } as Meter }, { start: 36, value: FOUR }];
    expect(startBar(quarters(5, { meters, length: 84 }), 32).meters).toEqual([{ start: 0, value: FOUR }]);
  });
});

test("a meter holds until the next change, and what is left over fills a bar of its own", () => {
  const setMeter = (score: Score, start: number, meter: Meter) => applyEdit(score, { type: "setMeter", start, meter });
  expect(meters(setMeter(quarters(3), 5, THREE))).toEqual(["0: 3/4"]);
  expect(setMeter(quarters(3), 5, THREE).length).toBe(48);
  expect(setMeter(quarters(2), 5, THREE).length).toBe(36);
  expect(meters(setMeter(quarters(3), 20, THREE))).toEqual(["0: 4/4", "16: 3/4"]);
  const changing = quarters(4, { meters: [{ start: 0, value: FOUR }, { start: 32, value: { beats: 2, unit: 4 } }] });
  expect(meters(setMeter(changing, 0, THREE))).toEqual(["0: 3/4", "24: 2/4"]);
  const pickup = quarters(2, { meters: [{ start: 12, value: FOUR }], length: 44 });
  expect(meters(setMeter(pickup, 0, THREE))).toEqual(["0: 3/4"]);
});

test("a song moves to another key, with all its names", () => {
  const score = song([[0, 8, 65], [8, 8, 70]], {
    keys: [{ start: 0, value: major("F") }, { start: 8, value: { tonic: "D", mode: "minor" } }],
    chords: [{ start: 0, value: parseChord("Bb/D")! }, { start: 8, value: null }],
    accompaniment: recorded([[0, 16, 46]], [[0, 8, 62]]),
  });
  const up = applyEdit(score, { type: "transpose", semitones: 2 });
  expect(up.keys.map(({ value }) => value)).toEqual([major("G"), { tonic: "E", mode: "minor" }]);
  expect(up.chords).toEqual([{ start: 0, value: parseChord("C/E") }, { start: 8, value: null }]);
  expect([melody(up), hands(up)]).toEqual([[[0, 8, 67], [8, 8, 72]], { left: [[0, 16, 48]], right: [[0, 8, 64]] }]);
  const down = applyEdit(score, { type: "transpose", semitones: -1 });
  expect(down.keys[0].value).toEqual(major("E"));
  expect(down.chords[0].value).toEqual(parseChord("A/C#"));
  expect(applyEdit(applyEdit(score, { type: "transpose", semitones: 5 }), { type: "transpose", semitones: -5 })).toEqual(score);
});

test("the left hand can hold the chords", () => {
  const score = song([[0, 16, 72]], { chords: [{ start: 0, value: parseChord("C")! }] });
  const held = applyEdit(score, { type: "setPattern", pattern: "block" });
  expect(toAbc(held, "piano").abc).toContain("[C,E,G,]16|]");
});
