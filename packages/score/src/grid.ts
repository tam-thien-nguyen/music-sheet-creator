import { barLength, barsOf } from "./bars";
import { interpolate, median } from "./numbers";
import { tidyChanges, valueAt } from "./timeline";
import type { Change, Meter, Score, Transcription } from "./types";

type Beat = Transcription["beats"][number];
type Span = { start: number; end: number };

/** The seconds at which the beats of one bar were played, `step` sixteenths apart. */
type HeardBar = { meter: Meter; step: number; times: number[] };

/** Bars over the whole recording. They may go on after the last note, so `length` is not yet that of the score. */
export type Grid = Pick<Score, "timing" | "meters" | "length">;

export function layGrid(heard: Beat[], notes: Span[]): Grid {
  const beats = heard.filter((beat, i) => i === 0 || beat.time > heard[i - 1].time);
  if (beats.length < 2) throw new Error("no-beat");

  const bars = readBars(beats);
  const missing = startEarlier(bars, beats[0].position - 1, Math.min(...notes.map((note) => note.start)));
  completeBar(bars, missing);
  const pickup = missing > 0 ? bars.splice(0, 1) : [];
  const real = bars.map((bar) => ({ ...bar, meter: realMeter(bar) }));
  const mainMeter = mostCommon(real.map((bar) => bar.meter)) ?? pickup[0].meter;
  const all = [...pickup, ...dropLingering(real, mainMeter, notes)];
  goOn(all, mainMeter, Math.max(...notes.map((note) => note.end)));

  const timing: Score["timing"] = [];
  const meters: Change<Meter>[] = [];
  let length = 0;
  for (const bar of all) {
    if (bar !== pickup[0]) meters.push({ start: length, value: bar.meter });
    for (const time of bar.times) {
      timing.push({ start: length, time });
      length += bar.step;
    }
  }
  return { timing, meters: tidyChanges(meters), length };
}

/** Takes away the bars before `first`, where the music begins. */
export function dropSilence(grid: Grid, first: number): Grid {
  const cut = barsOf(grid).filter((bar) => bar.start <= first).at(-1)?.start ?? 0;
  if (cut === 0) return grid;
  const moved = <T extends { start: number }>(list: T[]) =>
    list.filter(({ start }) => start >= cut).map((entry) => ({ ...entry, start: entry.start - cut }));
  return {
    timing: moved(grid.timing),
    meters: tidyChanges([{ start: 0, value: valueAt(grid.meters, cut)! }, ...moved(grid.meters)]),
    length: grid.length - cut,
  };
}

const newBar = (meter: Meter): HeardBar => ({ meter, step: 16 / meter.unit, times: [] });

/** Puts the beats into bars and fills in those that the model skipped. */
function readBars(beats: Beat[]): HeardBar[] {
  const pairs = beats.slice(1).map((next, i) => ({ beat: beats[i], next, gap: next.time - beats[i].time }));
  // Seconds per whole note, where both beats are in one bar and so their distance is known.
  const paces = pairs.map(({ beat, next, gap }) =>
    next.position > beat.position ? (gap * beat.meter.unit) / (next.position - beat.position) : undefined,
  );
  const bars = [newBar(beats[0].meter)];
  bars[0].times.push(beats[0].time);
  pairs.forEach(({ beat, next, gap }, i) => {
    const inBar = next.position > beat.position;
    const most = Math.max(1, beat.meter.beats - beat.position + 1);
    const nearby = paces.slice(Math.max(0, i - 4), i + 5).filter((pace) => pace !== undefined);
    const heard = nearby.length ? Math.round((gap * beat.meter.unit) / median(nearby)) - (next.position - 1) : most;
    const toDownbeat = inBar ? 0 : Math.min(most, Math.max(1, heard));
    const count = inBar ? next.position - beat.position : toDownbeat + next.position - 1;
    for (let k = 1; k <= count; k++) {
      if (k === toDownbeat) bars.push(newBar(next.meter));
      bars.at(-1)!.times.push(beat.time + (gap * k) / count);
    }
  });
  return bars;
}

