import abcjs, { type KeySignature, type VoiceItem } from "abcjs";
import { expect, test } from "vitest";
import { applyEdit, arrangeLeftHand, fromTranscription, parseChord, toAbc } from "./index";
import type { Change, Chord, Edit, Format, Key, Meter, Note, Score } from "./index";
import { FOUR, line, major, perform, random, type Written } from "./perform";

const THREE: Meter = { beats: 3, unit: 4 };
const SIX: Meter = { beats: 6, unit: 8 };

const notes = (prefix: string, written: Written[]) =>
  written.map(([start, duration, pitch], i): Note => ({ id: `${prefix}${i}`, start, duration, pitch }));

function song(parts: Partial<Omit<Score, "melody">> & { melody: Written[] }): Score {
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
    ...parts,
    melody: notes("m", parts.melody),
  };
}
const recorded = (left: Written[], right: Written[] = []) =>
  ({ type: "recorded", left: notes("l", left), right: notes("r", right) }) as const;

/** The music of one voice, without the header. */
const music = (score: Score, format: Format = "lead", voice = 0) =>
  toAbc(score, format)
    .abc.split("\n")
    .filter((text) => text.endsWith("|]"))[voice];

const parse = (abc: string) => abcjs.parseOnly(abc)[0];

test("Ode to Joy on both sheets", () => {
  const score = fromTranscription(
    perform({
      meters: [FOUR, FOUR, FOUR, FOUR],
      vocal: line(
        0,
        ...[64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64].map((pitch): [number, number] => [4, pitch]),
        [6, 64],
        [2, 62],
        [8, 62],
      ),
      keys: [[0, major("C")]],
      chords: [[0, "C:maj"], [16, "G:maj/3"], [32, "A:min"], [48, "C:maj"], [56, "G:7"]],
    }),
    "Bài ca niềm vui",
  );
  expect(toAbc({ ...score, composer: "L. v. Beethoven" }, "lead").abc).toBe(`X:1
T:Bài ca niềm vui
C:L. v. Beethoven
M:4/4
L:1/16
Q:1/4=120
K:C
"C"E4 E4 F4 G4|"G/B"G4 F4 E4 D4|"Am"C4 C4 D4 E4|"C"E6D2 "G7"D8|]
`);
  expect(toAbc(score, "piano").abc).toBe(`X:1
T:Bài ca niềm vui
M:4/4
L:1/16
Q:1/4=120
%%score {1 2}
V:1 clef=treble
V:2 clef=bass
K:C
V:1
E4 E4 F4 G4|G4 F4 E4 D4|C4 C4 D4 E4|E6D2 D8|]
V:2
C,,2G,,2C,2E,2 G,2E,2C,2G,,2|B,,2G,2B,2D2 G2D2B,2G,2|A,,2E,2A,2C2 E2C2A,2E,2|C,,2G,,2C,2G,,2 G,,2D,2F,2D,2|]
`);
});

