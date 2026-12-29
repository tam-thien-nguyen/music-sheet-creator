import { useSyncExternalStore } from "react";
import { messages, type Language, type Messages } from "./messages";

const LANGUAGE_KEY = "sheet-piano.language";

const isLanguage = (code: string): code is Language => Object.hasOwn(messages, code);

/** The language chosen on this device, or else the first one the browser asks for that the page has. */
export function pickLanguage(chosen: string | null, preferred: readonly string[]): Language {
  const codes = [chosen ?? "", ...preferred].map((tag) => tag.toLowerCase().split("-")[0]);
  return codes.find(isLanguage) ?? "en";
}

function currentLanguage(): Language {
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem(LANGUAGE_KEY);
  } catch {
    // Browsers that block all site data throw. Their own language still counts.
  }
  return pickLanguage(chosen, navigator.languages);
}

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

export function saveLanguage(language: Language) {
  localStorage.setItem(LANGUAGE_KEY, language);
  // The browser tells only the other tabs.
  window.dispatchEvent(new StorageEvent("storage"));
}

/** Null while the page is prerendered and hydrated. */
export function useLanguage(): Language | null {
  return useSyncExternalStore(subscribe, currentLanguage, () => null);
}

export function useText(): Messages {
  return messages[useLanguage() ?? "en"];
}
