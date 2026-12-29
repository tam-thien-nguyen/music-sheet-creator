import { renderAbc, type AbcVisualParams, type TuneObject } from "abcjs";

export type Layout = {
  /** Length of a line of music. The staff keeps its size, so a smaller number shows bigger notes. */
  width: number;
  barsPerLine: number;
  /** Space between two lines of music, from staff to staff. */
  lineGap: number;
  onePictureForEachLine?: boolean;
};

/**
 * A stem with its notes, or a rest, which has no heads. `start` and `end` count sixteenths, like the score. A note that
 * is tied over a bar line is drawn as two. `char` is its position in the ABC, and the lowest head comes first.
 */
export type DrawnNote = {
  element: SVGElement;
  heads: SVGElement[];
  char: number;
  hand: "right" | "left";
  start: number;
  end: number;
};

/** Has to be loaded before the first drawing, because abcjs measures every text and remembers its size. */
export const SHEET_FONT = "NotoSerif";

/** Draws the sheet into `host`. The screen and the PDF both come from here. */
export function drawSheet(host: HTMLElement, abc: string, layout: Layout): DrawnNote[] {
  const { width, barsPerLine, lineGap, onePictureForEachLine } = layout;
  // These have no other way in. Behind the music they leave the positions of the notes in the text as they are.
  const directives = `%%barnumbers 0\n%%staffsep ${lineGap}\n`;
  const draw = (breaks: AbcVisualParams) =>
    renderAbc(host, abc + directives, {
      ...breaks,
      add_classes: true,
      selectTypes: false,
      ...(onePictureForEachLine ? { oneSvgPerLine: true } : { responsive: "resize" }),
      staffwidth: width,
      paddingleft: 0,
      paddingright: 0,
      paddingtop: 0,
      paddingbottom: 0,
      format: {
        gchordfont: `${SHEET_FONT} 12`,
        tempofont: `${SHEET_FONT} 11`,
        measurefont: `${SHEET_FONT} 8`,
        annotationfont: `${SHEET_FONT} 10`,
      },
      afterParsing: (tune) => {
        keepFirstBarNumbers(tune);
        return tune;
      },
    })[0];

  // One full bar makes abcjs break the whole song anywhere, so it only measures here.
  let tune = draw({ wrap: { preferredMeasuresPerLine: barsPerLine, minSpacing: 1.15, maxSpacing: 2.6 } });
  const [{ widths, lineBreakPoint, attempts }] = (tune as unknown as { explanation: Explanation[] }).explanation;
  const lastBars = breakLines(widths.measureWidths, lineBreakPoint, barsPerLine);
  if (String(lastBars) !== String(attempts.at(-1)!.lineBreaks)) {
    // The types forget that there is one list for each part of the song.
    tune = draw({ lineBreaks: [lastBars] as unknown as number[] });
  }
  alignLineEnds(host, tune, width);
  if (!onePictureForEachLine) fitWidth(host, width);
  for (const text of host.querySelectorAll("tspan")) text.textContent = plainSigns(text.textContent);
  return notesOf(tune);
}

/** What abcjs says about its line breaks. It is missing in the types. */
type Explanation = {
  widths: { measureWidths: number[] };
  lineBreakPoint: number;
  attempts: { lineBreaks: number[] }[];
};

/**
 * The index of the last bar of every line but the last. Finds the lines that are nearest to `barsPerLine` bars and well
 * filled. Only a bar that is wider than `most` may make a line too full.
 */
export function breakLines(widths: number[], most: number, barsPerLine: number): number[] {
  // The best way for the first bar, for the first two bars, and so on.
  const best: { cost: number; lastBars: number[] }[] = [{ cost: 0, lastBars: [] }];
  for (let last = 0; last < widths.length; last++) {
    let way = { cost: Infinity, lastBars: [] as number[] };
    let line = 0;
    for (let first = last; first >= 0; first--) {
      line += widths[first];
      if (line > most && first < last) break;
      const before = best[first];
      const extra = last - first + 1 - barsPerLine;
      // Every line costs paper. A bar too many is harder to read than one too few. Phrases often start on this grid.
      const price = 1 + (extra > 0 ? 2 : 1) * extra ** 2 + (1 - line / most) ** 2 + (first % barsPerLine ? 0.5 : 0);
      const cost = before.cost + price;
      if (cost < way.cost) way = { cost, lastBars: first ? [...before.lastBars, first - 1] : [] };
    }
    best.push(way);
  }
  return best[widths.length].lastBars;
}

/** abcjs turns the `b` and `#` of a chord into signs that the font does not have. A PDF leaves them out. */
export function plainSigns(text: string): string {
  return text.replaceAll("♭", "b").replaceAll("♯", "#");
}

/** abcjs numbers every bar, and counts a pickup bar as the first. */
function keepFirstBarNumbers(tune: TuneObject) {
  const pickup = tune.getPickupLength() > 0 ? 1 : 0;
  for (const { staff } of tune.lines) {
    for (const part of staff ?? []) {
      if ("barNumber" in part) part.barNumber = Number(part.barNumber) - pickup;
      for (const item of part.voices?.flat() ?? []) if (item.el_type === "bar") delete item.barNumber;
    }
  }
}

/** abcjs misses the right edge by up to a few percent, and then the ends of the lines do not match. */
function alignLineEnds(host: HTMLElement, tune: TuneObject, width: number) {
  host.querySelectorAll(".abcjs-staff-wrapper").forEach((line, i) => {
    const drawn = tune.lines[i].staffGroup?.w ?? width;
    // Only a short last line is meant to end early.
    if (drawn > 0.8 * width) line.setAttribute("transform", `scale(${width / drawn} 1)`);
  });
}

/** abcjs makes the picture as wide as its widest line was. */
function fitWidth(host: HTMLElement, width: number) {
  const { baseVal } = host.querySelector("svg")!.viewBox;
  baseVal.width = width;
  host.style.paddingBottom = `${(100 * baseVal.height) / width}%`;
}

/** What abcjs drew for a note. It is missing in the types. */
type Drawing = { elemset?: SVGElement[]; heads: { pitch: number; graphelem: SVGElement }[] };

function notesOf(tune: TuneObject): DrawnNote[] {
  const ends = new Map<string, number>();
  return tune.lines.flatMap(({ staff = [] }) =>
    staff.flatMap(({ voices = [] }, i) =>
      voices.flatMap((voice, j) =>
        voice.flatMap((item) => {
          if (item.el_type !== "note") return [];
          const start = ends.get(`${i} ${j}`) ?? 0;
          const end = start + 16 * item.duration;
          ends.set(`${i} ${j}`, end);
          const { elemset, heads } = (item as unknown as { abselem: Drawing }).abselem;
          // A rest that belongs to an inner voice is not drawn.
          if (!elemset?.[0]) return [];
          return {
            element: elemset[0],
            heads: [...heads].sort((a, b) => a.pitch - b.pitch).map((head) => head.graphelem),
            char: item.startChar,
            hand: i === 0 ? "right" : "left",
            start,
            end,
          } satisfies DrawnNote;
        }),
      ),
    ),
  );
}
