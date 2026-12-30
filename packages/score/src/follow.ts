import { cheapestPath } from "./numbers";
import type { Score } from "./types";

type Timing = Score["timing"];
type Strike = { time: number; keys: number };

/** How far a beat may move, and in which steps. Both in sixteenths, like every number below. */
const FARTHEST = 1.2;
const STEP = 0.1;
/** Keys of one chord are struck this close together, in seconds. */
const CHORD_SECONDS = 0.045;
/** A strike that fits nowhere, such as a slide, must not pull the beats along. */
const WORST = 0.48;
/** Most notes start on eighths, so a row of them is not read as one that comes a sixteenth late. */
const ODD = 0.2;
const MOVED = 0.04;
const UNSTEADY = 0.4;

/**
 * Moves the beats to where the keys were really struck. The model hears the pulse, but with a player who takes his time
 * it is up to a fifth of a beat off, and then the notes would be written on the wrong sixteenths.
 */
export function followPlayer(timing: Timing, piano: { start: number }[]): Timing {
  const strikes = strikesOf(piano);
  const shifts = Array.from({ length: 2 * Math.round(FARTHEST / STEP) + 1 }, (_, i) => i * STEP - FARTHEST);
  const paceAt = (i: number) => {
    const [from, to] = i + 1 < timing.length ? [timing[i], timing[i + 1]] : [timing[i - 1], timing[i]];
    return (to.time - from.time) / (to.start - from.start);
  };
  const moved = (i: number, shift: number) => timing[i].time + shift * paceAt(i);

  let next = 0;
  // Between two beats, with room for both of them to move.
  const between = timing.slice(1).map((to, i) => {
    while (next < strikes.length && strikes[next].time < moved(i, -FARTHEST - 1)) next++;
    const end = moved(i + 1, FARTHEST);
    const after = strikes.findIndex((strike, k) => k >= next && strike.time >= end);
    return { length: to.start - timing[i].start, strikes: strikes.slice(next, after === -1 ? undefined : after) };
  });

  const rows = timing.map(() => shifts.map((shift) => MOVED * shift ** 2));
  const path = cheapestPath(rows, (a, b, row) => {
    const { length, strikes: near } = between[row - 1];
    const from = moved(row - 1, shifts[a]);
    const pace = (moved(row, shifts[b]) - from) / length;
    if (pace <= 0) return Infinity;
    let cost = UNSTEADY * (shifts[b] - shifts[a]) ** 2;
    for (const { time, keys } of near) {
      const at = (time - from) / pace;
      // One right before a beat belongs to that beat.
      if (at < -0.25 || at >= length - 0.25) continue;
      const nearest = Math.round(at);
      cost += Math.min(Math.abs(at - nearest), WORST) * (0.7 + 0.3 * Math.min(keys, 4)) + (nearest % 2 ? ODD : 0);
    }
    return cost;
  });
  return timing.map(({ start }, i) => ({ start, time: moved(i, shifts[path[i]]) }));
}

function strikesOf(piano: { start: number }[]): Strike[] {
  const strikes: Strike[] = [];
  for (const time of piano.map((note) => note.start).sort((a, b) => a - b)) {
    const last = strikes.at(-1);
    if (last && time - last.time < CHORD_SECONDS) {
      last.time += (time - last.time) / ++last.keys;
    } else strikes.push({ time, keys: 1 });
  }
  return strikes;
}
