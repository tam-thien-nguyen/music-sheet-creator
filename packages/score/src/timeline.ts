import type { Change } from "./types";

/** Nothing before the first change. */
export function valueAt<T>(changes: Change<T>[], start: number): T | undefined {
  return changes.filter((change) => change.start <= start).at(-1)?.value;
}

/** Orders the changes, lets the last of several at the same place win and drops those that change nothing. */
export function tidyChanges<T>(changes: Change<T>[]): Change<T>[] {
  return groupByStart(changes)
    .map((together) => together.at(-1)!)
    .filter(({ value }, i, all) => i === 0 || JSON.stringify(value) !== JSON.stringify(all[i - 1].value));
}

/** In order of `start`. Items with the same `start` keep their order. */
export function groupByStart<T extends { start: number }>(items: T[]): T[][] {
  const groups = new Map<number, T[]>();
  for (const item of items) {
    const group = groups.get(item.start);
    if (group) group.push(item);
    else groups.set(item.start, [item]);
  }
  return [...groups.values()].sort((a, b) => a[0].start - b[0].start);
}
