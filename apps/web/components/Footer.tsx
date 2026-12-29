const LINK = "underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink";

export function Footer() {
  return (
    <footer className="px-5 py-8 text-sm text-muted sm:px-10">
      Tiếng piano:{" "}
      <a href="https://archive.org/details/SalamanderGrandPianoV3" className={LINK}>
        Salamander Grand Piano
      </a>{" "}
      của Alexander Holm, giấy phép{" "}
      <a href="https://creativecommons.org/licenses/by/3.0/" className={LINK}>
        CC BY 3.0
      </a>
      .
    </footer>
  );
}