/** Adds beats in front for notes that come before the first one. Returns how many beats the first bar still misses. */
function startEarlier(bars: HeardBar[], missing: number, firstNote: number): number {
  const [first, second] = bars.flatMap((bar) => bar.times);
  const { meter, step } = bars[0];
  const gap = second - first;
  for (let time = first; firstNote < time - gap / step / 2; ) {
    if (missing === 0) bars.unshift(newBar(meter));
    missing = (missing || meter.beats) - 1;
    time -= gap;
    bars[0].times.unshift(time);
  }
  return missing;
}

/** Seconds per sixteenth at the end of what was heard. */
function lastPace(bars: HeardBar[]): number {
  const [before, last] = bars.flatMap(({ step, times }) => times.map((time) => ({ time, step }))).slice(-2);
  return (last.time - before.time) / before.step;
}

function completeBar(bars: HeardBar[], missingInFirst: number) {
  const { meter, step, times } = bars.at(-1)!;
  const pace = lastPace(bars);
  const full = meter.beats - (bars.length === 1 ? missingInFirst : 0);
  while (times.length < full) times.push(times.at(-1)! + pace * step);
}

/** Adds bars until the last note has a place. */
function goOn(bars: HeardBar[], meter: Meter, lastNote: number) {
  const pace = lastPace(bars);
  let time = bars.at(-1)!.times.at(-1)! + pace * bars.at(-1)!.step;
  // One bar more than needed, because rounding may push a note over the end.
  const end = lastNote + pace * barLength(meter);
  do {
    const bar = newBar(meter);
    for (let i = 0; i < meter.beats; i++, time += pace * bar.step) bar.times.push(time);
    bars.push(bar);
  } while (time < end);
}

/** The model may name a meter and then play fewer beats. Eight eighths are 4/4. */
function realMeter({ meter, times }: HeardBar): Meter {
  if (times.length === meter.beats) return { beats: meter.beats, unit: meter.unit };
  if (meter.unit === 8 && times.length % 2 === 0 && times.length % 3) return { beats: times.length / 2, unit: 4 };
  return { beats: times.length, unit: meter.unit };
}

function mostCommon(meters: Meter[]): Meter | undefined {
  const counts = new Map<string, number>();
  for (const meter of meters) counts.set(JSON.stringify(meter), (counts.get(JSON.stringify(meter)) ?? 0) + 1);
  return meters.find((meter) => counts.get(JSON.stringify(meter)) === Math.max(...counts.values()));
}

/**
 * A single 9/8 bar in a 4/4 song is a 4/4 bar in which the player lingers. Two of its eighths become one, inside the
 * longest gap between onsets, so that all the notes keep their distance.
 */
function dropLingering(bars: HeardBar[], mainMeter: Meter, notes: Span[]): HeardBar[] {
  if (mainMeter.unit > 4) return bars;
  const isSame = (a: Meter, b?: Meter) => a.beats === b?.beats && a.unit === b.unit;
  return bars.map((bar, i) => {
    const { meter, step, times } = bar;
    const alone = !isSame(meter, bars[i - 1]?.meter) && !isSame(meter, bars[i + 1]?.meter);
    if (meter.unit !== 8 || meter.beats % 2 === 0 || !alone) return bar;
    const end = bars[i + 1]?.times[0] ?? 2 * times.at(-1)! - times.at(-2)!;
    const points = [...times, end];
    const eighths = points.map((_, k) => k);
    // Rounded to sixteenths, like the notes themselves will be.
    const onsets = notes
      .map((note) => Math.round(2 * interpolate(points, eighths, note.start)) / 2)
      .filter((onset) => onset > 0 && onset < times.length);
    const edges = [0, ...onsets, times.length].sort((a, b) => a - b);
    let [from, to] = [0, 0];
    edges.slice(1).forEach((edge, k) => {
      if (edge - edges[k] >= to - from) [from, to] = [edges[k], edge];
    });
    const extra = Math.floor(to) - 1;
    const merged = extra - 1 >= from ? extra : times.length - 1;
    return { meter: { beats: (meter.beats - 1) / 2, unit: 4 }, step, times: times.filter((_, k) => k !== merged) };
  });
}
