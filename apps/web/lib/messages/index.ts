import { de } from "./de";
import { en } from "./en";
import { vi } from "./vi";

/** Vietnamese is written first. The other languages must have the same texts. */
export type Messages = typeof vi;

export const messages = { vi, en, de } satisfies Record<string, Messages>;

export type Language = keyof typeof messages;

/** Every language is named in itself, so people find theirs. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  vi: "Tiếng Việt",
  en: "English",
  de: "Deutsch",
};
