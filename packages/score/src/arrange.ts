import { barsOf } from "./bars";
import { chordTones, pitchClass } from "./harmony";
import { mod } from "./numbers";
import { valueAt } from "./timeline";
import type { Chord, Note, Score } from "./types";

/** What the left hand plays: the notes of the recording, or notes made from the chords. */
export function arrangeLeftHand(score: Score): Note[] {
  if (score.accompaniment.type === "recorded") return score.accompaniment.left;
  const play = { broken, block }[score.accompaniment.pattern];
  const starts = new Set([...barsOf(score), ...score.chords].map(({ start }) => start));
  const spans = [...starts].filter((start) => start < score.length).sort((a, b) => a - b);
  return spans
    .flatMap((start, i) => {
      const chord = valueAt(score.chords, start);
      return chord ? play(chord, start, (spans[i + 1] ?? score.length) - start) : [];
    })
    .map((note, i) => ({ id: `a${i}`, ...note }));
}

/** Eighth notes that walk up the chord and back down. */
function broken(chord: Chord, start: number, length: number): Omit<Note, "id">[] {
  const count = Math.ceil(length / 2);
  const { bass, others } = voicing(chord, 36);
  const rootAbove = !chord.quality.includes("7") || bass % 12 !== pitchClass(chord.root);
  const tones = others.filter((tone) => rootAbove || tone !== pitchClass(chord.root));
  const ladder = [bass];
  for (let pitch = bass + 6; ladder.length < count; pitch++) if (tones.includes(pitch % 12)) ladder.push(pitch);
  return Array.from({ length: count }, (_, i) => ({
    start: start + 2 * i,
    duration: Math.min(2, length - 2 * i),
    pitch: ladder[Math.min(i, count - i + (count % 2))],
  }));
}

/** The whole chord, held. */
function block(chord: Chord, start: number, length: number): Omit<Note, "id">[] {
  const { bass, others } = voicing(chord, 41);
  const above = others.map((tone) => mod(tone - bass, 12)).filter((step) => step > 0);
  return [0, ...above.sort((a, b) => a - b)].map((step) => ({ start, duration: length, pitch: bass + step }));
}

/** The bass within an octave from `lowest`, and the pitch classes of the chord. */
function voicing(chord: Chord, lowest: number) {
  const bass = lowest + mod(pitchClass(chord.bass ?? chord.root) - lowest, 12);
  return { bass, others: chordTones(chord).map(pitchClass) };
}
