import { saveLanguage, useLanguage, useText } from "@/lib/language";
import { LANGUAGE_NAMES, type Language } from "@/lib/messages";

/** Changes the language of this device only. */
export function LanguageSelect() {
  const language = useLanguage();
  const text = useText();
  if (!language) return null;
  return (
    // Phones zoom into fields with text smaller than 16px.
    <select
      aria-label={text.language}
      value={language}
      onChange={(event) => saveLanguage(event.target.value as Language)}
      className="h-11 cursor-pointer rounded-md border border-line bg-white px-3 text-base transition-colors hover:border-muted"
    >
      {Object.entries(LANGUAGE_NAMES).map(([code, name]) => (
        <option key={code} value={code} lang={code}>
          {name}
        </option>
      ))}
    </select>
  );
}
