import type { Meter, Score } from "./types";

/** `offset` is how much of the bar is missing before its first note. Only a pickup bar has one. */
export type Bar = { start: number; length: number; meter: Meter; offset: number };

export const barLength = (meter: Meter) => (meter.beats * 16) / meter.unit;

export const isCompound = (meter: Meter) => meter.unit >= 8 && meter.beats % 3 === 0;

/** A dotted quarter in 6/8, a quarter in 4/4, an eighth in 5/8. */
export const beatLength = (meter: Meter) => (isCompound(meter) ? 48 : 16) / meter.unit;

export function barsOf({ meters, length }: Pick<Score, "meters" | "length">): Bar[] {
  const bars: Bar[] = [];
  const pickup = Math.min(meters[0].start, length);
  const full = barLength(meters[0].value);
  for (let end = pickup; end > 0; end -= full) {
    const start = Math.max(0, end - full);
    bars.unshift({ start, length: end - start, meter: meters[0].value, offset: full - (end - start) });
  }
  meters.forEach(({ start, value: meter }, i) => {
    const end = Math.min(meters[i + 1]?.start ?? length, length);
    for (let at = start; at < end; at += barLength(meter)) {
      bars.push({ start: at, length: Math.min(barLength(meter), end - at), meter, offset: 0 });
    }
  });
  return bars;
}
