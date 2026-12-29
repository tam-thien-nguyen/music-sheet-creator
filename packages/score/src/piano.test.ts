import { expect, test } from "vitest";
import { fromTranscription, type Note, type Score, type Transcription } from "./index";
import { FOUR, line, major, perform, written, type Tune, type Written } from "./perform";

const BARS = [FOUR, FOUR, FOUR, FOUR];

/** Eighths of the left hand, two bars of C, one of F and one of G. */
const left: Written[] = [
  [48, 55, 60, 55, 48, 55, 60, 55],
  [48, 55, 60, 55, 48, 55, 60, 55],
  [41, 48, 57, 48, 41, 48, 57, 48],
  [43, 50, 59, 50, 43, 50, 59, 50],
].flatMap((bar, i) => line(16 * i, ...bar.map((pitch): [number, number] => [2, pitch])));

const melody = line(0, [4, 76], [4, 76], [4, 77], [4, 79], [6, 79], [2, 77], [8, 76], [8, 72], [8, 77], [16, 74]);

const hands = (score: Score) => {
  if (score.accompaniment.type !== "recorded") throw new Error("not a piano score");
  const { left, right } = score.accompaniment;
  return { melody: written(score.melody), left: written(left), right: written(right) };
};
const play = (piano: Written[], more: Partial<Tune> = {}) =>
  hands(fromTranscription(perform({ meters: BARS, piano, keys: [[0, major("C")]], ...more }), ""));

test("both hands come back from a solo piano", () => {
  const quarter = (start: number) => 0.6 + start / 300;
  expect(play([...left, ...melody], { quarter, jitter: 0.015 })).toEqual({ melody, left, right: [] });
});

test("chords under the tune belong to the right hand and last as long as the tune", () => {
  const chords: Written[] = [[0, 4, 67], [0, 4, 72], [16, 6, 72], [16, 6, 76], [40, 8, 69], [40, 8, 72]];
  expect(play([...left, ...melody, ...chords], { jitter: 0.01 })).toEqual({ melody, left, right: chords });
});

test("keys next to each other struck together stay a chord", () => {
  const cluster: Written[] = [[24, 8, 72], [24, 8, 74]];
  const piano = [...left, ...melody, ...cluster];
  const score = fromTranscription(perform({ meters: BARS, piano, jitter: 0.012 }), "");
  expect(hands(score)).toEqual({ melody, left, right: cluster });
  // The same chord struck short, as light music does.
  const light: Written[] = [[0, 1, 76], [0, 1, 77], [0, 1, 79], [8, 1, 81]];
  const { melody: top, right } = play([...left, ...light], { jitter: 0.012 });
  expect(top.map(([start, , pitch]) => [start, pitch])).toEqual([[0, 79], [8, 81]]);
  expect(right.map(([start, , pitch]) => [start, pitch])).toEqual([[0, 76], [0, 77]]);
});

test("a quick slide becomes a grace note", () => {
  const heard = perform({ meters: BARS, piano: [...left, ...melody] });
  const beat = heard.beats[8].time;
  const slide = [
    { start: beat - 0.11, end: beat - 0.04, pitch: 70, velocity: 60 },
    { start: beat - 0.05, end: beat + 0.02, pitch: 71, velocity: 60 },
  ];
  const score = fromTranscription({ ...heard, piano: [...heard.piano!, ...slide] }, "");
  expect(hands(score)).toEqual({ melody, left, right: [] });
  const graces = score.melody.filter((note) => note.grace).map(({ start, pitch, grace }) => ({ start, pitch, grace }));
  expect(graces).toEqual([{ start: 32, pitch: 72, grace: [70, 71] }]);
});

test("a slide may turn around and end up to three semitones away", () => {
  const heard = perform({ meters: BARS, piano: [...left, ...melody] });
  const beat = heard.beats[8].time;
  const turn = [
    { start: beat - 0.07, end: beat - 0.01, pitch: 71, velocity: 60 },
    { start: beat - 0.035, end: beat + 0.05, pitch: 69, velocity: 60 },
  ];
  const score = fromTranscription({ ...heard, piano: [...heard.piano!, ...turn] }, "");
  expect(hands(score)).toEqual({ melody, left, right: [] });
  expect(score.melody.find((note) => note.start === 32)?.grace).toEqual([71, 69]);
});

test("a voice that moves under a held note is not the tune", () => {
  const tune = line(0, [16, 79], [16, 77], [16, 77], [16, 74]);
  const inner = line(2, [2, 72], [2, 71], [2, 72], [2, 74], [2, 72], [2, 71], [2, 72]);
  const chord: Written = [0, 16, 67];
  expect(play([...left, ...tune, chord, ...inner])).toEqual({ melody: tune, left, right: [chord, ...inner] });
});

