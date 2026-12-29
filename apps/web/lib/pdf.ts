import { toAbc, type Format, type Score } from "@music-sheet-creator/score";
import { jsPDF } from "jspdf";
import "svg2pdf.js";
import { drawSheet, SHEET_FONT } from "./drawing";
import { plainTitle } from "./text";

const FONT_FILE = "/assets/NotoSerif.ttf";

// A4 in points. The margin is 14 mm.
const PAGE = { width: 595.28, height: 841.89, margin: 40 };
const WIDTH = PAGE.width - 2 * PAGE.margin;
const BOTTOM = PAGE.height - PAGE.margin;
/** A tie into the next line reaches a little over the end of the staff. */
const OVERHANG = 10;

/** The space between two lines of music, in points. */
const GAPS: Record<Format, { least: number; most: number }> = {
  lead: { least: 4, most: 26 },
  piano: { least: 12, most: 38 },
};

export async function makePdf(score: Score, format: Format): Promise<Blob> {
  const response = await fetch(FONT_FILE);
  if (!response.ok) throw new Error(`${FONT_FILE}: ${response.status}`);
  const font = await response.arrayBuffer();
  const doc = createDocument(new Uint8Array(font));

  // The page measures the texts, so it needs the same font. With another one they end up beside their place.
  const face = await new FontFace(SHEET_FONT, font).load();
  const host = document.createElement("div");
  host.style.cssText = "position: absolute; left: -9999px";
  document.fonts.add(face);
  document.body.append(host);
  try {
    const top = writeHeading(doc, score);
    // abcjs would draw a long title over the edge of the page.
    const { abc } = toAbc({ ...score, title: "", composer: "" }, format);
    const layout = { width: 680, barsPerLine: 4, lineGap: 0 };
    drawSheet(host, abc, { ...layout, onePictureForEachLine: true });
    const scale = WIDTH / layout.width;
    const lines = [...host.querySelectorAll("svg")].map((svg) => {
      const { y, height } = svg.querySelector("g")!.getBBox();
      svg.setAttribute("viewBox", `${-OVERHANG} ${y} ${layout.width + 2 * OVERHANG} ${height}`);
      return { svg, height: height * scale };
    });
    const places = placeLines(lines.map((line) => line.height), top, GAPS[format]);
    for (const [i, { svg, height }] of lines.entries()) {
      const { page, y } = places[i];
      if (page > doc.getNumberOfPages()) doc.addPage();
      await doc.svg(svg, { x: PAGE.margin - OVERHANG * scale, y, width: WIDTH + 2 * OVERHANG * scale, height });
    }
  } finally {
    host.remove();
    document.fonts.delete(face);
  }
  return doc.output("blob");
}

export function createDocument(font: Uint8Array): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  let binary = "";
  for (let i = 0; i < font.length; i += 8192) binary += String.fromCharCode(...font.subarray(i, i + 8192));
  doc.addFileToVFS(`${SHEET_FONT}.ttf`, btoa(binary));
  doc.addFont(`${SHEET_FONT}.ttf`, SHEET_FONT, "normal");
  doc.setFont(SHEET_FONT);
  return doc;
}

/** False when the PDF would leave a sign out, such as a Japanese one or an emoji. */
export function canWrite(doc: jsPDF, text: string): boolean {
  const { metadata } = doc.getFont();
  return [...text].every((sign) => metadata.characterToGlyph(sign.codePointAt(0)) > 0);
}

/** Puts as many lines on a page as fit, then spreads them. No line is ever cut. */
export function placeLines(heights: number[], top: number, gaps: { least: number; most: number }) {
  const pages: number[][] = [[]];
  let y = top;
  for (const height of heights) {
    if (y + height > BOTTOM && pages.at(-1)!.length) {
      pages.push([]);
      y = PAGE.margin;
    }
    pages.at(-1)!.push(height);
    y += height + gaps.least;
  }
  // One line alone on the last page looks forgotten.
  const [before, last] = pages.slice(-2);
  if (last?.length === 1 && before.length > 2) last.unshift(before.pop()!);
  let gap = gaps.most;
  return pages.flatMap((page, i) => {
    let y = i === 0 ? top : PAGE.margin;
    const free = BOTTOM - y - page.reduce((sum, height) => sum + height, 0);
    const isLast = i === pages.length - 1;
    gap = Math.min(isLast ? gap : gaps.most, free / Math.max(1, page.length - 1));
    return page.map((height) => {
      const place = { page: i + 1, y };
      y += height + gap;
      return place;
    });
  });
}

/** Returns where the music starts. */
function writeHeading(doc: jsPDF, score: Score): number {
  const title = plainTitle(score.title);
  const composer = plainTitle(score.composer);
  doc.setProperties({ title, author: composer, creator: "Sheet piano" });
  let y = PAGE.margin;
  doc.setFontSize(22);
  for (const line of canWrite(doc, title) ? (doc.splitTextToSize(title, WIDTH) as string[]) : [title]) {
    writeLine(doc, line, y, "center");
    y += 27;
  }
  doc.setFontSize(11);
  writeLine(doc, composer, y + 2, "right");
  return y + 26;
}

function writeLine(doc: jsPDF, text: string, top: number, align: "center" | "right") {
  const size = doc.getFontSize();
  const x = align === "center" ? PAGE.width / 2 : PAGE.width - PAGE.margin;
  if (canWrite(doc, text)) {
    doc.text(text, x, top + size, { align });
    return;
  }
  // The browser finds a font for every sign, so the line becomes a picture.
  const picture = drawText(text, 6 * size);
  const scale = Math.min(1 / 6, WIDTH / picture.width);
  const width = picture.width * scale;
  doc.addImage(picture, "PNG", align === "center" ? x - width / 2 : x - width, top, width, picture.height * scale);
}

function drawText(text: string, size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `${size}px ${SHEET_FONT}, serif`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width);
  canvas.height = Math.ceil(1.4 * size);
  // A new size clears the canvas and its font.
  context.font = font;
  context.fillText(text, 0, size);
  return canvas;
}
