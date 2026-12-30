import type { Bar } from "./bars";
import { cheapestPath, mod, sum } from "./numbers";
import { groupByStart } from "./timeline";
import type { Grace, Note, Transcription } from "./types";

type HeardPiano = NonNullable<Transcription["piano"]>[number];

/** `on` and `off` are where the key went down and up, in sixteenths. `start` is where the note is written. */
type Press = {
  seconds: { start: number; length: number };
  on: number;
  off: number;
  start: number;
  pitch: number;
  hinted: boolean;
  grace: Grace[];
  /** Seconds after the key of its chord that is on the beat. */
  roll: number;
};
type Group = { start: number; keys: Press[] };

/** Below this a key was only touched. */
export const GHOST_VELOCITY = 25;

// A slide starts clearly before its main note, too close to be a sixteenth of its own, and is let go at once.
// The slides of the trial recording came 36 to 100 ms early and lasted 66 to 123 ms. Chords can be spread as widely,
// but there the keys stay down.
/** `early` and `short` in seconds, `close` in sixteenths, `far` in semitones. */
const SLIDE = { early: 0.025, close: 0.75, short: 0.15, far: 3 };

/**
 * The keys of a rolled chord go down one by one, from the lowest to the highest. `gap` in seconds, `close` in
 * sixteenths, `apart` in semitones on average. Keys that are closer together are a run.
 */
const ROLL = { gap: { from: 0.015, to: 0.09 }, close: 0.6, apart: 3 };

const WIDEST_HAND = 14;
/** Where the hands meet when nothing else tells them apart. */
const MIDDLE = 66;

/** Tells the hands apart and finds the tune in the right one. `hints` know the tune, but not its octave. */
export function splitHands(
  piano: HeardPiano[],
  hints: Transcription["notes"],
  bars: Bar[],
  stepAt: (time: number) => number,
): { melody: Note[]; left: Note[]; right: Note[] } {
  const keys = [...piano]
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch)
    .map(({ start, end, pitch }): Press => {
      const on = stepAt(start);
      const seconds = { start, length: end - start };
      return { seconds, on, off: stepAt(end), start: Math.max(0, Math.round(on)), pitch, hinted: false, grace: [], roll: 0 };
    });
  const groups = groupKeys(joinRolls(takeSlides(keys)));
  markTune(groups, hints, stepAt);

  // The pedal lets the last notes ring on. That is not worth another bar.
  const lastStart = groups.at(-1)?.start ?? 0;
  const lastBar = bars.find((bar) => bar.start + bar.length > lastStart)!;
  const write = (written: Group[], line: Group[], prefix: string) =>
    writeGroups(written, line, lastBar.start + lastBar.length).map((note, i) => ({ id: `${prefix}${i}`, ...note }));

  const splits = findSplits(groups);
  const hand = (isRight: boolean) =>
    groups
      .map(({ start, keys }, i) => ({ start, keys: keys.filter(({ pitch }) => pitch >= splits[i] === isRight) }))
      .filter((group) => group.keys.length > 0);
  const rightHand = hand(true);

  const tune: Group[] = [];
  const under: Group[] = [];
  for (const group of rightHand) {
    const top = group.keys.at(-1)!;
    const held = tune.at(-1)?.keys[0];
    // The tune still sounds above it for half of its length, so this is a voice below the tune.
    const isInner = held && !top.hinted && held.pitch > top.pitch && held.off > (top.on + top.off) / 2;
    if (!isInner) tune.push({ start: group.start, keys: [top] });
    const others = isInner ? group.keys : group.keys.slice(0, -1);
    if (others.length) under.push({ start: group.start, keys: others });
  }
  const melody = write(tune, tune, "m");
  const durations = new Map(melody.map((note) => [note.start, note.duration]));
  const right = write(under, rightHand, "r").map((note) => ({
    ...note,
    duration: durations.get(note.start) ?? note.duration,
  }));
  const leftHand = hand(false);
  return { melody, left: write(leftHand, leftHand, "l"), right };
}

/** Turns quick slides into grace notes of the note they lead to. */
function takeSlides(keys: Press[]): Press[] {
  const leadsTo = new Map<Press, Press>();
  for (const [i, key] of [...keys.entries()].reverse()) {
    // A finger that slides to the very next key may forget the first one.
    const far = key.seconds.length < SLIDE.short ? SLIDE.far : 1;
    const target = keys.slice(i + 1).find((next) => {
      const interval = Math.abs(next.pitch - key.pitch);
      const isEarly = next.seconds.start - key.seconds.start >= SLIDE.early && next.on - key.on < SLIDE.close;
      return isEarly && interval > 0 && interval <= far;
    });
    if (!target) continue;
    const main = leadsTo.get(target) ?? target;
    main.grace.unshift({ pitch: key.pitch, early: main.seconds.start - key.seconds.start });
    leadsTo.set(key, main);
  }
  return keys.filter((key) => !leadsTo.has(key));
}

