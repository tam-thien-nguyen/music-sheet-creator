import { barLength, barsOf } from "./bars";
import { pitchClass, simplestKey, spell } from "./harmony";
import { mod } from "./numbers";
import { tidyChanges, valueAt } from "./timeline";
import type { Change, Chord, Edit, Meter, Note, Score } from "./types";
import { rightHand, strike, type Strike } from "./voices";

const LOWEST = 21;
const HIGHEST = 108;

const inOrder = (a: Note, b: Note) => a.start - b.start || a.pitch - b.pitch;

/** Carries out one correction. Gives back the same object when that is impossible or would change nothing. */
export function applyEdit(score: Score, edit: Edit): Score {
  switch (edit.type) {
    case "addNote":
      return addNote(score, edit);
    case "changeNote":
      return changeNote(score, edit);
    case "removeNote":
      return findNote(score, edit.id) ? mapNotes(score, (note) => (note.id === edit.id ? [] : [note])) : score;
    case "setChord":
      return withChords(score, [...score.chords, { start: edit.start, value: edit.chord }]);
    case "removeChord":
      return withChords(score, score.chords.filter((chord) => chord.start !== edit.start));
    case "startBar":
      return startBar(score, edit.start);
    case "setMeter":
      return setMeter(score, edit.start, edit.meter);
    case "transpose":
      return transpose(score, edit.semitones);
    case "setPattern": {
      const { accompaniment } = score;
      if (accompaniment.type === "recorded" || accompaniment.pattern === edit.pattern) return score;
      return { ...score, accompaniment: { type: "arranged", pattern: edit.pattern } };
    }
  }
}

/** A note that can be changed, with the length that it has on paper. */
export function findNote(score: Score, id: string): Note | undefined {
  for (const voice of voicesOf(score)) {
    for (const { start, end, notes } of voice) {
      const note = notes.find((one) => one.id === id);
      if (note) return { ...note, duration: end - start };
    }
  }
}

function voicesOf(score: Score): Strike[][] {
  const { upper, inner } = rightHand(score);
  const { accompaniment } = score;
  return [upper, inner, accompaniment.type === "recorded" ? accompaniment.left : []].map(strike);
}

/** Passes every note of the score through `change`, which may leave it out. */
function mapNotes(score: Score, change: (note: Note) => Note[]): Score {
  const map = (notes: Note[]) => notes.flatMap(change).sort(inOrder);
  const { accompaniment } = score;
  return {
    ...score,
    melody: map(score.melody),
    accompaniment:
      accompaniment.type === "recorded"
        ? { type: "recorded", left: map(accompaniment.left), right: map(accompaniment.right) }
        : accompaniment,
  };
}

function allNotes({ melody, accompaniment }: Score): Note[] {
  return accompaniment.type === "recorded" ? [...melody, ...accompaniment.left, ...accompaniment.right] : melody;
}

const isOnPiano = ({ pitch, grace = [] }: Pick<Note, "pitch" | "grace">) =>
  [pitch, ...grace].every((key) => LOWEST <= key && key <= HIGHEST);

/** Where a stem may stand among the others of its voice: not on one of them, and only until the next one. */
function fit(voice: Strike[], start: number, duration: number, length: number) {
  if (start < 0 || duration < 1 || start + duration > length || voice.some((other) => other.start === start)) return;
  const next = Math.min(...voice.map((other) => other.start).filter((at) => at > start));
  return { start, duration: Math.min(duration, next - start) };
}

/** Ends whatever still sounds in the voice when a note starts at `start`. */
function cut(score: Score, voice: Strike[], start: number): Score {
  const held = voice.find((other) => other.start < start && start < other.end);
  if (!held) return score;
  return mapNotes(score, (note) => [held.notes.includes(note) ? { ...note, duration: start - note.start } : note]);
}

function addNote(score: Score, { id, hand, start, duration, pitch }: Extract<Edit, { type: "addNote" }>): Score {
  const { accompaniment } = score;
  const [upper, , left] = voicesOf(score);
  const voice = hand === "right" ? upper : left;
  const together = voice.find((other) => other.start === start)?.notes;
  const place = together
    ? !together.some((note) => note.pitch === pitch) && { start, duration: together[0].duration }
    : fit(voice, start, duration, score.length);
  if (!place || !isOnPiano({ pitch })) return score;
  const note = { id, ...place, pitch };
  if (hand === "right" && !together) {
    const shorter = cut(score, voice, start);
    return { ...shorter, melody: [...shorter.melody, note].sort(inOrder) };
  }
  // Notes made from the chords leave no place for others.
  if (accompaniment.type === "arranged") return score;
  const shorter = cut(score, voice, start);
  const hands = shorter.accompaniment as typeof accompaniment;
  return { ...shorter, accompaniment: { ...hands, [hand]: [...hands[hand], note].sort(inOrder) } };
}