test("lengths show the beats of the bar", () => {
  const written = (meter: Meter, ...steps: [number, number][]) =>
    music(
      song({
        meters: [{ start: 0, value: meter }],
        length: (meter.beats * 16) / meter.unit,
        melody: line(0, ...steps),
      }),
    );
  // Notes and rests off the beat, in 4/4.
  expect(written(FOUR, [2, 60], [4, 60], [2, 60], [8, 60])).toBe("C2C4C2 C8|]");
  expect(written(FOUR, [2, 60], [6, 60], [8, 60])).toBe("C2C6 C8|]");
  expect(written(FOUR, [3, 60], [3, 60], [2, 60], [1, 60], [2, 60], [1, 60], [4, 60])).toBe("C3C- C2C2 CC2C C4|]");
  expect(written(FOUR, [1, 60], [7, 60], [7, 60], [1, 60])).toBe("CC3- C4 C4- C3C|]");
  expect(written(FOUR, [4, 60], [8, 60], [4, 60])).toBe("C4 C4- C4 C4|]");
  expect(written(FOUR, [12, 60], [4, 60])).toBe("C12 C4|]");
  expect(written(FOUR, [14, 0], [2, 60])).toBe("z8 z4 z2C2|]");
  expect(written(FOUR, [1, 60], [15, 0])).toBe("Czz2 z4 z8|]");
  expect(written({ beats: 2, unit: 4 }, [2, 60], [4, 60], [2, 60])).toBe("C2C4C2|]");
  // The other meters.
  expect(written(THREE, [4, 60], [8, 60])).toBe("C4 C8|]");
  expect(written(THREE, [12, 60])).toBe("C12|]");
  expect(written(THREE, [2, 60], [4, 60], [6, 60])).toBe("C2C2- C2C2- C4|]");
  expect(written(SIX, [8, 60], [4, 60])).toBe("C6- C2C4|]");
  expect(written(SIX, [2, 60], [4, 60], [6, 0])).toBe("C2C4 z4z2|]");
  expect(written(SIX, [5, 60], [7, 60])).toBe("C4-CC- C6|]");
  expect(written({ beats: 12, unit: 8 }, [24, 60])).toBe("C12- C12|]");
  expect(written({ beats: 5, unit: 8 }, [10, 60])).toBe("C4- C6|]");
  expect(written({ beats: 7, unit: 8 }, [6, 60], [8, 60])).toBe("C4- C2C2- C6|]");
});

test("a pickup keeps the beats of the bar it belongs to", () => {
  const score = song({ meters: [{ start: 6, value: FOUR }], length: 22, melody: [[1, 5, 67], [6, 16, 72]] });
  // The bar line is six sixteenths away, so the first beat comes after two.
  expect(music(score)).toBe("zG- G4|c16|]");
});

test("a silent bar is one rest, except where abcjs cannot draw it", () => {
  const meters: Change<Meter>[] = [
    { start: 0, value: FOUR },
    { start: 32, value: THREE },
    { start: 44, value: { beats: 9, unit: 8 } },
    { start: 62, value: { beats: 5, unit: 8 } },
  ];
  const score = song({ meters, length: 72, melody: [[0, 16, 60]] });
  expect(music(score)).toBe("C16|z16|[M:3/4]z12|[M:9/8]z18|[M:5/8]z4 z4z2|]");
  const longer = [{ start: 0, value: THREE }, { start: 12, value: FOUR }];
  expect(music(song({ meters: longer, length: 28, melody: [[0, 12, 60]] }))).toBe("C12|[M:4/4]z8 z8|]");
});

test("a chord change splits a held note, and no chord shows nothing", () => {
  const chords = ["C", "Am", "", "F"].map((name, i): Change<Chord | null> => {
    return { start: 8 * i, value: parseChord(name || "none") ?? null };
  });
  const score = song({ length: 48, chords, melody: [[0, 28, 60]] });
  expect(music(score)).toBe('"C"C8- "Am"C8-|C8- "F"C4 z4|z16|]');
  expect(music(score, "piano")).toBe("C16-|C12 z4|z16|]");
});

test("accidentals follow the key, last for a bar and take their name from the chord", () => {
  const inKey = (tonic: Key["tonic"], chord: string, melody: Written[]) =>
    music(
      song({
        length: 32,
        keys: [{ start: 0, value: major(tonic) }],
        chords: [{ start: 0, value: parseChord(chord)! }],
        melody,
      }),
    ).replaceAll(`"${chord}"`, "");
  const fSharp = line(0, [4, 66], [4, 65], [4, 66], [4, 78], [4, 66], [12, 65]);
  expect(inKey("G", "C", fSharp)).toBe("F4 =F4 ^F4 f4|F4 =F4- F8|]");
  // Gb by the key, F# as the third of D.
  expect(inKey("Bb", "Bb", line(0, [16, 66], [16, 70]))).toBe("_G16|B16|]");
  expect(inKey("Bb", "D/F#", line(0, [16, 66], [16, 70]))).toBe("^F16|B16|]");
  expect(inKey("Bb", "Ab/Gb", line(0, [16, 66], [16, 68]))).toBe("_G16|_A16|]");
  // A tie joins two notes of one name, even when the key changes in between.
  const keys = [{ start: 0, value: major("E") }, { start: 16, value: major("Gb") }];
  expect(music(song({ length: 32, keys, melody: [[0, 32, 66]] }))).toBe("F16-|[K:Gb]F16|]");
  // C flat lies in the octave above B.
  expect(inKey("Gb", "Gb", line(0, [16, 71], [16, 60]))).toBe("c16|=C16|]");
});

