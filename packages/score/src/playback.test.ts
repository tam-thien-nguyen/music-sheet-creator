import { expect, test } from "vitest";
import { fromTranscription, timeAt, toPlayback, type PlayedNote, type Score } from "./index";
import { FOUR, line, perform, type Written } from "./perform";

const melody = line(0, [4, 76], [4, 77], [8, 79], [16, 72], [16, 74]);
const left: Written[] = [[0, 16, 48], [16, 16, 53], [32, 16, 55]];
const slower = (start: number) => 0.5 + start / 60;
const tune = { meters: [FOUR, FOUR, FOUR], quarter: slower };

const near = (played: PlayedNote[], hand: PlayedNote["hand"]) =>
  played.filter((note) => note.hand === hand).map(({ start, pitch }) => `${pitch} at ${start.toFixed(1)}`);

test("the sheet plays at the pace of the recording", () => {
  const heard = perform({ ...tune, piano: [...melody, ...left, [16, 16, 67]] });
  const played = toPlayback(fromTranscription(heard, ""), "piano");
  expect(played).toHaveLength(heard.piano!.length);
  // The robot lets go of every key 0.02 seconds early.
  for (const { start, end, pitch } of heard.piano!) {
    const match = played.find((note) => note.pitch === pitch)!;
    expect(match.start).toBeCloseTo(start, 2);
    expect(Math.abs(match.end - end)).toBeLessThan(0.1);
    expect(match.hand).toBe(pitch < 60 ? "left" : "right");
  }
  expect(played.map((note) => note.start)).toEqual(played.map((note) => note.start).sort((a, b) => a - b));
});

test("a lead sheet plays its chords, so that a wrong one is heard", () => {
  const piano = [...melody, ...left, [16, 16, 67] as Written];
  const heard = perform({ ...tune, piano, chords: [[0, "C:maj"], [32, "G:maj/3"]] });
  const played = toPlayback(fromTranscription(heard, ""), "lead");
  const times = [heard.beats[0], heard.beats[4], heard.beats[8]].map((beat) => beat.time.toFixed(1));
  const sung = heard.piano!.slice(0, melody.length);
  expect(near(played, "right")).toEqual(sung.map(({ start, pitch }) => `${pitch} at ${start.toFixed(1)}`));
  expect(near(played, "left")).toEqual([
    ...[48, 52, 55].map((pitch) => `${pitch} at ${times[0]}`),
    ...[48, 52, 55].map((pitch) => `${pitch} at ${times[1]}`),
    ...[47, 50, 55].map((pitch) => `${pitch} at ${times[2]}`),
  ]);
});

test("a song plays with the left hand that its sheet shows", () => {
  const score = fromTranscription(perform({ ...tune, vocal: melody, chords: [[0, "C:maj"]] }), "");
  const played = toPlayback(score, "piano").filter((note) => note.hand === "left");
  expect(played.slice(0, 5).map((note) => note.pitch)).toEqual([36, 43, 48, 52, 55]);
});

test("grace notes sound right before their note, and never before the recording starts", () => {
  const score: Score = {
    ...fromTranscription(perform({ meters: [FOUR], vocal: [[0, 8, 76], [8, 8, 77]] }), ""),
    timing: [{ start: 0, time: 0.05 }, { start: 4, time: 0.55 }],
  };
  score.melody[0].grace = [74, 75];
  score.melody[1].grace = [75];
  const right = toPlayback(score, "piano").map(({ start, end, pitch }) => [pitch, start.toFixed(2), end.toFixed(2)]);
  expect(right).toEqual([
    // There is no time left for the D in front of it.
    [75, "0.00", "0.05"],
    [76, "0.05", "1.05"],
    [75, "0.98", "1.05"],
    [77, "1.05", "2.05"],
  ]);
});

test("every place of the score has its second, also between and outside of the beats", () => {
  const timing = [{ start: 0, time: 1 }, { start: 4, time: 2 }, { start: 8, time: 4 }];
  expect([0, 2, 4, 5, 8, 12].map((start) => timeAt({ timing }, start))).toEqual([1, 1.5, 2, 2.5, 4, 6]);
  expect(timeAt({ timing }, -4)).toBe(0);
});
