import { fromTranscription, type Key, type Score, type Transcription } from "@music-sheet-creator/score";

/**
 * Notes one after the other: `C#5:4` is a quarter note, `D5+F#5` a chord, `-` a rest, `G5~F#5` a quick slide into F#5.
 * The last length goes on.
 */
type Line = string;

/** A song in 4/4, as somebody would play it. */
type Tune = {
  /** Beats before the first bar line. */
  pickup: number;
  key: Key;
  /** Quarter notes per minute. */
  tempo: number;
  /** Bars after which a phrase ends. The player slows down before them. */
  phraseEnds: number[];
  /** Harte names, one for each half bar from the first bar line. */
  chords: string;
  vocal?: Line;
  instrumental?: Line;
  piano?: { right: Line; left: Line };
};

const auldLangSyne: Tune = {
  pickup: 1,
  key: { tonic: "F", mode: "major" },
  tempo: 88,
  phraseEnds: [3, 11, 19, 27, 35],
  chords: `
    F:maj D:min  G:min7 C:7  F:maj F:maj
    F:maj F:maj  C:7 C:7  F:maj F:7  Bb:maj Bb:maj  F:maj/3 D:min  G:min7 C:7  Bb:maj C:7  F:maj F:maj
    F:maj F:maj  C:7 C:7  A:min D:min  Bb:maj Bb:maj  F:maj/3 D:min  G:min7 C:7  Bb:maj C:7  F:maj F:maj
    F:maj F:maj  C:maj/3 C:7  D:min F:7  Bb:maj G:min7  A:min D:min  G:min7 C:7  Bb:maj C:7  F:maj F:maj
    F:maj F:maj  C:maj/3 C:7  D:min F:7  Bb:maj7 Bb:maj  F:maj/5 D:min  G:min7 C:7  Bb:maj C:7  F:maj F:maj`,
  instrumental: "D5:4 | C5:6 A4:2 A4:4 F4 | G4:6 A4:2 G4:8 |",
  vocal: `
    -:48 C4:4 |
    F4:6 E4:2 F4:4 A4 | G4:6 F4:2 G4:4 A4:2 G4 | F4:6 F4:2 A4:4 C5 | D5:12 D5:4 |
    C5:6 A4:2 A4:4 F4 | G4:6 F4:2 G4:4 A4:2 G4 | F4:6 D4:2 D4:4 C4 | F4:12 D5:4 |
    C5:6 A4:2 A4:4 F4 | G4:6 F4:2 G4:4 D5 | C5:6 A4:2 A4:4 C5 | D5:12 F5:4 |
    C5:6 A4:2 A4:4 F4 | G4:6 F4:2 G4:4 A4:2 G4 | F4:6 D4:2 D4:4 C4 | F4:12 C4:4 |
    F4:6 E4:2 F4:4 A4 | G4:6 F4:2 G4:4 A4:2 G4 | F4:6 G4:2 A4:4 C5 | D5:10 C5:2 D5:4 |
    C5:6 A4:2 A4:4 F4 | G4:6 F4:2 G4:4 A4:2 G4 | F4:6 D4:2 D4:4 C4 | F4:12 D5:4 |
    C5:6 A4:2 A4:4 F4 | G4:6 F4:2 G4:4 D5 | C5:6 A4:2 A4:4 C5 | D5:8 F5:6 D5:2 |
    C5:6 A4:2 A4:4 F4 | G4:6 F4:2 G4:4 A4:2 G4 | F4:6 D4:2 D4:4 C4 | F4:16 |`,
};

const CANON_BASS = `
  D3:2 A3 D4 F#4 A2 E3 A3 C#4 | B2 F#3 B3 D4 F#2 C#3 F#3 A3 |
  G2 D3 G3 B3 D2 A2 D3 F#3 | G2 D3 G3 B3 A2 E3 A3 C#4 |`;