test("a tied note does not show its accidental again, but the next note on that line does", () => {
  const keys = [{ start: 0, value: major("F") }];
  const later = (pitch: number) => music(song({ length: 32, keys, melody: line(0, [12, 72], [8, 68], [4, pitch], [8, 65]) }));
  expect(later(69)).toBe("c12 ^G4-|G4 A4 F8|]");
  expect(later(67)).toBe("c12 _A4-|A4 G4 F8|]");
  expect(later(68)).toBe("c12 _A4-|A4 _A4 F8|]");
  // A tie inside the bar is already covered by the first sign.
  expect(music(song({ keys, melody: line(0, [2, 72], [8, 68], [6, 67]) }))).toBe("c2_A6- A2G6|]");
});

test("a foreign note names the way it goes, and no line holds two notes of a chord", () => {
  const inF = (melody: Written[], right: Written[] = [], chord = "F") =>
    music(
      song({
        keys: [{ start: 0, value: major("F") }],
        chords: [{ start: 0, value: parseChord(chord)! }],
        melody,
        accompaniment: recorded([[0, 16, 41]], right),
      }),
      "piano",
    );
  // Up to A it is G sharp, down to G it is A flat.
  expect(inF(line(0, [4, 68], [12, 69]))).toBe("^G4 A4- A8|]");
  expect(inF(line(0, [4, 68], [12, 67]))).toBe("_A4 G4- G8|]");
  // The chord knows better, and so does the key.
  expect(inF(line(0, [4, 68], [12, 69]), [], "Fm")).toBe("_A4 =A4- A8|]");
  expect(inF(line(0, [4, 70], [12, 71]))).toBe("B4 =B4- B8|]");
  expect(inF([[0, 16, 69]], [[0, 16, 68]])).toBe("[^GA]16|]");
  expect(inF([[0, 16, 66]], [[0, 16, 65]], "D")).toBe("[F_G]16|]");
});

test("a change of key and meter stands at the bar line, in both hands", () => {
  const score = song({
    length: 28,
    meters: [{ start: 0, value: FOUR }, { start: 16, value: THREE }],
    keys: [{ start: 0, value: major("C") }, { start: 16, value: { tonic: "D", mode: "minor" } }],
    melody: line(0, [16, 60], [12, 70]),
    accompaniment: recorded([[0, 16, 48], [16, 12, 46]]),
  });
  expect(music(score, "piano", 0)).toBe("C16|[K:Dm][M:3/4]B12|]");
  expect(music(score, "piano", 1)).toBe("C,16|[K:Dm][M:3/4]B,,12|]");
});

test("the right hand shows chords in one voice and moving notes in a second one", () => {
  const left: Written[] = [[0, 16, 48], [0, 16, 55], [8, 8, 50]];
  const melody: Written[] = [[0, 12, 76], [12, 4, 74]];
  const chords = song({ melody, accompaniment: recorded(left, [[0, 12, 67], [0, 12, 72]]) });
  expect(music(chords, "piano", 0)).toBe("[Gce]12 d4|]");
  // A chord ends when the hand has to play the next one.
  expect(music(chords, "piano", 1)).toBe("[C,G,]8 D,8|]");

  const moving = song({ melody, accompaniment: recorded(left, [[0, 12, 72], [2, 2, 67], [4, 4, 69]]) });
  expect(toAbc(moving, "piano").abc).toContain("%%score {(1 3) 2}\nV:1 clef=treble\nV:2 clef=bass\nV:3 clef=treble\n");
  expect(music(moving, "piano", 0)).toBe("[ce]12 d4|]");
  expect(music(moving, "piano", 2)).toBe("x2G2 A4 x8|]");
  expect(music(moving, "lead")).toBe("e12 d4|]");
});

