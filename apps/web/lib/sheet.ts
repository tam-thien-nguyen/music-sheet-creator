import { timeAt, toAbc, type Format, type Score } from "@music-sheet-creator/score";
import { useEffect, useRef, useState } from "react";
import { drawSheet, type Layout } from "./drawing";

const WIDE: Layout = { width: 820, barsPerLine: 4, lineGap: 70 };
const MEDIUM: Layout = { width: 680, barsPerLine: 4, lineGap: 70 };
const PHONE: Layout = { width: 360, barsPerLine: 2, lineGap: 60 };

const SCROLL_KEYS = ["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"];
/** After somebody has scrolled, the page stays where it is for this long. */
const HANDS_OFF_MS = 4000;

/** `from` and `to` are seconds of the recording. */
type ShownNote = { element: SVGElement; from: number; to: number };

/** Draws the sheet into the returned container, marks the notes that sound at `position` and keeps them in view. */
export function useSheet(score: Score, format: Format, position: number, isPlaying: boolean) {
  const container = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout>();
  const [notes, setNotes] = useState<ShownNote[]>([]);
  const line = useRef<Element>(null);
  const scrolledAt = useRef(-HANDS_OFF_MS);

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      setLayout(contentRect.width >= 820 ? WIDE : contentRect.width >= 540 ? MEDIUM : PHONE);
    });
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!layout) return;
    let isCurrent = true;
    const host = container.current!;
    const draw = () => {
      if (!isCurrent) return;
      // The title stands above the drawing, as text of the page.
      const { abc } = toAbc({ ...score, title: "", composer: "" }, format);
      const drawn = drawSheet(host, abc, layout);
      setNotes(
        drawn.map(({ element, start, end }) => ({ element, from: timeAt(score, start), to: timeAt(score, end) })),
      );
    };
    // abcjs measures the chord names, so their font has to be there. Without a network any font will do.
    document.fonts.load(`12px ${getComputedStyle(host).fontFamily}`).then(draw, draw);
    return () => {
      isCurrent = false;
    };
  }, [score, format, layout]);

  useEffect(() => {
    const remember = (event: Event) => {
      if (event instanceof KeyboardEvent && !SCROLL_KEYS.includes(event.key)) return;
      scrolledAt.current = performance.now();
    };
    const events = ["wheel", "touchmove", "keydown"];
    for (const event of events) window.addEventListener(event, remember, { passive: true });
    return () => events.forEach((event) => window.removeEventListener(event, remember));
  }, []);

  useEffect(() => {
    const sounding = notes.filter(({ from, to }) => from <= position && position < to);
    for (const { element } of sounding) element.classList.add("sounding");
    if (!isPlaying) line.current = null;
    else if (sounding.length) {
      const current = sounding[0].element.closest(".abcjs-staff-wrapper");
      if (current && current !== line.current && performance.now() - scrolledAt.current > HANDS_OFF_MS) show(current);
      line.current = current;
    }
    return () => sounding.forEach(({ element }) => element.classList.remove("sounding"));
  }, [notes, position, isPlaying]);

  const secondOf = (target: Element) => notes.find(({ element }) => element.contains(target))?.from;
  return { container, secondOf };
}

/** Moves the page when the line is hidden or right above the player, so that the next line can be read too. */
function show(line: Element) {
  const { top, bottom, height } = line.getBoundingClientRect();
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const end = innerHeight - parseFloat(scrollPaddingBottom);
  if (top >= 0 && bottom + (calm ? 0 : height / 2) <= end) return;
  window.scrollBy({ top: top - parseFloat(scrollPaddingTop), behavior: calm ? "instant" : "smooth" });
}
