import { expect, test } from "vitest";
import { chordName, fromTranscription, toAbc, toPlayback, type Meter, type Score, type Transcription } from "./index";
import { FOUR, line, major, perform, random, written, type Tune, type Written } from "./perform";

const NINE: Meter = { beats: 9, unit: 8 };
const FIVE: Meter = { beats: 5, unit: 8 };
const SIX: Meter = { beats: 6, unit: 8 };
const TWO: Meter = { beats: 2, unit: 4 };

const odeToJoy = line(
  0,
  ...[64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64].map((pitch): [number, number] => [4, pitch]),
  [6, 64],
  [2, 62],
  [8, 62],
);

const write = (tune: Tune) => fromTranscription(perform(tune), "Tune");
const meters = (score: Score) => score.meters.map(({ start, value }) => `${start}: ${value.beats}/${value.unit}`);
const chords = (score: Score) =>
  score.chords.map(({ start, value }) => `${start}: ${value ? chordName(value) : "-"}`);
/** One long note for every bar, so that the song has notes to the end. */
const drone = (bars: Meter[]): Written[] => {
  let at = 0;
  return bars.map(({ beats, unit }) => [(at += (beats * 16) / unit) - (beats * 16) / unit, (beats * 16) / unit, 72]);
};

test("a sung tune comes back as it was written", () => {
  const tune: Tune = {
    meters: [FOUR, FOUR, FOUR, FOUR],
    vocal: odeToJoy,
    keys: [[0, major("C")]],
    chords: [[0, "C:maj"]],
    jitter: 0.02,
  };
  const score = write(tune);
  expect(written(score.melody)).toEqual(odeToJoy);
  expect(score).toMatchObject({ version: 1, title: "Tune", composer: "", tempo: 120, length: 64 });
  expect(score.accompaniment).toEqual({ type: "arranged", pattern: "broken" });
  expect(new Set(score.melody.map((note) => note.id)).size).toBe(15);
  expect(write(tune)).toEqual(score);
});

test("the beats follow a singer who slows down", () => {
  const quarter = (start: number) => 0.5 + (start / 64) * 0.5;
  const score = write({ meters: [FOUR, FOUR, FOUR, FOUR], vocal: odeToJoy, quarter });
  expect(written(score.melody)).toEqual(odeToJoy);
  expect(score.timing.map(({ start }) => start)).toEqual(Array.from({ length: 16 }, (_, i) => 4 * i));
  // The last quarter takes nearly twice as long as the first.
  const times = score.timing.map(({ time }) => time);
  expect(times[1] - times[0]).toBeCloseTo(0.51, 1);
  expect(times[15] - times[14]).toBeCloseTo(0.94, 1);
});

test("beats that the model skips are filled in", () => {
  const notes = line(0, [6, 67], [6, 69], [6, 71], [2, 72], [2, 71], [2, 69], [12, 67], [18, 67]);
  const hears = (position: number) => [1, 3, 5, 7].includes(position);
  const score = write({ meters: [NINE, NINE, NINE], vocal: notes, hears });
  expect(meters(score)).toEqual(["0: 9/8"]);
  expect(written(score.melody)).toEqual(notes);
  expect(score.timing).toHaveLength(27);

  const half = write({ meters: [FOUR, FOUR, FOUR, FOUR], vocal: odeToJoy, hears: (position) => position === 1 });
  expect(written(half.melody)).toEqual(odeToJoy);
});

test("a bar that is shorter than its meter says gets its real meter", () => {
  const heard = perform({ meters: [FOUR, { beats: 3, unit: 4 }, FOUR, FOUR], vocal: drone([FOUR, FOUR, FOUR]) });
  const score = fromTranscription({ ...heard, beats: heard.beats.map((beat) => ({ ...beat, meter: FOUR })) }, "");
  expect(meters(score)).toEqual(["0: 4/4", "16: 3/4", "28: 4/4"]);
});

test("beats before the first bar line are a pickup", () => {
  const notes = line(0, [2, 67], [2, 67], [8, 72], [8, 71]);
  const score = write({ meters: [FOUR, FOUR], missing: 3, vocal: notes });
  expect(meters(score)).toEqual(["4: 4/4"]);
  expect(written(score.melody)).toEqual(notes);
  expect(score.length).toBe(20);
});

