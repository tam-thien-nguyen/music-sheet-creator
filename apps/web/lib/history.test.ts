import { expect, test } from "vitest";
import { begin, record, redo, undo } from "./history";

test("versions come back in order, and a new one ends what was undone", () => {
  const three = record(record(begin("a"), "b"), "c");
  const one = undo(undo(three)!)!;
  expect(one.present).toBe("a");
  expect(undo(one)).toBeUndefined();
  expect(redo(redo(one)!)).toEqual(three);
  expect(redo(three)).toBeUndefined();
  const other = record(one, "d");
  expect(redo(other)).toBeUndefined();
  expect(undo(other)!.present).toBe("a");
});
