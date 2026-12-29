import { expect, test } from "vitest";
import { messages } from "./messages";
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
  ["Bài ca tạm biệt", "Bài ca tạm biệt - Hai tay.pdf"],
  ['AC/DC: "Live"?', "AC DC Live - Hai tay.pdf"],
  ["../../etc", "etc - Hai tay.pdf"],
  ["夜に駆ける", "夜に駆ける - Hai tay.pdf"],
  ["???", "Sheet - Hai tay.pdf"],
])("the song %s is saved as %s", (title, name) => {
  expect(pdfName(title, "Hai tay")).toBe(name);
});

test.each(Object.entries(messages))("a long title gives a short file name in %s, without half an emoji", (_, text) => {
  for (const format of Object.values(text.formats.tabs)) {
    const name = pdfName("🎹".repeat(200), format);
    expect(name).toBe(`${"🎹".repeat(55)} - ${format}.pdf`);
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
  }
});
