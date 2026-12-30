import { arrangeLeftHand } from "./arrange";
import { barLength, barsOf, isCompound } from "./bars";
import { chordName, chordTones, pitchClass, signature, spell, spellLeading, spellTogether } from "./harmony";
import { highPassages } from "./octave";
import { beamStarts, restBar, splitNote, splitRest } from "./rhythm";
import { valueAt } from "./timeline";
import type { Format, Key, Meter, Note, PitchName, Score, Sheet } from "./types";
import { strike, voicesOf, type Strike } from "./voices";

type Voice = {
  hand: "right" | "left";
  strikes: Strike[];
  /** Printed above the staff. Whatever sounds there is split, so that the text has a place to stand. */
  texts: Map<number, string>;
  /** Notes made from the chords are not in the score, so a click on them finds nothing. */
  clickable: boolean;
  /** The second voice of a staff leaves the rests to the first one. */
  rest: "z" | "x";
};

export function toAbc(score: Score, format: Format): Sheet {
  let abc = "";
  const struck = new Map<number, string[]>();
  const write = (text: string, ids?: string[]) => {
    if (ids) for (let i = 0; i < text.length; i++) struck.set(abc.length + i, ids);
    abc += text;
  };

  // The first key starts with the song.
  const keyAt = (start: number) => valueAt(score.keys, start)!;
  const passages = highPassages(score.melody);
  const isHigh = (start: number) => passages.some(({ from, to }) => from <= start && start < to);
  const bars = barsOf(score);
  // abcjs makes every whole rest as short as a bar of the first meter, even after a change to a longer one.
  const cutsWholeRests = barLength(score.meters[0].value) < 16;

  const writeVoice = ({ hand, strikes, texts, clickable, rest }: Voice) => {
    bars.forEach((bar, i) => {
      const key = keyAt(bar.start);
      const keyChanged = i > 0 && keyText(key) !== keyText(keyAt(bars[i - 1].start));
      const meterChanged = i > 0 && meterText(bar.meter) !== meterText(bars[i - 1].meter);
      if (keyChanged) write(`[K:${keyText(key)}]`);
      if (meterChanged) write(`[M:${meterText(bar.meter)}]`);

      const accidentals = new Map<string, string>();
      const writeStrike = (strike: Strike, at: number, length: number) => {
        const { start, end, notes } = strike;
        const names = namesOf(score, strike, strikes);
        const pitchOf = (pitch: number, note: Note) => {
          const main = { pitch: note.pitch, name: names.get(note)! };
          const name = pitch === note.pitch ? main.name : spellLeading(pitch, nameAt(score, pitch, start), main);
          const written = hand === "right" && isHigh(start) ? pitch - 12 : pitch;
          return pitchText(written, name, key, accidentals, at > start);
        };
        const grace = at === start ? notes.flatMap((note) => note.grace?.map(({ pitch }) => pitchOf(pitch, note)) ?? []) : [];
        const isRolled = at === start && new Set(notes.map((note) => note.roll ?? 0)).size > 1;
        const upwards = [...notes].sort((a, b) => a.pitch - b.pitch);
        const pitches = upwards.map((note) => pitchOf(note.pitch, note)).join("");
        write(
          (texts.get(at) ?? "") +
            (grace.length ? `{${grace.join("")}}` : "") +
            (isRolled ? "!arpeggio!" : "") +
            (notes.length > 1 ? `[${pitches}]` : pitches) +
            `${lengthText(length)}${at + length < end ? "-" : ""}`,
          clickable ? upwards.map((note) => note.id) : undefined,
        );
      };

      const beams = beamStarts(bar.meter, hand);
      const inBar = (at: number) => at - bar.start + bar.offset;
      const barEnd = bar.start + bar.length;
      let at = bar.start;
      while (at < barEnd) {
        const next = strikes.find((strike) => strike.end > at);
        const strike = next && next.start <= at ? next : undefined;
        const textStarts = [...texts.keys()].filter((start) => start > at);
        const stop = Math.min(barEnd, strike?.end ?? next?.start ?? barEnd, ...textStarts);
        const isSilentBar = !strike && rest === "z" && stop - at === barLength(bar.meter);
        const split = strike ? splitNote : isSilentBar ? restBar : splitRest;
        const lengths = split(bar.meter, inBar(at), inBar(stop));
        for (const length of strike || !cutsWholeRests ? lengths : lengths.flatMap(halveWhole)) {
          if (at > bar.start && beams.includes(inBar(at))) write(" ");
          if (strike) writeStrike(strike, at, length);
          else write(`${texts.get(at) ?? ""}${rest}${lengthText(length)}`);
          at += length;
        }
      }
      write(i === bars.length - 1 ? "|]\n" : "|");
    });
  };

  const { accompaniment } = score;
  const [upper, inner] = format === "piano" ? voicesOf(score) : [strike(score.melody), []];

  const texts = new Map<number, string>();
  const addText = (start: number, text: string) => texts.set(start, `${texts.get(start) ?? ""}"${text}"`);
  for (const { start, value } of format === "lead" ? score.chords : []) if (value) addText(start, chordName(value));
  for (const { from, to } of passages) {
    addText(from, "^8va");
    if (to < Infinity) addText(to, "^loco");
  }

  const none = new Map<number, string>();
  const voices: Voice[] = [
    { hand: "right", strikes: upper, texts, clickable: true, rest: "z" },
  ];
  if (format === "piano") {
    const clickable = accompaniment.type === "recorded";
    voices.push({ hand: "left", strikes: strike(arrangeLeftHand(score)), texts: none, clickable, rest: "z" });
  }
  if (inner.length) voices.push({ hand: "right", strikes: inner, texts: none, clickable: true, rest: "x" });

  write(header(score, voices.length));
  voices.forEach((voice, i) => {
    if (voices.length > 1) write(`V:${i + 1}\n`);
    writeVoice(voice);
  });
  return { abc, notesAt: (char) => struck.get(char) ?? [] };
}

