import { barLength, isCompound } from "./bars";
import type { Meter } from "./types";

const LENGTHS = [16, 12, 8, 6, 4, 3, 2, 1];
const REST_LENGTHS = [16, 8, 4, 2, 1];

/** 5/8 and 7/8, whose beats are not all equal. */
const isUneven = (meter: Meter) => !isCompound(meter) && barLength(meter) % 4 > 0;

/** Where the written beats of a bar start. In 5/8 and 7/8 the last beat is a dotted quarter. */
function beatStarts(meter: Meter): number[] {
  const length = barLength(meter);
  const beat = isCompound(meter) ? 48 / meter.unit : 4;
  const starts = Array.from({ length: Math.ceil(length / beat) }, (_, i) => i * beat);
  return isUneven(meter) && length % 4 === 2 && length > 2 ? starts.slice(0, -1) : starts;
}

/** Where the halves of a bar start: every half note in 2/4, 4/4 and 3/2, the middle of 12/8. Other bars have none. */
function halfStarts(meter: Meter): number[] {
  const length = barLength(meter);
  const half = isCompound(meter) ? 12 : 8;
  return length % half ? [0] : Array.from({ length: length / half }, (_, i) => i * half);
}

/** Where a new beam starts. The left hand walks in longer lines. */
export function beamStarts(meter: Meter, hand: "right" | "left"): number[] {
  const halves = halfStarts(meter);
  const isLong = barLength(meter) / halves.length > 12;
  return hand === "right" || isCompound(meter) || isUneven(meter) || isLong ? beatStarts(meter) : halves;
}

/** Cuts a note into lengths that can be written and that show the beats. `from` and `to` count from the bar's start. */
export function splitNote(meter: Meter, from: number, to: number): number[] {
  const beats = beatStarts(meter);
  const pieces: number[] = [];
  for (let at = from; at < to; at += pieces.at(-1)!) {
    const fits = LENGTHS.filter((length) => at + length <= to && isReadable(meter, at, length));
    pieces.push(
      fits.find((length) => at + length === to) ??
        fits.find((length) => beats.includes(at + length)) ??
        fits.find((length) => (at + length) % 2 === 0) ??
        1,
    );
  }
  return pieces;
}

function isReadable(meter: Meter, at: number, length: number): boolean {
  const beats = [...beatStarts(meter), barLength(meter)];
  const next = beats.findIndex((start) => start > at);
  const inBeat = at - beats[next - 1];
  const beat = beats[next] - beats[next - 1];
  if (at + length <= beats[next]) {
    // A beat of three eighths shows its eighths.
    return beat <= 4 || length <= 2 || length === beat || (inBeat % 2 === 0 && length <= 4);
  }
  if (isUneven(meter)) return false;
  const halves = halfStarts(meter);
  const nextHalf = halves.find((start) => start > at) ?? barLength(meter);
  const staysInHalf = at + length <= nextHalf;
  if (inBeat === 0) return (halves.includes(at) || staysInHalf) && (!isCompound(meter) || length % beat === 0);
  // Eighth, quarter, eighth and eighth, dotted quarter are well known shapes inside a half.
  const hasHalves = !isCompound(meter) && barLength(meter) % 8 === 0;
  return hasHalves && at % 8 === 2 && staysInHalf && (length === 4 || length === 6);
}

/** abcjs draws one rest of a full bar as a whole rest, but not in 5/8 and 7/8, which no single rest can fill. */
export function restBar(meter: Meter): number[] {
  const length = barLength(meter);
  return length > 16 || LENGTHS.includes(length) ? [length] : splitRest(meter, 0, length);
}

/** Cuts a silence into rests. Each one starts at a multiple of its own length. */
export function splitRest(meter: Meter, from: number, to: number): number[] {
  const beats = isCompound(meter) || isUneven(meter) ? beatStarts(meter) : [0];
  const pieces: number[] = [];
  for (let at = from; at < to; at += pieces.at(-1)!) {
    const next = beats.find((beat) => beat > at) ?? Infinity;
    const start = Math.max(...beats.filter((beat) => beat <= at));
    pieces.push(REST_LENGTHS.find((length) => (at - start) % length === 0 && at + length <= Math.min(to, next))!);
  }
  return pieces;
}
