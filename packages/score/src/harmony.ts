import { mod } from "./numbers";
import type { Chord, ChordQuality, Key, PitchName } from "./types";

// Names lie on the line of fifths: F -1, C 0, G 1, D 2 ... A sharp is 7 steps up, a flat 7 steps down.
// Distances on this line give both the pitch and the right letter.
const LETTERS = "FCGDAEB";
const DEGREES = [0, 2, 4, -1, 1, 3, 5];

const accidentals = (text: string) => text.split("#").length - text.split("b").length;

const fifthsOf = (name: string) => LETTERS.indexOf(name[0]) - 1 + 7 * accidentals(name.slice(1));

function nameAt(fifths: number): PitchName {
  const single = fifths > 12 ? fifths - 12 : fifths < -8 ? fifths + 12 : fifths;
  const accidental = ["b", "", "#"][Math.floor((single + 1) / 7) + 1];
  return `${LETTERS[mod(single + 1, 7)]}${accidental}` as PitchName;
}

/** From a degree in the major scale, such as "b3". */
function degreeFifths(degree: string): number {
  const [, accidental, number] = /^([#b]*)(\d+)$/.exec(degree)!;
  return DEGREES[(Number(number) - 1) % 7] + 7 * accidentals(accidental);
}

/** 0 for C, 1 for C# and Db, and so on. */
export const pitchClass = (name: string) => mod(fifthsOf(name) * 7, 12);

/** How many sharps the key has. Flats are negative. */
export const signature = (key: Key) => fifthsOf(key.tonic) - (key.mode === "minor" ? 3 : 0);

/** The name of a pitch in a key: Eb in Bb major, D# in E major. */
export function spell(pitch: number, key: Key): PitchName {
  const lowest = signature(key) - (key.mode === "minor" ? 3 : 4);
  return nameAt(lowest + mod(pitch * 7 - lowest, 12));
}

/** The name of a quick note before `target`. Right below it stands C# to D, not Db to D, which needs two signs. */
export function spellLeading(pitch: number, name: PitchName, target: { pitch: number; name: PitchName }): PitchName {
  return target.pitch - pitch === 1 && name[0] === target.name[0] ? nameAt(fifthsOf(name) + 12) : name;
}

const isInKey = (name: PitchName, key: Key) => {
  const sharps = fifthsOf(name) - signature(key);
  return -1 <= sharps && sharps <= 5;
};

/**
 * Names notes that sound together, the lowest first, so that they are easy to read. A foreign flat right below the
 * next note is a sharp, G# to A, and no line of the staff holds two notes. White keys keep the name that people know.
 */
export function spellTogether(
  notes: { pitch: number; name: PitchName; isChordTone: boolean }[],
  next: { pitch: number; name: PitchName }[],
  key: Key,
): PitchName[] {
  const names = notes.map(({ pitch, name, isChordTone }) => {
    const target = next.find((note) => note.pitch === pitch + 1);
    return target && name.endsWith("b") && !isChordTone && !isInKey(name, key) ? spellLeading(pitch, name, target) : name;
  });
  notes.slice(1).forEach(({ pitch }, i) => {
    const [lower, upper] = [names[i], names[i + 1]];
    if (pitch - notes[i].pitch > 2 || lower[0] !== upper[0]) return;
    if (lower.endsWith("b")) names[i] = nameAt(fifthsOf(lower) + 12);
    else names[i + 1] = nameAt(fifthsOf(upper) - 12);
  });
  return names;
}

/** Writes A# major as Bb major. */
export function simplestKey({ tonic, mode }: Key): Key {
  const sharps = signature({ tonic, mode });
  return { tonic: Math.abs(sharps) > 6 ? nameAt(fifthsOf(tonic) - 12 * Math.sign(sharps)) : tonic, mode };
}

/** The first name is the one on the sheet. The others are what people type and what the model writes. */
const CHORDS: Record<ChordQuality, { degrees: string; names: string[] }> = {
  maj: { degrees: "1 3 5", names: ["", "maj", "M"] },
  min: { degrees: "1 b3 5", names: ["m", "min", "-"] },
  dim: { degrees: "1 b3 b5", names: ["dim", "°"] },
  aug: { degrees: "1 3 #5", names: ["aug", "+"] },
  sus2: { degrees: "1 2 5", names: ["sus2"] },
  sus4: { degrees: "1 4 5", names: ["sus4", "sus"] },
  "6": { degrees: "1 3 5 6", names: ["6", "maj6"] },
  min6: { degrees: "1 b3 5 6", names: ["m6", "min6", "-6"] },
  "7": { degrees: "1 3 5 b7", names: ["7"] },
  maj7: { degrees: "1 3 5 7", names: ["maj7", "M7"] },
  min7: { degrees: "1 b3 5 b7", names: ["m7", "min7", "-7"] },
  minmaj7: { degrees: "1 b3 5 7", names: ["m(maj7)", "minmaj7", "mmaj7", "mMaj7", "mM7"] },
  "7sus4": { degrees: "1 4 5 b7", names: ["7sus4", "7sus", "sus4(b7)"] },
  dim7: { degrees: "1 b3 b5 bb7", names: ["dim7", "°7"] },
  hdim7: { degrees: "1 b3 b5 b7", names: ["m7b5", "min7b5", "ø", "ø7", "hdim7"] },
};

const QUALITIES = new Map(
  Object.entries(CHORDS).flatMap(([quality, { names }]) => names.map((name) => [name, quality as ChordQuality])),
);

/** From the root up. The bass is not among them when it is a foreign note. */
export function chordTones(chord: Chord): PitchName[] {
  const root = fifthsOf(chord.root);
  return CHORDS[chord.quality].degrees.split(" ").map((degree) => nameAt(root + degreeFifths(degree)));
}

export function chordName({ root, quality, bass }: Chord): string {
  return root + CHORDS[quality].names[0] + (bass ? `/${bass}` : "");
}

/** Reads what a person types. A small first letter is fine, because phones and people in a hurry write "am". */
export function parseChord(text: string): Chord | undefined {
  const match = /^([A-Ga-g][#b]?)([^/]*?)(?:\/([A-Ga-g][#b]?))?$/.exec(text.trim());
  const quality = match && QUALITIES.get(match[2]);
  if (!quality) return undefined;
  const capital = (name: string) => (name[0].toUpperCase() + name.slice(1)) as PitchName;
  const root = capital(match[1]);
  const bass = capital(match[3] ?? root);
  return { root, quality, ...(bass !== root && { bass }) };
}

/** Reads a chord of the model, such as "D:maj/3". null is no chord, or one that cannot be read. */
export function parseHarte(label: string, key: Key): Chord | null {
  const match = /^([A-G][#b]*)(?::([^/]*))?(?:\/([#b]*\d+))?$/.exec(label.trim());
  if (!match) return null;
  const [, heardRoot, shorthand = "", degree = "1"] = match;
  const root = spell(pitchClass(heardRoot), key);
  const bass = nameAt(fifthsOf(root) + degreeFifths(degree));
  return { root, quality: harteQuality(shorthand), ...(bass !== root && { bass }) };
}

function harteQuality(shorthand: string): ChordQuality {
  const seventh = shorthand.replace(/\(.*/, "").replace(/9|11|13/, "7");
  const triad = (["min", "dim", "aug"] as const).find((name) => shorthand.startsWith(name));
  return QUALITIES.get(shorthand) ?? QUALITIES.get(seventh) ?? triad ?? "maj";
}
