import { expect, test } from "vitest";
import { shortcutOf } from "./shortcuts";

const press = (key: string, held: Partial<Record<"shiftKey" | "ctrlKey" | "metaKey" | "altKey", boolean>> = {}) =>
  shortcutOf({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...held });

test("the keys of Windows and of the Mac both undo", () => {
  expect([press("z", { ctrlKey: true }), press("z", { metaKey: true })]).toEqual(["undo", "undo"]);
  expect([press("Z", { metaKey: true, shiftKey: true }), press("y", { ctrlKey: true })]).toEqual(["redo", "redo"]);
});

test("the arrows move by a semitone, or by an octave with shift", () => {
  expect([press("ArrowUp"), press("ArrowUp", { shiftKey: true })]).toEqual(["higher", "octaveUp"]);
});

test("the browser keeps its own keys", () => {
  expect([press("ArrowLeft", { altKey: true }), press("ArrowUp", { metaKey: true }), press("z")]).toEqual(Array(3).fill(undefined));
});
