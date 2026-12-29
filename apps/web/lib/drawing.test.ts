import { expect, test } from "vitest";
import { breakLines } from "./drawing";

test.each([
  ["quiet bars stand in fours", Array(16).fill(1), [3, 7, 11]],
  ["a last bar joins the line before", Array(9).fill(1), [3]],
  ["full bars share a line with fewer others", [1, 1, 1, 1, 5, 5, 5, 5, 1, 1, 1, 1], [4, 6]],
  ["full bars leave the fours before them alone", [1, 1, 1, 1, 1, 1, 1, 1, 7, 1, 1, 7, 1, 1], [3, 7, 10]],
  ["a bar that is too full for any line stands alone", [1, 1, 1, 1, 20, 1, 1, 1, 1], [3, 4]],
  ["a single bar needs no line break", [3], []],
])("%s", (_, widths, lastBars) => {
  expect(breakLines(widths, 10, 4)).toEqual(lastBars);
});