test("the melody model tells which note is the tune, even an octave off", () => {
  // The pedal holds every note of a falling line, so all of them still sound.
  const falling = line(0, [4, 79], [4, 77], [4, 76], [4, 74], [16, 72]);
  const held = falling.map(([start, , pitch]): Written => [start, start < 16 ? 16 - start : 16, pitch]);
  const hints = falling.map(([start, duration, pitch]): Written => [start, duration, pitch - 12]);
  const bars = { meters: [FOUR, FOUR] };
  expect(play([...left.slice(0, 16), ...held], { ...bars, instrumental: hints }).melody).toEqual(falling);
});

test("a tune in the middle of the keyboard stays in the right hand", () => {
  const low = melody.map(([start, duration, pitch]): Written => [start, duration, pitch - 12]);
  const bass = left.map(([start, duration, pitch]): Written => [start, duration, pitch - 12]);
  expect(play([...bass, ...low], { instrumental: low })).toEqual({ melody: low, left: bass, right: [] });
});

test("the hands share the keys the way hands can", () => {
  const bars = { meters: [FOUR, FOUR] };
  const pitches = (piano: Written[], more: Partial<Tune> = {}) => {
    const { left, right, melody } = play(piano, { ...bars, ...more });
    return { left: left.map((note) => note[2]), right: [...right, ...melody].map((note) => note[2]) };
  };
  // One hand cannot reach from C2 to D4, so the D belongs to the tune.
  const wide = pitches([[0, 16, 36], [0, 16, 62], [0, 16, 72], [16, 16, 36], [16, 16, 62], [16, 16, 72]]);
  expect(wide).toEqual({ left: [36, 36], right: [62, 62, 72, 72] });
  // An octave in the bass, with the tune as far above.
  expect(pitches([[0, 16, 48], [0, 16, 60], [0, 16, 72]])).toEqual({ left: [48, 60], right: [72] });
  // The left hand climbs when the tune is high.
  const climb = [57, 64, 69, 64, 57, 64, 69, 64];
  const high = pitches([...line(0, ...climb.map((pitch): [number, number] => [2, pitch])), [0, 8, 84], [8, 8, 86]]);
  expect(high).toEqual({ left: climb, right: [84, 86] });
  // The tune comes close to the left hand, but the melody model knows it.
  const close = line(0, [8, 64], [4, 62], [4, 60], [16, 62]);
  const low = [48, 55, 57, 55, 48, 55, 53, 55];
  const together = [...line(0, ...low.map((pitch): [number, number] => [2, pitch])), ...close];
  const hinted = pitches(together, { instrumental: close });
  expect(hinted).toEqual({ left: low, right: [64, 62, 60, 62] });
});

test("keys that were only touched are left out", () => {
  const heard = perform({ meters: BARS, piano: [...left, ...melody] });
  const touched = { start: heard.beats[1].time, end: heard.beats[2].time, pitch: 90, velocity: 20 };
  const score = fromTranscription({ ...heard, piano: [...heard.piano!, touched] }, "");
  expect(hands(score).melody).toEqual(melody);
});

test("a short note before a long silence is written short", () => {
  const { melody } = play([...left, [0, 2, 76], [16, 1, 76], [32, 2.3, 76], [48, 5, 76], [56, 8, 76]]);
  // The third one came up a moment late. The fourth was held for most of the time up to the last.
  expect(melody).toEqual([[0, 2, 76], [16, 2, 76], [32, 2, 76], [48, 8, 76], [56, 8, 76]]);
});

test("the last notes ring to the end of their bar and no further", () => {
  const { melody } = play([...left, ...line(0, [16, 76], [16, 77], [16, 77], [30, 74])]);
  expect(melody.at(-1)).toEqual([48, 16, 74]);
});

test("every note of both hands has its own id", () => {
  const score = fromTranscription(perform({ meters: BARS, piano: [...left, ...melody, [0, 4, 67]] }), "");
  const { accompaniment } = score as Score & { accompaniment: { left: Note[]; right: Note[] } };
  const ids = [...score.melody, ...accompaniment.left, ...accompaniment.right].map((note) => note.id);
  expect(new Set(ids).size).toBe(left.length + melody.length + 1);
});

test("beats, key and chords of a solo piano come from the melody model", () => {
  const heard: Transcription = perform({
    meters: BARS,
    piano: [...left, ...melody],
    keys: [[0, major("C")]],
    chords: [[0, "C:maj"], [32, "F:maj"], [48, "G:maj"]],
  });
  const score = fromTranscription(heard, "");
  expect(score.length).toBe(64);
  expect(score.chords.map((change) => [change.start, change.value?.root])).toEqual([[0, "C"], [32, "F"], [48, "G"]]);
});