test("notes before the first beat get beats of their own", () => {
  const score = write({ meters: [FOUR, FOUR], vocal: line(-6, [2, 67], [4, 69], [16, 72]) });
  expect(meters(score)).toEqual(["8: 4/4"]);
  expect(written(score.melody)).toEqual(line(2, [2, 67], [4, 69], [16, 72]));
  expect(score.timing[0].start).toBe(0);
});

test("silent bars before the music are left out", () => {
  const score = write({ meters: [FOUR, FOUR, FOUR, FOUR], vocal: line(36, [4, 67], [8, 69], [16, 72]) });
  expect(written(score.melody)).toEqual(line(4, [4, 67], [8, 69], [16, 72]));
  expect(score).toMatchObject({ length: 32, meters: [{ start: 0, value: FOUR }] });
  // The third bar was heard after 1.5 seconds and two bars of two seconds each.
  expect(score.timing[0]).toEqual({ start: 0, time: 5.5 });
});

test("a note slightly before the first beat belongs to it", () => {
  const score = write({ meters: [FOUR], vocal: [[-0.4, 16, 72]] });
  expect(meters(score)).toEqual(["0: 4/4"]);
  expect(score.melody[0].start).toBe(0);
});

test("the song ends with the bar of its last note", () => {
  expect(write({ meters: [FOUR, FOUR, FOUR, FOUR], vocal: [[0, 18, 72]] }).length).toBe(32);
  // The model stops after two beats, but the voice goes on for two bars.
  const early = perform({ meters: [FOUR, FOUR], vocal: [[0, 30, 72]] });
  const score = fromTranscription({ ...early, beats: early.beats.slice(0, 2) }, "");
  expect(score).toMatchObject({ length: 32, meters: [{ start: 0, value: FOUR }] });
  expect(written(score.melody)).toEqual([[0, 30, 72]]);
});

test("a lone 9/8 bar in a 4/4 song loses the eighth on which the player lingers", () => {
  const score = write({
    meters: [FOUR, FOUR, NINE, FOUR],
    vocal: [...line(0, [16, 67], [16, 69]), ...line(32, [2, 71], [2, 72], [10, 74], [4, 72], [16, 67])],
  });
  expect(meters(score)).toEqual(["0: 4/4"]);
  expect(written(score.melody).slice(2)).toEqual(line(32, [2, 71], [2, 72], [8, 74], [4, 72], [16, 67]));
});

test("a lone 5/8 bar becomes 2/4 and a lone 7/8 bar 3/4", () => {
  const vocal = [...line(0, [16, 67], [16, 67]), ...line(32, [2, 71], [2, 72], [6, 74], [16, 67], [16, 67])];
  const five = write({ meters: [FOUR, FOUR, FIVE, FOUR, FOUR], vocal });
  expect(meters(five)).toEqual(["0: 4/4", "32: 2/4", "40: 4/4"]);
  expect(written(five.melody).slice(2)).toEqual(line(32, [2, 71], [2, 72], [4, 74], [16, 67], [16, 67]));

  const seven = write({ meters: [FOUR, FOUR, { beats: 7, unit: 8 }, FOUR, FOUR], vocal: drone([FOUR, FOUR, FOUR]) });
  expect(meters(seven)).toEqual(["0: 4/4", "32: 3/4", "44: 4/4"]);
});

test("in a bar full of eighths the last two become shorter", () => {
  const eighths = Array.from({ length: 9 }, (_, i): [number, number] => [2, 60 + i]);
  const score = write({
    meters: [FOUR, FOUR, NINE, FOUR],
    vocal: [...line(0, [16, 67], [16, 67]), ...line(32, ...eighths, [16, 72])],
  });
  expect(written(score.melody).slice(2)).toEqual(
    line(32, ...eighths.slice(0, 7), [1, 67], [1, 68], [16, 72]),
  );
});

