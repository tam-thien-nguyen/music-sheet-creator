import { arrangeLeftHand } from "./arrange";
import { barLength, barsOf, isCompound } from "./bars";
import { chordName, chordTones, pitchClass, signature, spell, spellLeading } from "./harmony";
import { highPassages } from "./octave";
import { beamStarts, restBar, splitNote, splitRest } from "./rhythm";
import { groupByStart, valueAt } from "./timeline";
import type { Format, Key, Meter, Note, PitchName, Score, Sheet } from "./types";

/** Notes struck together. The first one answers for the whole. */
type Strike = { start: number; end: number; notes: Note[] };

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
  const ids = new Map<number, string>();
  const write = (text: string, id?: string) => {
    if (id) for (let i = 0; i < text.length; i++) ids.set(abc.length + i, id);
    abc += text;
  };

  // The first key starts with the song.
  const keyAt = (start: number) => valueAt(score.keys, start)!;
  // The name comes from where the note starts, so that a tie over a key change joins two equal notes.
  const nameOf = (pitch: number, start: number) => {
    const chord = valueAt(score.chords, start);
    const tones = chord ? [...chordTones(chord), chord.bass ?? chord.root] : [];
    return tones.find((tone) => pitchClass(tone) === pitch % 12) ?? spell(pitch, keyAt(start));
  };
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
      const writePitch = (pitch: number, note: Note) => {
        const name = spellLeading(pitch, nameOf(pitch, note.start), {
          pitch: note.pitch,
          name: nameOf(note.pitch, note.start),
        });
        const written = hand === "right" && isHigh(note.start) ? pitch - 12 : pitch;
        write(pitchText(written, name, key, accidentals), clickable ? note.id : undefined);
      };
      const writeStrike = ({ start, end, notes }: Strike, at: number, length: number) => {
        const id = clickable ? notes[0].id : undefined;
        write(texts.get(at) ?? "", id);
        if (at === start && notes.some((note) => note.grace)) {
          write("{", id);
          for (const note of notes) for (const pitch of note.grace ?? []) writePitch(pitch, note);
          write("}", id);
        }
        if (notes.length > 1) write("[", id);
        for (const note of [...notes].sort((a, b) => a.pitch - b.pitch)) writePitch(note.pitch, note);
        if (notes.length > 1) write("]", id);
        write(`${lengthText(length)}${at + length < end ? "-" : ""}`, id);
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
  const right = accompaniment.type === "recorded" && format === "piano" ? accompaniment.right : [];
  const melodyLengths = new Map(score.melody.map((note) => [note.start, note.duration]));
  const underMelody = right.filter((note) => melodyLengths.get(note.start) === note.duration);
  const inner = right.filter((note) => !underMelody.includes(note));

  const texts = new Map<number, string>();
  const addText = (start: number, text: string) => texts.set(start, `${texts.get(start) ?? ""}"${text}"`);
  for (const { start, value } of format === "lead" ? score.chords : []) if (value) addText(start, chordName(value));
  for (const { from, to } of passages) {
    addText(from, "^8va");
    if (to < Infinity) addText(to, "^loco");
  }

  const none = new Map<number, string>();
  const voices: Voice[] = [
    { hand: "right", strikes: strike([...score.melody, ...underMelody]), texts, clickable: true, rest: "z" },
  ];
  if (format === "piano") {
    const clickable = accompaniment.type === "recorded";
    voices.push({ hand: "left", strikes: strike(arrangeLeftHand(score)), texts: none, clickable, rest: "z" });
  }
  if (inner.length) voices.push({ hand: "right", strikes: strike(inner), texts: none, clickable: true, rest: "x" });

  write(header(score, voices.length));
  voices.forEach((voice, i) => {
    if (voices.length > 1) write(`V:${i + 1}\n`);
    writeVoice(voice);
  });
  return { abc, noteAt: (char) => ids.get(char) };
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

/** Notes that start together become one chord, which ends when the next one starts. */
function strike(notes: Note[]): Strike[] {
  return groupByStart(notes).map((together, i, all) => {
    const { start } = together[0];
    const longest = Math.max(...together.map((note) => note.duration));
    return { start, end: Math.min(start + longest, all[i + 1]?.[0].start ?? Infinity), notes: together };
  });
}

/** `accidentals` holds what earlier notes of the bar have set, by line of the staff. */
function pitchText(pitch: number, name: PitchName, key: Key, accidentals: Map<string, string>): string {
  const [letter, sign = ""] = name;
  const octave = Math.floor((pitch - (sign === "#" ? 1 : sign === "b" ? -1 : 0)) / 12) - 1;
  const line = letter + octave;
  const sharps = signature(key);
  const inKey = "FCGDAEB".indexOf(letter) < sharps ? "#" : "BEADGCF".indexOf(letter) < -sharps ? "b" : "";
  const mark = sign === (accidentals.get(line) ?? inKey) ? "" : sign === "#" ? "^" : sign === "b" ? "_" : "=";
  accidentals.set(line, sign);
  return mark + (octave > 4 ? letter.toLowerCase() + "'".repeat(octave - 5) : letter + ",".repeat(4 - octave));
}