function changeNote(score: Score, edit: Extract<Edit, { type: "changeNote" }>): Score {
  const before = findNote(score, edit.id);
  const voice = voicesOf(score).find((strikes) => strikes.some(({ notes }) => notes.some(({ id }) => id === edit.id)));
  if (!before || !voice) return score;
  const { notes: together } = voice.find(({ notes }) => notes.some(({ id }) => id === edit.id))!;
  const others = voice.filter(({ notes }) => notes !== together);
  const place = fit(others, edit.start ?? before.start, edit.duration ?? before.duration, score.length);
  const { pitch = before.pitch } = edit;
  // Quick notes lead into this one, so they keep their distance.
  const after = { pitch, ...(before.grace && { grace: before.grace.map((quick) => quick + pitch - before.pitch) }) };
  if (!place || !isOnPiano(after)) return score;
  const isMoved = place.start !== before.start || place.duration !== before.duration;
  if (!isMoved && pitch === before.pitch) return score;
  if (together.some((note) => note.id !== edit.id && note.pitch === pitch)) return score;
  return mapNotes(cut(score, others, place.start), (note) => {
    if (!together.includes(note)) return [note];
    return [{ ...note, ...(isMoved && place), ...(note.id === edit.id && after) }];
  });
}

function withChords(score: Score, chords: Change<Chord | null>[]): Score {
  const tidy = tidyChanges(chords);
  return JSON.stringify(tidy) === JSON.stringify(score.chords) ? score : { ...score, chords: tidy };
}

const barAt = (score: Score, start: number) =>
  barsOf(score).find((bar) => bar.start <= start && start < bar.start + bar.length);

/** Moves the nearest bar line to `start`, and all later ones by the same distance. The bar before it changes its length. */
function startBar(score: Score, start: number): Score {
  const bar = barAt(score, start);
  if (!bar || (bar.start === start && !bar.offset)) return score;
  const [first] = score.meters;
  const end = bar.start + bar.length;
  const by = bar.start >= first.start && start - bar.start < end - start ? start - bar.start : start - end;
  const later = score.meters
    .filter((change) => change.start > Math.max(bar.start, first.start))
    .map((change) => ({ ...change, start: change.start + by }));
  // What comes before the first bar is a pickup of any length.
  if (bar.start <= first.start) return withMeters(score, [{ ...first, start }, ...later]);
  const odd = by > 0 ? barAt(score, bar.start - 1)! : bar;
  return withMeters(score, [
    ...score.meters.filter((change) => change.start <= odd.start),
    { start: odd.start, value: meterOf(start - odd.start, odd.meter) },
    // The bar may have been an odd one already, so the meter is the one that comes after it.
    { start, value: valueAt(score.meters, end)! },
    ...later,
  ]);
}

/** From the bar at `start` until the next change of meter. */
function setMeter(score: Score, start: number, meter: Meter): Score {
  const bar = barAt(score, start);
  if (!bar) return score;
  const from = Math.max(bar.start, score.meters[0].start);
  return withMeters(score, [
    ...score.meters.filter((change) => change.start < from),
    { start: from, value: meter },
    ...score.meters.filter((change) => change.start > from),
  ]);
}

function withMeters(score: Score, changes: Change<Meter>[]): Score {
  const [first, ...others] = fillBars(changes);
  const meters = [{ ...first, start: first.start % barLength(first.value) }, ...others];
  if (JSON.stringify(meters) === JSON.stringify(score.meters)) return score;
  // The song ends with the bar of its last note.
  const end = Math.max(0, ...allNotes(score).map((note) => note.start + note.duration));
  const longest = Math.max(...meters.map(({ value }) => barLength(value)));
  const bars = barsOf({ meters, length: end + 2 * longest });
  const last = bars.find((bar) => bar.start + bar.length >= end)!;
  const length = last.start + last.length;
  return { ...score, length, meters: meters.filter((change, i) => i === 0 || change.start < length) };
}

/** Before a change of meter some beats may be left over. They become a bar of their own, or join the bar before. */
function fillBars(meters: Change<Meter>[]): Change<Meter>[] {
  const filled = meters.flatMap((change, i) => {
    const full = barLength(change.value);
    const span = (meters[i + 1]?.start ?? change.start) - change.start;
    const left = span % full;
    if (!left) return [change];
    const last = left < full / 2 && span > full ? left + full : left;
    return [change, { start: change.start + span - last, value: meterOf(last, change.value) }];
  });
  return tidyChanges(filled);
}

/** The meter of a bar with this length, counted like `similar` where that works out. */
function meterOf(length: number, similar: Meter): Meter {
  const unit = ([similar.unit, 4, 8, 16] as const).find((unit) => length % (16 / unit) === 0)!;
  return { beats: (length * unit) / 16, unit };
}

function transpose(score: Score, semitones: number): Score {
  const moved = mapNotes(score, ({ grace, ...note }) => [
    { ...note, pitch: note.pitch + semitones, ...(grace && { grace: grace.map((pitch) => pitch + semitones) }) },
  ]);
  if (!semitones || !allNotes(moved).every(isOnPiano)) return score;
  const keys = score.keys.map(({ start, value: { tonic, mode } }) => {
    return { start, value: simplestKey({ tonic: spell(mod(pitchClass(tonic) + semitones, 12), C_MAJOR), mode }) };
  });
  const chords = score.chords.map(({ start, value }) => {
    const key = valueAt(keys, start) ?? keys[0].value;
    const nameUp = (name: string) => spell(mod(pitchClass(name) + semitones, 12), key);
    return {
      start,
      value: value && { ...value, root: nameUp(value.root), ...(value.bass && { bass: nameUp(value.bass) }) },
    };
  });
  return { ...moved, keys, chords };
}

const C_MAJOR = { tonic: "C", mode: "major" } as const;
