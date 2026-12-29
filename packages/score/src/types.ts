/** What was heard, in seconds. The only thing the transcriber sends. */
export type Transcription = {
  engine: string;
  duration: number;
  /** `position` counts in `meter.unit` from 1, which is the first beat of a bar. The model may skip positions. */
  beats: { time: number; position: number; meter: Meter }[];
  keys: { time: number; key: Key }[];
  /** Harte syntax: "B:min/b3". "N" means no chord. */
  chords: { time: number; chord: string }[];
  notes: { start: number; end: number; pitch: number; source: "vocal" | "instrumental" }[];
  /** Every note of both hands. Only for a solo piano recording. */
  piano?: { start: number; end: number; pitch: number; velocity: number }[];
};

/** What is written on paper. `start`, `duration` and `length` count sixteenth notes from the first beat of the song. */
export type Score = {
  version: 1;
  title: string;
  composer: string;
  /** Quarter notes per minute. */
  tempo: number;
  length: number;
  /** The second in the recording at which each beat was played, so the sheet can be heard next to the recording. */
  timing: { start: number; time: number }[];
  /** Everything before the first meter is a pickup bar. */
  meters: Change<Meter>[];
  keys: Change<Key>[];
  /** null means no chord. */
  chords: Change<Chord | null>[];
  /** Sorted by `start`, and no two notes overlap. */
  melody: Note[];
  accompaniment: Accompaniment;
};

export type Accompaniment =
  | { type: "arranged"; pattern: "broken" | "block" }
  /** `right` holds the notes that the right hand plays below the melody. */
  | { type: "recorded"; left: Note[]; right: Note[] };

/** In effect until the next change. */
export type Change<T> = { start: number; value: T };

/** `pitch` is the MIDI number that sounds. `grace` holds the quick notes right before this one. */
export type Note = { id: string; start: number; duration: number; pitch: number; grace?: number[] };

export type Meter = { beats: number; unit: 2 | 4 | 8 | 16 };

export type PitchName = `${"A" | "B" | "C" | "D" | "E" | "F" | "G"}${"" | "#" | "b"}`;

export type Key = { tonic: PitchName; mode: "major" | "minor" };

export type Chord = { root: PitchName; quality: ChordQuality; bass?: PitchName };

export type ChordQuality =
  | "maj"
  | "min"
  | "dim"
  | "aug"
  | "sus2"
  | "sus4"
  | "6"
  | "min6"
  | "7"
  | "maj7"
  | "min7"
  | "minmaj7"
  | "7sus4"
  | "dim7"
  | "hdim7";

/** `lead`: melody and chord symbols. `piano`: both hands. */
export type Format = "lead" | "piano";

/** `noteAt` finds the note that was clicked, from a character position in `abc`. */
export type Sheet = { abc: string; noteAt(char: number): string | undefined };

/** One note to play, in seconds of the recording. */
export type PlayedNote = { start: number; end: number; pitch: number; hand: "right" | "left" };
