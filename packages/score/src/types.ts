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

/** `pitch` is the MIDI number that sounds. */
export type Note = {
  id: string;
  start: number;
  duration: number;
  pitch: number;
  /** The quick notes right before this one, `early` seconds ahead of it. The first one comes first. */
  grace?: Grace[];
  /** In a chord whose keys go down one after the other: the seconds from `start` to this key. May be below zero. */
  roll?: number;
};

export type Grace = { pitch: number; early: number };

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

/** `notesAt` finds the notes that are written at a character of `abc`: all of one stem, the lowest first. */
export type Sheet = { abc: string; notesAt(char: number): string[] };

/** One note to play, in seconds of the recording. */
export type PlayedNote = { start: number; end: number; pitch: number; hand: "right" | "left" };

/** One correction. Places and lengths count sixteenths, like the score. */
export type Edit =
  /** Joins the notes that the hand strikes at `start`. The caller chooses the id, so that it can find the note again. */
  | { type: "addNote"; id: string; hand: "right" | "left"; start: number; duration: number; pitch: number }
  /** `start` and `duration` change for all notes on the same stem, `pitch` only for this one. */
  | { type: "changeNote"; id: string; start?: number; duration?: number; pitch?: number }
  | { type: "removeNote"; id: string }
  /** From `start` until the next chord. */
  | { type: "setChord"; start: number; chord: Chord | null }
  | { type: "removeChord"; start: number }
  /** Makes `start` the beginning of a bar. All later bar lines move along. */
  | { type: "startBar"; start: number }
  /** From the bar that holds `start` until the next change of meter. */
  | { type: "setMeter"; start: number; meter: Meter }
  | { type: "transpose"; semitones: number }
  /** How the left hand plays the chords. Changes nothing when it was recorded. */
  | { type: "setPattern"; pattern: "broken" | "block" };