test("other short bars stay as they are", () => {
  const kept = (bars: Meter[]) => meters(write({ meters: bars, vocal: drone(bars) }));
  expect(kept([FOUR, FOUR, TWO, FOUR, FOUR])).toEqual(["0: 4/4", "32: 2/4", "40: 4/4"]);
  expect(kept([FOUR, FOUR, FOUR, FOUR, NINE, NINE])).toEqual(["0: 4/4", "64: 9/8"]);
  expect(kept([SIX, SIX, NINE, SIX])).toEqual(["0: 6/8", "24: 9/8", "42: 6/8"]);
});

test("chords move to the nearest beat and the last one there wins", () => {
  const score = write({
    meters: [FOUR, FOUR, FOUR],
    vocal: drone([FOUR, FOUR, FOUR]),
    chords: [
      [3.3, "C:maj"],
      [12.4, "F:maj"],
      [17, "G:maj"],
      [24, "G:maj"],
      [26.5, "D:min"],
      [28.9, "E:min"],
      [36, "N"],
    ],
  });
  expect(chords(score)).toEqual(["0: -", "4: C", "12: F", "16: G", "28: Em", "36: -"]);
  const compound = write({ meters: [SIX, SIX], vocal: drone([SIX, SIX]), chords: [[0, "C:maj"], [8, "F:maj"]] });
  expect(chords(compound)).toEqual(["0: C", "6: F"]);
  // Half way between two beats it is an early change, as pop music likes them.
  const early = write({ meters: [FOUR], vocal: drone([FOUR]), quarter: () => 1, chords: [[6, "C:maj"]] });
  expect(chords(early)).toEqual(["0: -", "8: C"]);
  // The beats of a pickup count back from the bar line.
  const pickup = write({ meters: [SIX, SIX], missing: 2, vocal: line(0, [8, 67], [12, 72]), chords: [[3, "C:maj"]] });
  expect(chords(pickup)).toEqual(["0: -", "2: C"]);
});

test("a key change moves to the nearest bar line", () => {
  const bars = [FOUR, FOUR, FOUR, FOUR];
  const score = write({
    meters: bars,
    vocal: drone(bars),
    keys: [
      [2, major("A#")],
      [17, major("Bb")],
      [35, major("C")],
    ],
  });
  expect(score.keys).toEqual([
    { start: 0, value: major("Bb") },
    { start: 32, value: major("C") },
  ]);
  expect(write({ meters: bars, vocal: drone(bars) }).keys).toEqual([{ start: 0, value: major("C") }]);
});

test("instruments fill the bars in which nobody sings", () => {
  const intro = line(0, [4, 84], [4, 83], [4, 81], [8, 79]);
  const score = write({
    meters: [FOUR, FOUR, FOUR, FOUR],
    vocal: [[20, 12, 67], [32, 4, 69]],
    // The guitar goes on under the voice and closes the song.
    instrumental: [...intro, ...line(24, [8, 76], [16, 77], [16, 72])],
  });
  expect(written(score.melody)).toEqual([...intro, ...line(20, [12, 67], [4, 69]), [48, 16, 72]]);
});

test("a low voice is written in the octave where people read it", () => {
  const low = odeToJoy.map(([start, duration, pitch]): Written => [start, duration, pitch - 24]);
  const bars = [FOUR, FOUR, FOUR, FOUR, FOUR];
  const score = write({ meters: bars, vocal: low, instrumental: [[64, 16, 48]] });
  expect(written(score.melody)).toEqual([...odeToJoy, [64, 16, 48]]);
});

test("a quick note into the next one becomes a grace note", () => {
  const heard = perform({ meters: [FOUR], vocal: line(0, [8, 67], [8, 72]) });
  const sing = (start: number, end: number, pitch: number) => ({ start, end, pitch, source: "vocal" as const });
  const beat = heard.beats[2].time;
  const notes: Transcription["notes"] = [heard.notes[0], sing(beat - 0.04, beat + 0.03, 71), heard.notes[1]];
  const { melody } = fromTranscription({ ...heard, notes }, "");
  expect(written(melody)).toEqual(line(0, [8, 67], [8, 72]));
  expect(melody.map((note) => note.grace)).toEqual([undefined, [{ pitch: 71, early: expect.closeTo(0.04) }]]);
  // No grace note: a long one, one that starts together with the tune, and a stutter on the same pitch.
  const others = [
    sing(beat - 0.04, beat + 0.4, 64),
    sing(beat, beat + 0.05, 64),
    sing(beat - 0.04, beat + 0.03, 72),
  ];
  for (const extra of others) {
    const { melody } = fromTranscription({ ...heard, notes: [heard.notes[0], extra, heard.notes[1]] }, "");
    expect(melody.map(({ pitch, grace }) => [pitch, grace])).toEqual([[67, undefined], [72, undefined]]);
  }
});

