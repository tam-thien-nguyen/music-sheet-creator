import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";
import { soundFor } from "./player";

const PIANO = Array.from({ length: 88 }, (_, i) => 21 + i);

test.each([
  [21, "A0.mp3", 0],
  [60, "C4.mp3", 0],
  [61, "C4.mp3", 1],
  [62, "Ds4.mp3", -1],
  [70, "A4.mp3", 1],
  [108, "C8.mp3", 0],
])("pitch %i plays %s, moved by %i half tones", (pitch, file, halfTones) => {
  const sound = soundFor(pitch);
  expect(sound.file).toBe(file);
  expect(12 * Math.log2(sound.rate)).toBeCloseTo(halfTones);
});

test("every key of the piano has a recording at most one half tone away", () => {
  const folder = join(dirname(createRequire(import.meta.url).resolve("@audio-samples/piano-mp3-velocity8/package.json")), "audio");
  // The same names as in scripts/assets.mjs.
  const files = readdirSync(folder).map((file) => file.replace("#", "s").replace("v8", ""));
  for (const pitch of PIANO) {
    const { file, rate } = soundFor(pitch);
    expect(files).toContain(file);
    expect(Math.abs(12 * Math.log2(rate))).toBeLessThan(1.01);
  }
});
