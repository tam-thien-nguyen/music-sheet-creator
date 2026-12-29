import { expect, test } from "vitest";
import { pickLanguage } from "./language";

test.each([
  ["a Vietnamese browser", null, ["vi-VN", "en-US"], "vi"],
  ["a browser from Austria", null, ["de-AT"], "de"],
  ["a browser without any of the languages", null, ["fr-FR", "ja"], "en"],
  ["a browser that also reads German", null, ["fr-FR", "de"], "de"],
  ["a browser that names nothing", null, [], "en"],
  ["a device where German was chosen", "de", ["vi-VN"], "de"],
  ["a device with an unknown choice", "xx", ["vi-VN"], "vi"],
  ["an object key that is no language", "constructor", [], "en"],
])("%s gets the right language", (_, chosen, preferred, language) => {
  expect(pickLanguage(chosen, preferred)).toBe(language);
});
