import { expect, test } from "vitest";
import { chordName, fromTranscription, parseChord, type Chord, type ChordQuality, type Key } from "./index";
import { FOUR, major, perform } from "./perform";

const QUALITIES: Record<ChordQuality, string> = {
  maj: "C",
  min: "Cm",
  dim: "Cdim",
  aug: "Caug",
  sus2: "Csus2",
  sus4: "Csus4",
  "6": "C6",
  min6: "Cm6",
  "7": "C7",
  maj7: "Cmaj7",
  min7: "Cm7",
  minmaj7: "Cm(maj7)",
  "7sus4": "C7sus4",
  dim7: "Cdim7",
  hdim7: "Cm7b5",
};

/** What the sheet shows for a chord of the model. */
function heard(chord: string, key: Key = major("C")) {
  const score = fromTranscription(
    perform({ meters: [FOUR], vocal: [[0, 16, 72]], keys: [[0, key]], chords: [[0, chord]] }),
    "",
  );
  return score.chords[0].value && chordName(score.chords[0].value);
}

test("every chord can be typed the way the sheet shows it", () => {
  for (const [quality, name] of Object.entries(QUALITIES)) {
    const chord: Chord = { root: "C", quality: quality as ChordQuality };
    expect(chordName(chord)).toBe(name);
    expect(parseChord(name)).toEqual(chord);
    const slash: Chord = { root: "Bb", quality: quality as ChordQuality, bass: "F#" };
    expect(parseChord(chordName(slash))).toEqual(slash);
    // The font of the PDF has no signs for flat and sharp.
    expect(chordName(slash)).toMatch(/^Bb[ -~]*\/F#$/);
  }
});

test("a chord can be typed in the usual other ways", () => {
  const same = [
    ["Bm/D", "Bmin/D", "B-/D", " bm/d "],
    ["Cmaj7", "CM7"],
    ["Caug", "C+"],
    ["Cdim", "C°"],
    ["Cm7b5", "Cø"],
    ["Csus4", "Csus"],
    ["C", "CM", "Cmaj", "C/C"],
    ["Bbm", "bbm"],
  ];
  for (const [first, ...others] of same) {
    expect(parseChord(first)).toBeDefined();
    for (const other of others) expect(parseChord(other), other).toEqual(parseChord(first));
  }
});

test("text that is not a chord is refused", () => {
  for (const text of ["", "H", "Cfoo", "C/", "C/H", "C//G", "/G", "Bm/D/F", "hello", "C##"]) {
    expect(parseChord(text), text).toBeUndefined();
  }
});

test("chords of the model get the name a musician would write", () => {
  const names: Record<string, string | null> = {
    "C:maj": "C",
    C: "C",
    "B:min/b3": "Bm/D",
    "A:min7/b7": "Am7/G",
    "G:7/3": "G7/B",
    "G:sus4(b7)": "G7sus4",
    "F:maj6": "F6",
    "D:min6": "Dm6",
    "B:hdim7/b5": "Bm7b5/F",
    "B:dim7": "Bdim7",
    "A:minmaj7": "Am(maj7)",
    "C:sus2/5": "Csus2/G",
    "G:9": "G7",
    "F:maj9": "Fmaj7",
    "D:min11": "Dm7",
    "G:13": "G7",
    "C:maj(9)": "C",
    "D:min(b9)": "Dm",
    "D:min-what": "Dm",
    "D:what": "D",
    N: null,
    X: null,
    "??": null,
  };
  for (const [label, name] of Object.entries(names)) expect(heard(label), label).toBe(name);
});

test("roots are spelled in the key of the song", () => {
  const inKey = (key: Key, labels: string[]) => labels.map((label) => heard(label, key));
  const black = ["A#:maj", "C#:maj", "D#:maj", "F#:maj", "G#:maj"];
  expect(inKey(major("Bb"), black)).toEqual(["Bb", "Db", "Eb", "Gb", "Ab"]);
  expect(inKey(major("E"), black)).toEqual(["A#", "C#", "D#", "F#", "G#"]);
  expect(inKey({ tonic: "A", mode: "minor" }, black)).toEqual(["Bb", "C#", "Eb", "F#", "G#"]);
  expect(inKey({ tonic: "G", mode: "minor" }, black)).toEqual(["Bb", "Db", "Eb", "F#", "Ab"]);
});

test("the bass is spelled from its chord, in any key", () => {
  expect(heard("D:maj/3", major("Bb"))).toBe("D/F#");
  expect(heard("D#:maj/3", major("Bb"))).toBe("Eb/G");
  expect(heard("C:min/b3", major("E"))).toBe("Cm/Eb");
  // F double sharp is written as G.
  expect(heard("D#:maj/3", major("E"))).toBe("D#/G");
});

test("the sheet writes a key with the fewest accidentals", () => {
  const written = (key: Key) =>
    fromTranscription(perform({ meters: [FOUR], vocal: [[0, 16, 72]], keys: [[0, key]] }), "").keys[0].value;
  expect(written(major("A#"))).toEqual(major("Bb"));
  expect(written(major("C#"))).toEqual(major("Db"));
  expect(written(major("Cb"))).toEqual(major("B"));
  expect(written({ tonic: "A#", mode: "minor" })).toEqual({ tonic: "Bb", mode: "minor" });
  expect(written(major("F#"))).toEqual(major("F#"));
  expect(written(major("Gb"))).toEqual(major("Gb"));
});
