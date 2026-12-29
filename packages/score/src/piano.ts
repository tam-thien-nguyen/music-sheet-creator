import type { Bar } from "./bars";
import { cheapestPath, mod } from "./numbers";
import { groupByStart } from "./timeline";
import type { Note, Transcription } from "./types";

type HeardPiano = NonNullable<Transcription["piano"]>[number];

/** `on` and `off` are where the key went down and up, in sixteenths. `start` is where the note is written. */
type Press = {
  seconds: { start: number; length: number };
  on: number;
  off: number;
  start: number;
  pitch: number;
  hinted: boolean;
  grace: number[];
};
type Group = { start: number; keys: Press[] };

/** Below this a key was only touched. */
export const GHOST_VELOCITY = 25;

// A slide starts clearly before its main note, too close to be a sixteenth of its own, and is let go at once.
// The slides of the trial recording came 36 to 100 ms early and lasted 66 to 123 ms. Chords can be spread as widely,
// but there the keys stay down.
/** `early` and `short` in seconds, `close` in sixteenths, `far` in semitones. */
const SLIDE = { early: 0.03, close: 0.6, short: 0.15, far: 3 };

const WIDEST_HAND = 14;
const LOWEST_RIGHT = 67;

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
      return { seconds, on, off: stepAt(end), start: Math.max(0, Math.round(on)), pitch, hinted: false, grace: [] };
    });
  const groups = groupKeys(takeSlides(keys));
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
    if (key.seconds.length >= SLIDE.short) continue;
    const target = keys.slice(i + 1).find((next) => {
      const interval = Math.abs(next.pitch - key.pitch);
      const isEarly = next.seconds.start - key.seconds.start >= SLIDE.early && next.on - key.on < SLIDE.close;
      return isEarly && interval > 0 && interval <= SLIDE.far;
    });
    if (!target) continue;
    const main = leadsTo.get(target) ?? target;
    main.grace.unshift(key.pitch);
    leadsTo.set(key, main);
  }
  return keys.filter((key) => !leadsTo.has(key));
}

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
      .filter((key) => mod(key.pitch - hint.pitch, 12) === 0 && Math.abs(key.on - at) < 1)
      .sort((a, b) => distance(a) - distance(b) || b.pitch - a.pitch);
    if (best) best.hinted = true;
  }
}

/** For every group the lowest pitch of the right hand. It moves only when the notes give a good reason. */
function findSplits(groups: Group[]): number[] {
  const pitches = groups.flatMap((group) => group.keys.map((key) => key.pitch));
  const lowest = Math.min(...pitches);
  const splits = Array.from({ length: Math.max(...pitches) - lowest + 2 }, (_, i) => lowest + i);
  const rows = groups.map(({ start, keys }, i) => {
    const around = groups.slice(Math.max(0, i - 8), i + 9).filter((group) => Math.abs(group.start - start) <= 8);
    const nearby = around.flatMap((group) => group.keys);
    return splits.map((split) => {
      const left = keys.filter((key) => key.pitch < split);
      const right = keys.filter((key) => key.pitch >= split);
      const stretched = [left, right].filter((hand) => hand.length && hand.at(-1)!.pitch - hand[0].pitch > WIDEST_HAND);
      const gap = Math.min(6, ...nearby.map((key) => Math.abs(key.pitch - (split - 0.5))));
      return (
        3 * left.filter((key) => key.hinted).length +
        2 * stretched.length +
        0.6 * right.filter((key) => key.pitch < LOWEST_RIGHT).length -
        0.25 * gap
      );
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
    return keys.map(({ pitch, grace }) => ({ start, duration, pitch, ...(grace.length && { grace }) }));
  });
}
