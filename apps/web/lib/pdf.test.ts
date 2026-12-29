import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chordName, toAbc, type Chord, type ChordQuality, type PitchName, type Score } from "@music-sheet-creator/score";
import { parseOnly } from "abcjs";
import { expect, test } from "vitest";
import { plainSigns } from "./drawing";
import { canWrite, createDocument, placeLines } from "./pdf";
import { samples } from "./sample";

const font = createRequire(import.meta.url).resolve("@expo-google-fonts/noto-serif/400Regular/NotoSerif_400Regular.ttf");
const doc = createDocument(readFileSync(font));

const NAMES = [..."ABCDEFG"].flatMap((letter) => [letter, `${letter}#`, `${letter}b`]) as PitchName[];
const QUALITIES: Record<ChordQuality, true> = {
  maj: true,
  min: true,
  dim: true,
  aug: true,
  sus2: true,
  sus4: true,
  "6": true,
  min6: true,
  "7": true,
  maj7: true,
  min7: true,
  minmaj7: true,
  "7sus4": true,
  dim7: true,
  hdim7: true,
};

test("every chord comes out of abcjs with the name that it had, in letters that the font has", () => {
  const chords: Chord[] = NAMES.flatMap((root, i) =>
    (Object.keys(QUALITIES) as ChordQuality[]).flatMap((quality) => [
      { root, quality },
      { root, quality, bass: NAMES[(i + 4) % NAMES.length] },
    ]),
  );
  const length = 16 * chords.length;
  const score: Score = {
    ...samples.song,
    length,
    timing: [
      { start: 0, time: 0 },
      { start: length, time: chords.length },
    ],
    meters: [{ start: 0, value: { beats: 4, unit: 4 } }],
    chords: chords.map((value, i) => ({ start: 16 * i, value })),
    melody: [],
  };
  const printed = parseOnly(toAbc(score, "lead").abc)[0]
    .lines.flatMap((line) => line.staff ?? [])
    .flatMap((staff) => staff.voices?.flat() ?? [])
    .flatMap((item) => ("chord" in item ? (item.chord ?? []) : []))
    .map((chord) => plainSigns(chord.name))
    .filter((text) => /^[A-G]/.test(text));
  expect(printed).toEqual(chords.map((chord) => chordName(chord)));
  for (const name of printed) expect(canWrite(doc, name), name).toBe(true);
});

test("the font has every Vietnamese letter", () => {
  const vowels = [..."aăâeêioôơuưy"].flatMap((vowel) =>
    ["", "\u0300", "\u0301", "\u0303", "\u0309", "\u0323"].map((tone) => (vowel + tone).normalize("NFC")),
  );
  for (const letter of ["đ", ...vowels]) {
    expect(letter).toHaveLength(1);
    expect(canWrite(doc, letter + letter.toUpperCase()), letter).toBe(true);
  }
});

test.each(["夜に駆ける", "Bài 🎹", "B♭"])("%s cannot be written, so it must not go into the PDF as text", (title) => {
  expect(canWrite(doc, title)).toBe(false);
});

test("no line is cut by the end of a page, and no line stands alone on the last one", () => {
  const gaps = { least: 12, most: 38 };
  for (let count = 1; count < 40; count++) {
    for (const height of [60, 95, 131, 170]) {
      const places = placeLines(Array(count).fill(height), 93, gaps);
      expect(places).toHaveLength(count);
      places.forEach(({ page, y }, i) => {
        const before = places[i - 1] ?? { page: 1, y: 93 - height - gaps.least };
        expect(y + height).toBeLessThan(841.89 - 39);
        if (page === before.page) expect(y - before.y).toBeGreaterThanOrEqual(height + gaps.least - 0.001);
        else expect({ page, y }).toEqual({ page: before.page + 1, y: 40 });
      });
      const last = places.filter(({ page }) => page === places.at(-1)!.page);
      expect(last.length === 1 && count > 1, `${count} lines of ${height}`).toBe(false);
    }
  }
});