test("grace notes stand before their note and are clicked with it", () => {
  const score = song({ melody: [[0, 8, 72], [8, 8, 76]], accompaniment: recorded([[0, 16, 48]], [[8, 8, 67]]) });
  score.melody[1].grace = [{ pitch: 74, early: 0.14 }, { pitch: 75, early: 0.07 }];
  const { abc, notesAt } = toAbc(score, "piano");
  expect(music(score, "piano")).toBe("c8 {d^d}[Ge]8|]");
  const at = abc.lastIndexOf("{");
  for (let i = 0; i < "{d^d}[Ge]8".length; i++) expect(notesAt(at + i)).toEqual(["r0", "m1"]);
  expect(notesAt(at - 1)).toEqual([]);
});

test("a rolled chord has a wavy line where it starts, not where it goes on", () => {
  const score = song({ length: 32, melody: [[8, 16, 72]], accompaniment: recorded([[8, 8, 48]], [[8, 16, 64]]) });
  score.melody[0].roll = 0.1;
  expect(music(score, "piano", 0)).toBe("z8 !arpeggio![Ec]8-|[Ec]8 z8|]");
  // A lead sheet has only the tune, and one note cannot be rolled.
  expect(music(score, "lead")).toBe("z8 c8-|c8 z8|]");
});

test("a grace note a semitone below its note stands on the line below", () => {
  const score = song({ keys: [{ start: 0, value: major("Bb") }], melody: [[0, 8, 74], [8, 8, 72]] });
  const [first, second] = score.melody;
  const grace = [{ pitch: 73, early: 0.07 }];
  const melody = [{ ...first, grace }, { ...second, grace }];
  // C# leads up to D, and that sharp lasts for the bar. On the way down to C the same key is Db.
  expect(music({ ...score, melody })).toBe("{^c}d8 {_d}=c8|]");
});

test("a high passage is written an octave lower", () => {
  // With a short dip in the middle.
  const high = line(0, [4, 84], [4, 91], [4, 93], [4, 96], [4, 79], [4, 77], [4, 79], [4, 96], [4, 93], [4, 76]);
  const rest = line(40, ...Array.from({ length: 6 }, (): [number, number] => [4, 72]));
  const score = song({
    length: 64,
    melody: [...high, ...rest],
    accompaniment: recorded([[0, 16, 48]], [[8, 4, 84], [14, 2, 86], [40, 2, 67]]),
  });
  expect(music(score, "piano", 0)).toBe(
    `c'4 "^8va"g4 [ca]4 c'4|G4 F4 G4 c'4|a4 "^loco"e4 c4 c4|c4 c4 c4 c4|]`,
  );
  expect(music(score, "piano", 2)).toBe("x8 x4 x2d2|x16|x8 G2x2 x4|x16|]");
  expect(music(song({ melody: high.slice(1, 5).map(([start, ...more]): Written => [start - 4, ...more]) }))).toBe(
    `"^8va"g4 a4 c'4 G4|]`,
  );
});

test("8va stops for a few low notes, which would sink below the staff", () => {
  const pitches = [93, 93, 93, 93, 60, 60, 93, 93, 93, 93, 93, 93];
  const melody = line(0, ...pitches.map((pitch): [number, number] => [4, pitch]));
  expect(music(song({ length: 48, melody }))).toBe(
    `"^8va"a4 a4 a4 a4|"^loco"C4 C4 "^8va"a4 a4|a4 a4 a4 a4|]`,
  );
});

test("a single high note stays where it is", () => {
  expect(music(song({ melody: line(0, [4, 84], [4, 108], [4, 84], [4, 79]) }))).toBe("c'4 c'''4 c'4 g4|]");
});

