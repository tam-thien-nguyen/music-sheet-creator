import { expect, test } from "vitest";
import { formatTime, pdfName, plainTitle } from "./text";

test.each([
  [0, "0:00"],
  [9.99, "0:09"],
  [97.6, "1:37"],
  [3600, "60:00"],
])("second %f reads %s", (seconds, text) => {
  expect(formatTime(seconds)).toBe(text);
});

test("a title keeps its accents, also when they come apart from their letters", () => {
  expect(plainTitle("Bài ca tạm biệt".normalize("NFD"))).toBe("Bài ca tạm biệt");
});

test("a title loses line breaks and signs that nobody sees", () => {
  expect(plainTitle(" Nắng\r\n\tthuỷ\u200b tinh\u0000 ")).toBe("Nắng thuỷ tinh");
});

test.each([
  ["Bài ca tạm biệt", "Bài ca tạm biệt - hai tay.pdf"],
  ['AC/DC: "Live"?', "AC DC Live - hai tay.pdf"],
  ["../../etc", "etc - hai tay.pdf"],
  ["夜に駆ける", "夜に駆ける - hai tay.pdf"],
  ["???", "Sheet - hai tay.pdf"],
])("the song %s is saved as %s", (title, name) => {
  expect(pdfName(title, "piano")).toBe(name);
});

test("a long title gives a short file name without half an emoji", () => {
  const name = pdfName("🎹".repeat(200), "lead");
  expect(name).toBe(`${"🎹".repeat(55)} - giai điệu và hợp âm.pdf`);
  expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
});