test("a breath of a sixteenth between two notes is not written", () => {
  const score = write({ meters: [FOUR], vocal: [[0, 3, 67], [4, 2, 69], [8, 8, 71]] });
  expect(written(score.melody)).toEqual([[0, 4, 67], [4, 2, 69], [8, 8, 71]]);
});

test("a song without a pulse cannot be written", () => {
  const heard = perform({ meters: [FOUR], vocal: [[0, 4, 72]] });
  expect(() => fromTranscription({ ...heard, beats: [] }, "")).toThrow("no-beat");
  expect(() => fromTranscription({ ...heard, beats: heard.beats.slice(0, 1) }, "")).toThrow("no-beat");
});

test("a song in which no notes were heard is one silent bar", () => {
  expect(write({ meters: [FOUR, FOUR] })).toMatchObject({ length: 16, melody: [] });
  expect(write({ meters: [FOUR, FOUR], piano: [] })).toMatchObject({ length: 16, melody: [] });
  // Not even a bar line was heard.
  expect(write({ meters: [FOUR], missing: 2 })).toMatchObject({ length: 8, meters: [{ start: 8, value: FOUR }] });
});

test("whatever the models hear, the score is sound", () => {
  const next = random(3);
  const below = (count: number) => Math.floor(next() * count);
  const noise = (count: number) =>
    Array.from({ length: below(count) }, () => {
      const start = next() * 30;
      return { start, end: start + next() * 2, pitch: 21 + below(88) };
    });
  for (let run = 0; run < 300; run++) {
    const beats: Transcription["beats"] = [];
    let [time, position, meter] = [next() * 3, 1 + below(4), FOUR];
    for (let i = below(50) + 2; i > 0; i--, time += (0.3 + next()) / meter.unit) {
      beats.push({ time, position, meter });
      position = below(20) ? position + 1 : 1 + below(meter.beats);
      if (position > meter.beats) [position, meter] = [1, [FOUR, FOUR, TWO, SIX, NINE, FIVE][below(6)]];
    }
    const score = fromTranscription(
      {
        engine: "noise",
        duration: 30,
        beats,
        keys: [{ time: next() * 9, key: major("E") }],
        chords: noise(9).map(({ start }) => ({ time: start, chord: ["A:min", "N", "D#:7/3"][below(3)] })),
        notes: noise(60).map((note) => ({ ...note, source: below(2) ? "vocal" : "instrumental" })),
        ...(below(2) && { piano: noise(99).map((note) => ({ ...note, velocity: 60 })) }),
      },
      "",
    );
    const { melody, accompaniment, timing, length } = score;
    const all = accompaniment.type === "recorded" ? [...melody, ...accompaniment.left, ...accompaniment.right] : melody;
    expect(new Set(all.map((note) => note.id)).size).toBe(all.length);
    expect(all.every((note) => note.start >= 0 && note.duration >= 1)).toBe(true);
    expect(all.every((note) => note.start + note.duration <= length)).toBe(true);
    expect(melody.every((note, i) => i === 0 || melody[i - 1].start + melody[i - 1].duration <= note.start)).toBe(true);
    expect(timing.every((beat, i) => i === 0 || beat.time > timing[i - 1].time)).toBe(true);
    for (const format of ["lead", "piano"] as const) {
      expect(toAbc(score, format).abc).not.toMatch(/NaN|undefined/);
      expect(toPlayback(score, format).every((note) => note.end > note.start)).toBe(true);
    }
  }
});