test("no title or composer can break the sheet", () => {
  const shown: Record<string, string> = {
    "Khúc hát mùa xuân\nK:D\nX:2": "Khúc hát mùa xuân K:D X:2",
    "50\\% $1 $2 % off": "50/\uFF05 $1 $2 \uFF05 off",
    "back\\slash\\": "back/slash/",
    "\r\n %%score 1\u2028V:9 ": "\uFF05\uFF05score 1 V:9",
    "Đường về nhà $$$ [Official] \"MV\" {4K} |": "Đường về nhà $$$ [Official] \"MV\" {4K} |",
    "": "",
  };
  for (const [text, printed] of Object.entries(shown)) {
    const { abc } = toAbc({ ...song({ melody: [[0, 16, 60]] }), title: text, composer: text && `x ${text}` }, "piano");
    const { metaText, warnings, lines } = parse(abc);
    expect(warnings).toBeUndefined();
    // abcjs puts an invisible space before the wide percent sign that it draws.
    const plain = (value?: unknown) => String(value ?? "").replaceAll("\u200B", "");
    expect(plain(metaText.title)).toBe(printed);
    expect(plain(metaText.composer)).toBe(printed && `x ${printed}`);
    expect(lines[0].staff).toHaveLength(2);
  }
});

const METERS: Meter[] = [
  FOUR, THREE, SIX, FOUR,
  { beats: 2, unit: 4 }, { beats: 9, unit: 8 }, { beats: 12, unit: 8 }, { beats: 5, unit: 8 },
  { beats: 7, unit: 8 }, { beats: 5, unit: 4 }, { beats: 3, unit: 8 }, { beats: 2, unit: 2 }, { beats: 3, unit: 2 },
];
const KEYS: Key[] = [
  major("C"), major("Bb"), major("E"), major("Gb"), major("F#"),
  { tonic: "A", mode: "minor" }, { tonic: "Eb", mode: "minor" }, { tonic: "C#", mode: "minor" },
];
const CHORDS = ["C", "Bm/D", "D/F#", "Ebmaj7", "G#dim7", "F#7", "Gb", "Bbm7b5", "Aaug", "none"];

/** Any score that could exist, with notes in the places where they are hardest to write. */
function randomScore(seed: number): Score {
  const next = random(seed);
  const below = (count: number) => Math.floor(next() * count);
  const pick = <T>(values: T[]) => values[below(values.length)];
  const pickup = below(3) ? 0 : 1 + below(5);
  const starts = [pickup];
  const meters: Change<Meter>[] = [];
  for (let bar = 0; bar < 6; bar++) {
    const value = bar % 3 ? meters.at(-1)!.value : pick(METERS);
    if (bar % 3 === 0) meters.push({ start: starts.at(-1)!, value });
    starts.push(starts.at(-1)! + (value.beats * 16) / value.unit);
  }
  const length = starts.at(-1)!;
  const part = (lowest: number, size: number, keys: number): Written[] => {
    const written: Written[] = [];
    for (let at = below(6); at < length; at += below(2) ? 0 : below(9)) {
      const duration = Math.min(length - at, 1 + below(next() < 0.2 ? 30 : 8));
      // Never C and C# together: they share a line, and then abcjs mixes up their ties.
      let pitch = lowest + below(size);
      for (let i = below(keys); i >= 0; i--) written.push([at, duration, (pitch += 2 + below(4))]);
      at += duration;
    }
    return written;
  };
  const melody = part(65, 16, 1);
  const under = melody.filter(() => next() < 0.3).map(([start, duration]): Written => [start, duration, 58 + below(8)]);
  const melodyStarts = new Set(melody.map(([start]) => start));
  const inner = part(52, 10, 2).filter(([start]) => !melodyStarts.has(start));
  return song({
    length,
    meters,
    keys: [{ start: 0, value: pick(KEYS) }, { start: starts[3], value: pick(KEYS) }],
    chords: [0, 5, 16, 24, 40].map((start) => ({ start, value: parseChord(pick(CHORDS)) ?? null })),
    melody,
    accompaniment: below(4) ? recorded(part(34, 18, 3), [...under, ...inner]) : { type: "arranged", pattern: "broken" },
  });
}

