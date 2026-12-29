import { useText } from "@/lib/language";

const LINK = "underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink";

export function Footer() {
  const text = useText().credits;
  return (
    <footer className="px-5 py-8 text-sm text-muted sm:px-10">
      {text.sound}:{" "}
      <a href="https://archive.org/details/SalamanderGrandPianoV3" className={LINK}>
        Salamander Grand Piano
      </a>{" "}
      {text.by} Alexander Holm, {text.license}{" "}
      <a href="https://creativecommons.org/licenses/by/3.0/" className={LINK}>
        CC BY 3.0
      </a>
      .
    </footer>
  );
}