/** Writes the keys of a rolled chord at one place: where the one that is nearest to a beat went down. */
function joinRolls(keys: Press[]): Press[] {
  const joined = new Map<Press, Press>();
  keys.forEach((first, i) => {
    if (joined.has(first)) return;
    const roll = [first];
    for (const key of keys.slice(i + 1)) {
      const last = roll.at(-1)!;
      const gap = key.seconds.start - last.seconds.start;
      if (gap > ROLL.gap.to || key.on - last.on > ROLL.close) break;
      if (gap >= ROLL.gap.from && key.pitch > last.pitch && !joined.has(key)) roll.push(key);
    }
    const last = roll.at(-1)!;
    const isChord = roll.every((key) => key.off > last.on) && last.pitch - first.pitch >= ROLL.apart * (roll.length - 1);
    if (roll.length < 3 || !isChord) return;
    const [main] = [...roll].sort((a, b) => offBeat(a) - offBeat(b));
    // The other hand may play along, or strike its chord together with one of these keys.
    for (const key of keys) {
      const near = roll.find((other) => Math.abs(other.seconds.start - key.seconds.start) < ROLL.gap.from) ?? key;
      const isDuring = first.seconds.start <= near.seconds.start && near.seconds.start <= last.seconds.start;
      if (!isDuring || key.off <= last.on) continue;
      joined.set(key, { ...key, start: main.start, roll: near.seconds.start - main.seconds.start });
    }
  });
  return keys.map((key) => joined.get(key) ?? key);
}

/** An eighth is a better place for a chord than the sixteenth next to it. */
const offBeat = ({ on, start }: Press) => Math.abs(on - start) + (start % 2 ? 0.3 : 0);

/** A key struck twice within a sixteenth is one note. */
function groupKeys(keys: Press[]): Group[] {
  return groupByStart(keys).map((together) => {
    const longest = new Map<number, Press>();
    for (const key of together) if (key.off > (longest.get(key.pitch)?.off ?? -Infinity)) longest.set(key.pitch, key);
    return { start: together[0].start, keys: [...longest.values()].sort((a, b) => a.pitch - b.pitch) };
  });
}

function markTune(groups: Group[], hints: Transcription["notes"], stepAt: (time: number) => number) {
  const keys = groups.flatMap((group) => group.keys);
  for (const hint of hints) {
    const at = stepAt(hint.start);
    const distance = (key: Press) => Math.round(Math.abs(key.on - at));
    // The bass may play the same note at the same time, so the highest one is the tune.
    const [best] = keys
      .filter((key) => mod(key.pitch - hint.pitch, 12) === 0 && key.pitch >= hint.pitch - 12)
      .filter((key) => Math.abs(key.on - at) < 1)
      .sort((a, b) => distance(a) - distance(b) || b.pitch - a.pitch);
    if (best) best.hinted = true;
  }
}

const isHeldAt = (start: number) => (key: Press) => key.on < start && key.off > start;

/** For every group the lowest pitch of the right hand. It moves only when the notes give a good reason. */
function findSplits(groups: Group[]): number[] {
  const pitches = groups.flatMap((group) => group.keys.map((key) => key.pitch));
  const lowest = Math.min(...pitches);
  const splits = Array.from({ length: Math.max(...pitches) - lowest + 2 }, (_, i) => lowest + i);
  const rows = groups.map(({ start, keys }, i) => {
    // Half a bar around, and what is still held down.
    const nearby = groups
      .slice(Math.max(0, i - 8), i + 9)
      .flatMap((group) => (Math.abs(group.start - start) <= 8 ? group.keys : group.keys.filter(isHeldAt(start))))
      .map((key) => key.pitch);
    return splits.map((split) => {
      const left = keys.filter((key) => key.pitch < split);
      const right = keys.filter((key) => key.pitch >= split);
      const reaches = [left, right].filter((hand) => hand.length).map((hand) => hand.at(-1)!.pitch - hand[0].pitch);
      const tooWide = sum(reaches.map((reach) => Math.max(0, reach - WIDEST_HAND)));
      const strayed = sum(keys.map(({ pitch }) => Math.max(0, pitch < split ? pitch - MIDDLE : MIDDLE - pitch)));
      const isBetween = Math.min(...nearby) < split && Math.max(...nearby) >= split;
      // The hands keep apart, but not so much that one of them plays everything.
      const room = isBetween ? Math.min(6, ...nearby.map((pitch) => Math.abs(pitch - split + 0.5))) : 2;
      return 3 * left.filter((key) => key.hinted).length + 3 * tooWide + 0.2 * strayed - 0.25 * room;
    });
  });
  return cheapestPath(rows, (from, to) => 0.06 * Math.abs(from - to)).map((state) => splits[state]);
}

/** A note lasts until `line` goes on, unless it was let go long before that. */
function writeGroups(groups: Group[], line: Group[], end: number): Omit<Note, "id">[] {
  return groups.flatMap(({ start, keys }) => {
    const gap = (line.find((next) => next.start > start)?.start ?? Infinity) - start;
    const held = Math.max(...keys.map((key) => key.off - key.on));
    // Up to an eighth, but a key that comes up a moment late does not add one.
    const heard = Math.max(2, 2 * Math.ceil(held / 2 - 0.25));
    const duration = Math.min(gap <= 4 || held >= 0.45 * gap ? gap : Math.min(gap, heard), end - start);
    return keys.map(({ pitch, grace, roll }) => {
      return { start, duration, pitch, ...(grace.length && { grace }), ...(roll && { roll }) };
    });
  });
}
