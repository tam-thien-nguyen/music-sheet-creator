import type { Format } from "@music-sheet-creator/score";

export const FORMAT_NAMES: Record<Format, string> = { lead: "Giai điệu và hợp âm", piano: "Hai tay" };

/** Writes 97.6 as `1:37`. */
export function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Titles come from strangers. Joins split accents, and drops line breaks and signs that nobody sees. */
export function plainTitle(title: string): string {
  return title
    .normalize("NFC")
    .replace(/\p{Cf}/gu, "")
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim();
}

/** The name of the PDF, without the signs that Windows forbids. A NAS allows 255 bytes, and an emoji takes 4. */
export function pdfName(title: string, format: Format): string {
  const safe = plainTitle(title.replace(/[\\/:*?"<>|]/g, " ")).replace(/^[. ]+/, "");
  const short = [...safe].slice(0, 55).join("").trim();
  return `${short || "Sheet"} - ${FORMAT_NAMES[format].toLowerCase()}.pdf`;
}
