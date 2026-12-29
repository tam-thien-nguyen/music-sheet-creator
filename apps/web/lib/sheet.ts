import { timeAt, toAbc, type Format, type Score } from "@music-sheet-creator/score";
import { useEffect, useRef, useState } from "react";
import type { Place } from "./corrections";
import { drawSheet, type DrawnNote, type Layout } from "./drawing";

const WIDE: Layout = { width: 820, barsPerLine: 4, lineGap: 70 };
const MEDIUM: Layout = { width: 680, barsPerLine: 4, lineGap: 70 };
const PHONE: Layout = { width: 360, barsPerLine: 2, lineGap: 60 };

const SCROLL_KEYS = ["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"];
/** After somebody has scrolled, the page stays where it is for this long. */
const HANDS_OFF_MS = 4000;

/** `from` and `to` are seconds of the recording. The ids belong to the heads, and are missing for notes from chords. */
type ShownNote = DrawnNote & { from: number; to: number; ids: string[] };

type Shown = {
  /** The second whose notes are marked. */
  position: number | undefined;
  isPlaying: boolean;
  selected: Place | undefined;
};

/** Draws the sheet into the returned container, marks what sounds and what is selected, and keeps it in view. */
export function useSheet(score: Score, format: Format, { position, isPlaying, selected }: Shown) {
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
      const { abc, notesAt } = toAbc({ ...score, title: "", composer: "" }, format);
      const drawn = drawSheet(host, abc, layout).map((note) => {
        return { ...note, from: timeAt(score, note.start), to: timeAt(score, note.end), ids: notesAt(note.char) };
      });
      setNotes(drawn.sort((a, b) => a.start - b.start));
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
    if (position === undefined) return;
    const sounding = notes.filter(({ heads, from, to }) => heads.length && from <= position && position < to);
    for (const { element } of sounding) element.classList.add("sounding");
    if (!isPlaying) line.current = null;
    else if (sounding.length) {
      const current = sounding[0].element.closest(".abcjs-staff-wrapper");
      if (current && current !== line.current && performance.now() - scrolledAt.current > HANDS_OFF_MS) show(current);
      line.current = current;
    }
    return () => sounding.forEach(({ element }) => element.classList.remove("sounding"));
  }, [notes, position, isPlaying]);

  useEffect(() => {
    if (!selected) return;
    const marked = notes.flatMap(({ element, heads, ids, hand, start }) => {
      if (selected.id !== undefined) return heads.filter((_, i) => ids[i] === selected.id);
      return hand === selected.hand && start === selected.start && !ids.length ? [element] : [];
    });
    for (const element of marked) element.classList.add("selected");
    // Playing moves the page by itself.
    if (!isPlaying) marked[0]?.scrollIntoView({ block: "nearest" });
    return () => marked.forEach((element) => element.classList.remove("selected"));
  }, [notes, selected, isPlaying]);

  /** What was clicked: the nearest of several notes on a stem. */
  const placeOf = (target: Element, y: number): Place | undefined => {
    const note = notes.find(({ element }) => element.contains(target));
    if (!note) return undefined;
    const distances = note.heads.map((head) => {
      const { top, bottom } = head.getBoundingClientRect();
      return Math.abs(y - (top + bottom) / 2);
    });
    return placeIn(note, note.ids[distances.indexOf(Math.min(...distances))]);
  };

  /** The next note or rest of the same hand. Without a place to start from, the first one of the right hand. */
  const beside = (place: Place | undefined, by: 1 | -1): Place | undefined => {
    const hand = notes.filter((note) => note.hand === (place?.hand ?? "right"));
    if (!place) return hand[0] && placeIn(hand[0], hand[0].ids.at(-1));
    const isLater = (note: ShownNote) => (by > 0 ? note.start > place.start : note.start < place.start);
    const others = hand.filter((note) => isLater(note) && !(place.id !== undefined && note.ids.includes(place.id)));
    const next = others.at(by > 0 ? 0 : -1);
    return next && placeIn(next, next.ids.at(-1));
  };

  return { container, placeOf, beside };
}

const placeIn = ({ hand, start, end }: ShownNote, id: string | undefined): Place => {
  return { hand, start, end, ...(id !== undefined && { id }) };
};

/** Moves the page when the line is hidden or right above the player, so that the next line can be read too. */
function show(line: Element) {
  const { top, bottom, height } = line.getBoundingClientRect();
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const end = innerHeight - parseFloat(scrollPaddingBottom);
  if (top >= 0 && bottom + (calm ? 0 : height / 2) <= end) return;
  window.scrollBy({ top: top - parseFloat(scrollPaddingTop), behavior: calm ? "instant" : "smooth" });
}