function header({ title, composer, meters, keys, tempo }: Score, voices: number): string {
  const meter = meters[0].value;
  const clefs = ["V:1 clef=treble", "V:2 clef=bass", "V:3 clef=treble"].slice(0, voices);
  return [
    "X:1",
    `T:${plainText(title)}`,
    ...(composer ? [`C:${plainText(composer)}`] : []),
    `M:${meterText(meter)}`,
    "L:1/16",
    isCompound(meter) ? `Q:3/8=${Math.round((tempo * 2) / 3)}` : `Q:1/4=${tempo}`,
    ...(voices > 1 ? [`%%score {${voices > 2 ? "(1 3)" : "1"} 2}`, ...clefs] : []),
    `K:${keyText(keys[0].value)}`,
    "",
  ].join("\n");
}

/** Titles come from strangers. A line break, a comment, a backslash or a font switch would be read as ABC. */
const plainText = (text: string) =>
  text
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim()
    .replaceAll("\\", "/")
    .replaceAll("%", "\\%")
    .replaceAll("$", "$$$$");

const halveWhole = (length: number) => (length === 16 ? [8, 8] : [length]);

const meterText = ({ beats, unit }: Meter) => `${beats}/${unit}`;
const keyText = ({ tonic, mode }: Key) => `${tonic}${mode === "minor" ? "m" : ""}`;
const lengthText = (length: number) => (length === 1 ? "" : `${length}`);

function chordToneAt(score: Score, pitch: number, start: number): PitchName | undefined {
  const chord = valueAt(score.chords, start);
  const tones = chord ? [...chordTones(chord), chord.bass ?? chord.root] : [];
  return tones.find((tone) => pitchClass(tone) === pitch % 12);
}

/** The name comes from where the note starts, so that a tie over a key change joins two equal notes. */
const nameAt = (score: Score, pitch: number, start: number): PitchName =>
  chordToneAt(score, pitch, start) ?? spell(pitch, valueAt(score.keys, start)!);

/** What the notes of one stem are called, seen together and with what comes after them in their voice. */
function namesOf(score: Score, { start, notes }: Strike, voice: Strike[]): Map<Note, PitchName> {
  const named = ({ pitch, start }: Note) => ({ pitch, name: nameAt(score, pitch, start) });
  const upwards = [...notes].sort((a, b) => a.pitch - b.pitch);
  const names = spellTogether(
    upwards.map((note) => ({ ...named(note), isChordTone: !!chordToneAt(score, note.pitch, start) })),
    voice.find((next) => next.start > start)?.notes.map(named) ?? [],
    valueAt(score.keys, start)!,
  );
  return new Map(upwards.map((note, i) => [note, names[i]]));
}

const octaveOf = (pitch: number, sign = "") =>
  Math.floor((pitch - (sign === "#" ? 1 : sign === "b" ? -1 : 0)) / 12) - 1;

/** "F#5", like the sheet writes it. Middle C is C4. */
export function noteName(score: Score, id: string): string | undefined {
  for (const voice of voicesOf(score)) {
    for (const strike of voice) {
      const note = strike.notes.find((one) => one.id === id);
      const name = note && namesOf(score, strike, voice).get(note)!;
      if (name) return name + octaveOf(note.pitch, name[1]);
    }
  }
}

/**
 * `accidentals` holds what earlier notes of the bar have set, by line of the staff. A tied note keeps the sign that it
 * had before the bar line without showing it. The next note on that line then shows its own, whatever it is.
 */
function pitchText(
  pitch: number,
  name: PitchName,
  key: Key,
  accidentals: Map<string, string>,
  isTied: boolean,
): string {
  const [letter, sign = ""] = name;
  const octave = octaveOf(pitch, sign);
  const line = letter + octave;
  const sharps = signature(key);
  const inKey = "FCGDAEB".indexOf(letter) < sharps ? "#" : "BEADGCF".indexOf(letter) < -sharps ? "b" : "";
  const isShown = !isTied && sign !== (accidentals.get(line) ?? inKey);
  const mark = !isShown ? "" : sign === "#" ? "^" : sign === "b" ? "_" : "=";
  if (!isTied) accidentals.set(line, sign);
  else if (sign !== inKey && !accidentals.has(line)) accidentals.set(line, "tied");
  return mark + (octave > 4 ? letter.toLowerCase() + "'".repeat(octave - 5) : letter + ",".repeat(4 - octave));
}