type Drawn = {
  at: number;
  end: number;
  pitches: number[];
  fromTie: boolean;
  toTie: boolean;
  startChar: number;
  endChar: number;
};

/** Reads a voice like a player does: a sign counts for its line until the bar ends. */
function readVoice(items: VoiceItem[], key: KeySignature) {
  const drawn: Drawn[] = [];
  const barLines: number[] = [];
  let signature = key.accidentals ?? [];
  let signs = new Map<number, string>();
  // The keys that go on over a tie, by line of the staff.
  let held = new Map<number, number[]>();
  let at = 0;
  const pitchOn = (line: number) => {
    const step = ((line % 7) + 7) % 7;
    const sign = signs.get(line) ?? signature.find(({ note }) => note.toUpperCase() === "CDEFGAB"[step])?.acc;
    const shift = { sharp: 1, flat: -1, natural: 0, none: 0 }[sign ?? "none"] ?? NaN;
    return 60 + 12 * Math.floor(line / 7) + [0, 2, 4, 5, 7, 9, 11][step] + shift;
  };
  for (const item of items) {
    if (item.el_type === "key") signature = item.accidentals ?? [];
    if (item.el_type === "bar") {
      barLines.push(at);
      signs = new Map();
    }
    if (item.el_type !== "note") continue;
    const read = (item.pitches ?? []).map(({ pitch: line, accidental, endTie }): [number, number] => {
      if (endTie) {
        // Whoever reads "A" after a tied A flat does not know which one is meant, so that one needs a sign.
        if (accidental) return [line, NaN];
        const [pitch, ...others] = held.get(line) ?? [];
        held.set(line, others);
        if (pitch !== pitchOn(line)) signs.set(line, "unclear");
        return [line, pitch];
      }
      if (accidental) signs.set(line, accidental);
      return [line, pitchOn(line)];
    });
    held = new Map();
    for (const [line, pitch] of read) held.set(line, [...(held.get(line) ?? []), pitch]);
    const pitches = read.map(([, pitch]) => pitch);
    const { startChar, endChar } = item;
    const fromTie = Boolean(item.pitches?.some((pitch) => pitch.endTie));
    const toTie = Boolean(item.pitches?.some((pitch) => pitch.startTie));
    const end = at + Math.round(item.duration * 16);
    drawn.push({ at, end, pitches, fromTie, toTie, startChar, endChar });
    at = end;
  }
  return { drawn, barLines };
}

test("abcjs reads back every note of any score, and every click finds its note", () => {
  for (let seed = 1; seed <= 300; seed++) expectReadable(randomScore(seed), `seed ${seed}`);
});

test("the same is true after any corrections, and bar lines move no note", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const next = random(seed);
    const below = (limit: number) => Math.floor(next() * limit);
    let score = randomScore(seed);
    for (let step = 0; step < 12; step++) {
      const edit = randomEdit(score, below, `n${step}`);
      const before = structuredClone(score);
      const after = applyEdit(score, edit);
      const where = `seed ${seed}, ${JSON.stringify(edit)}`;
      expect(score, where).toEqual(before);
      if (after !== score) expect(after, where).not.toEqual(before);
      if (edit.type === "startBar" || edit.type === "setMeter") expect(after.melody, where).toEqual(before.melody);
      score = after;
    }
    expectReadable(score, `seed ${seed} after corrections`);
  }
});