const canon: Tune = {
  pickup: 0,
  key: { tonic: "D", mode: "major" },
  tempo: 72,
  phraseEnds: [8, 16, 24, 29],
  chords: `${"D:maj A:maj B:min F#:min G:maj D:maj G:maj A:maj ".repeat(7)} D:maj D:maj`,
  piano: {
    right: `
      F#5:8 E5 | D5 C#5 | B4 A4 | B4 C#5 |
      D5+F#5:8 C#5+E5 | B4+D5 A4+C#5 | G4+B4 F#4+A4 | G4+B4 A4+C#5:4 C#5:2 E5 |
      D5:4 F#5 A5 G5 | F#5 D5 F#5 E5 | D5 B4 D5 A5 | G5 B5 A5 G5 |
      F#5:2 E5 F#5 A5 E5 D5 E5 A5 | D5 C#5 D5 F#5 C#5 B4 C#5 F#5 | B4 A4 B4 D5 A4 G4 A4 D5 | B4 D5 G5 F#5 E5 F#5 G5 E5 |
      A5:2 F#5:1 G5 A5:2 F#5:1 G5 A5 A4 B4 C#5 D5 E5 F#5 G5 | F#5:2 D5:1 E5 F#5:2 F#4:1 G4 A4 B4 A4 G4 A4 F#4 G4 A4 |
      G4:2 B4:1 A4 G4:2 F#4:1 E4 F#4 E4 D4 E4 F#4 G4 A4 B4 | G4:2 B4:1 A4 B4:2 C#5:1 D5 A4 B4 C#5 D5 E5 F#5 G5 A5 |
      A5+D6+F#6:6 F#6:2 A5+C#6+E6:6 E6:2 | F#5+B5+D6:6 D6:2 F#5+A5+C#6:6 C#6:2 |
      D5+G5+B5:6 B5:2 D5+F#5+A5:6 A5:2 | D5+G5+B5:4 B5:2 D6 E5+A5+C#6:4 B5:2 G5 |
      G5~F#5:8 E5 | E5~D5 C#5 | G4+B4 F#4+A4 | G4+B4 G4+A4+C#5 |
      F#4+A4+D5:16 |`,
    left: `${CANON_BASS.repeat(7)} D2:2 A2 D3 F#3 A3:8 |`,
  },
};

export type SampleId = "song" | "solo";

/** The page shows them under names in its own language, which stand in `messages`. */
export const samples: Record<SampleId, Score> = {
  song: fromTranscription(perform(auldLangSyne), "Auld Lang Syne"),
  solo: fromTranscription(perform(canon), "Canon in D"),
};

/** Stands in for the transcriber: turns a tune into seconds, at the pace of a player who breathes. */
function perform({ pickup, key, tempo, phraseEnds, chords, vocal, instrumental, piano }: Tune): Transcription {
  const bars = phraseEnds.at(-1)!;
  const times = [0.4];
  for (let beat = 0; beat < pickup + bars * 4; beat++) {
    const left = Math.min(...phraseEnds.map((bar) => pickup + bar * 4 - beat).filter((beats) => beats > 0));
    times.push(times[beat] + (60 / tempo) * (1 + 0.06 * Math.max(0, 4 - left)));
  }
  const second = (start: number) => {
    const beat = Math.min(Math.floor(start / 4), times.length - 2);
    return times[beat] + (start / 4 - beat) * (times[beat + 1] - times[beat]);
  };
  const play = (line: Line = "") =>
    readLine(line).flatMap(({ start, duration, pitch, slide }) => {
      const note = { start: second(start), end: second(start + duration) - 0.02, pitch, velocity: 70 };
      return slide ? [{ ...note, start: note.start - 0.06, end: note.start, pitch: slide }, note] : [note];
    });
  const right = play(piano?.right);
  const tune = right.filter((note) => !right.some((other) => other.start === note.start && other.pitch > note.pitch));
  return {
    engine: "sample",
    duration: times.at(-1)! + 1,
    beats: times.slice(0, -1).map((time, beat) => {
      return { time, position: ((beat + 4 - pickup) % 4) + 1, meter: { beats: 4, unit: 4 } };
    }),
    keys: [{ time: times[0], key }],
    chords: words(chords).map((chord, i) => ({ time: second(4 * pickup + 8 * i), chord })),
    notes: [
      ...play(vocal).map((note) => ({ ...note, source: "vocal" as const })),
      ...[...play(instrumental), ...tune].map((note) => ({ ...note, source: "instrumental" as const })),
    ],
    ...(piano && { piano: [...right, ...play(piano.left)] }),
  };
}

function words(text: string): string[] {
  return text.split(/[\s|]+/).filter(Boolean);
}

function readLine(line: Line) {
  let at = 0;
  let duration = 0;
  return words(line).flatMap((word) => {
    const [names, length] = word.split(":");
    if (length) duration = Number(length);
    const start = at;
    at += duration;
    if (names === "-") return [];
    return names.split("+").map((name) => {
      const [pitch, slide] = name.split("~").reverse().map(pitchOf);
      return { start, duration, pitch, slide };
    });
  });
}

function pitchOf(name: string): number {
  const step = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[name[0]]!;
  return 12 * (Number(name.at(-1)) + 1) + step + (name[1] === "#" ? 1 : name[1] === "b" ? -1 : 0);
}
