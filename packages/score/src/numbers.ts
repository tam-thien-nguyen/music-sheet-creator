export const mod = (value: number, by: number) => ((value % by) + by) % by;

export const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

/** Reads the line through (from[i], to[i]) at x. Outside the points it goes on like the nearest interval. */
export function interpolate(from: number[], to: number[], x: number): number {
  const after = from.findIndex((value) => value > x);
  const i = after === -1 ? from.length - 1 : Math.max(1, after);
  return to[i - 1] + ((x - from[i - 1]) * (to[i] - to[i - 1])) / (from[i] - from[i - 1]);
}

/** The cheapest choice of one state per row. `move` is the cost to go from one state to another. */
export function cheapestPath(rows: number[][], move: (from: number, to: number) => number): number[] {
  let total = rows[0] ?? [];
  const cameFrom = rows.slice(1).map((row) => {
    const best = row.map((_, to) => {
      let from = 0;
      for (let i = 1; i < total.length; i++) if (total[i] + move(i, to) < total[from] + move(from, to)) from = i;
      return from;
    });
    total = row.map((cost, to) => cost + total[best[to]] + move(best[to], to));
    return best;
  });
  if (!rows.length) return [];
  const path = [total.indexOf(Math.min(...total))];
  for (const best of cameFrom.reverse()) path.push(best[path.at(-1)!]);
  return path.reverse();
}