function randomEdit(score: Score, below: (n: number) => number, id: string): Edit {
  const { melody, accompaniment } = score;
  const all = [...melody, ...(accompaniment.type === "recorded" ? [...accompaniment.left, ...accompaniment.right] : [])];
  // The last note may be gone already.
  const note = all[below(all.length)] ?? { id: "none", start: 0, pitch: 60 };
  const start = below(score.length);
  const hand = below(2) ? "right" : "left";
  const edits: Edit[] = [
    { type: "changeNote", id: note.id, pitch: note.pitch + below(25) - 12 },
    { type: "changeNote", id: note.id, start: note.start + below(9) - 4 },
    { type: "changeNote", id: note.id, duration: 1 + below(16) },
    { type: "addNote", id, hand, start, duration: 1 + below(8), pitch: hand === "right" ? 60 + below(24) : 36 + below(24) },
    { type: "removeNote", id: note.id },
    { type: "setChord", start, chord: parseChord(CHORDS[below(CHORDS.length)]) ?? null },
    { type: "startBar", start },
    { type: "startBar", start: start - (start % 2) },
    { type: "setMeter", start, meter: [FOUR, THREE, SIX, { beats: 2, unit: 4 } as const][below(4)] },
    { type: "transpose", semitones: below(5) - 2 },
  ];
  return edits[below(edits.length)];
}

function expectReadable(score: Score, name: string) {
  const isRecorded = score.accompaniment.type === "recorded";
  const barLines: number[] = score.meters.flatMap(({ start, value }, i) => {
    const end = score.meters[i + 1]?.start ?? score.length;
    const length = (value.beats * 16) / value.unit;
    return Array.from({ length: (end - start) / length }, (_, bar) => start + bar * length);
  });
  for (const format of ["lead", "piano"] as const) {
    const right = score.accompaniment.type === "recorded" ? score.accompaniment.right : [];
    const { abc, notesAt } = toAbc(score, format);
    const tune = parse(abc);
    const where = `${name}, ${format}\n${abc}`;
    expect(tune.warnings, where).toBeUndefined();
    expect(tune.lines, where).toHaveLength(1);
    const [treble, bass] = tune.lines[0].staff!;
    const under = right.filter((note) => isUnderMelody(score, note));
    const inner = right.filter((note) => !isUnderMelody(score, note));
    const parts =
      format === "piano"
        ? [
            { staff: treble, voice: 0, notes: [...score.melody, ...under] },
            { staff: bass, voice: 0, notes: arrangeLeftHand(score) },
            ...(inner.length ? [{ staff: treble, voice: 1, notes: inner }] : []),
          ]
        : [{ staff: treble, voice: 0, notes: score.melody }];
    expect((treble.voices?.length ?? 0) + (bass?.voices?.length ?? 0), where).toBe(parts.length);

    for (const { staff, voice, notes: played } of parts) {
      const notes = onPaper(played);
      const read = readVoice(staff.voices![voice], staff.key!);
      expect(read.barLines, where).toEqual([...barLines.filter((start) => start > 0), score.length]);
      const found = new Set<string>();
      for (const { at, end, pitches, fromTie, toTie, startChar, endChar } of read.drawn) {
        const sounding = notes.filter((note) => note.start <= at && at < note.start + note.duration);
        expect(pitches.sort(), where).toEqual(sounding.map((note) => note.pitch).sort());
        expect(fromTie, where).toBe(sounding.some((note) => note.start < at));
        expect(toTie, where).toBe(sounding.some((note) => note.start + note.duration > end));

        const isClickable = sounding.length > 0 && (staff === treble || isRecorded);
        const upwards = [...sounding].sort((a, b) => a.pitch - b.pitch);
        const clicked = isClickable ? upwards.map((note) => note.id) : [];
        for (let char = startChar; char < startChar + abc.slice(startChar, endChar).trimEnd().length; char++) {
          expect(notesAt(char), where).toEqual(clicked);
        }
        sounding.forEach((note) => found.add(note.id));
      }
      expect(found.size, where).toBe(notes.length);
    }
  }
}

/** Notes on one stem end together, and at the latest when the next one of their voice starts. */
const onPaper = (notes: Note[]) =>
  notes.map((note) => {
    const ends = notes.filter(({ start }) => start === note.start).map(({ start, duration }) => start + duration);
    const next = Math.min(...notes.map(({ start }) => start).filter((start) => start > note.start));
    return { ...note, duration: Math.min(Math.max(...ends), next) - note.start };
  });

const isUnderMelody = (score: Score, { start, duration }: Note) =>
  score.melody.some((note) => note.start === start && note.duration === duration);
