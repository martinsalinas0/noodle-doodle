import { TEXT_LINE_HEIGHT } from "../core/elements";
import type { DoodleElement, TextElement } from "../core/types";

export const TEXT_FONT_FAMILY = '"Patrick Hand", "Comic Sans MS", cursive';

const MAX_CACHED_BASELINES = 500;

let measuringContext: CanvasRenderingContext2D | null = null;
const baselines = new Map<number, number>();
/** Keyed by everything that affects wrapping, so that moving text doesn't lay it out again. */
const wrappedLines = new Map<string, string[]>();
const MAX_WRAPPED_LINES = 2000;

export function textFont(fontSize: number): string {
  return `${fontSize}px ${TEXT_FONT_FAMILY}`;
}

/** Starts fetching the font early, so it is ready before the first text is typed. */
export function loadTextFont(): void {
  document.fonts.addEventListener("loadingdone", () => {
    baselines.clear();
    wrappedLines.clear();
  });
  // Without it, text falls back to another handwriting font and still works.
  document.fonts.load(textFont(16)).catch(() => {});
}

/** Waits for the parts of the font that the text on a board needs, and returns that text. */
export async function loadFontFor(elements: readonly DoodleElement[]): Promise<string> {
  const text = elements.map((element) => (element.type === "text" ? element.text : "")).join("");
  if (text) await document.fonts.load(textFont(16), text).catch(() => {});
  return text;
}

/** Sets the size of a text element to hold its text. */
export function fitText(element: TextElement): TextElement {
  const { fontSize, wrapWidth, minHeight = 0 } = element;
  const lines = getLines(element);
  return {
    ...element,
    width: wrapWidth ?? Math.max(...lines.map((line) => measureWidth(line, fontSize))),
    height: Math.max(minHeight, lines.length * fontSize * TEXT_LINE_HEIGHT),
  };
}

export type TextLine = { text: string; x: number; y: number };

/**
 * Where each line of text goes relative to the element, measured to the left end of its
 * baseline. Exactly where the browser would place it in a textarea.
 */
export function layoutLines(element: TextElement): TextLine[] {
  const { fontSize, width, containerId } = element;
  const baseline = getBaseline(fontSize);
  return getLines(element).map((line, index) => {
    // Like the browser, ignores the spaces that a line was wrapped at.
    const text = containerId === undefined ? line : line.trimEnd();
    return {
      text,
      x: containerId === undefined ? 0 : (width - measureWidth(text, fontSize)) / 2,
      y: baseline + index * fontSize * TEXT_LINE_HEIGHT,
    };
  });
}

function measureWidth(line: string, fontSize: number): number {
  measuringContext ??= document.createElement("canvas").getContext("2d");
  if (!measuringContext) return 0;
  measuringContext.font = textFont(fontSize);
  return measuringContext.measureText(line).width;
}

function getLines(element: TextElement): string[] {
  const { text, fontSize, wrapWidth } = element;
  if (wrapWidth === undefined) return text.split("\n");
  const key = `${fontSize} ${wrapWidth} ${text}`;
  let lines = wrappedLines.get(key);
  if (!lines) {
    lines = wrapLines(text, fontSize, wrapWidth);
    if (wrappedLines.size >= MAX_WRAPPED_LINES) wrappedLines.clear();
    wrappedLines.set(key, lines);
  }
  return lines;
}

/**
 * Splits text where the browser itself would wrap it. Working the breaks out separately could
 * disagree with the text editor about hyphens, long words, or other languages.
 */
function wrapLines(text: string, fontSize: number, width: number): string[] {
  const box = createHiddenText(fontSize);
  // The same rules as the text editor.
  box.style.whiteSpace = "pre-wrap";
  box.style.overflowWrap = "break-word";
  box.style.width = `${width}px`;
  document.body.append(box);
  // Roughly 16 lines. Much faster than laying out a long text as a whole for each line in it.
  const pieceLength = Math.ceil(Math.max(32, (width / fontSize) * 32));
  const lines = text
    .split("\n")
    .flatMap((paragraph) => wrapParagraph(paragraph, box, fontSize, pieceLength));
  box.remove();
  return lines;
}

function wrapParagraph(
  text: string,
  box: HTMLElement,
  fontSize: number,
  pieceLength: number,
): string[] {
  const lines: string[] = [];
  let start = 0;
  let length = pieceLength;
  while (start < text.length) {
    const piece = splitIntoLines(text.slice(start, start + length), box, fontSize);
    if (start + length < text.length) {
      // The last line may continue in the next piece, so it is laid out again from its start.
      piece.pop();
      if (piece.length === 0) {
        length *= 2;
        continue;
      }
    }
    for (const line of piece) {
      lines.push(line);
      start += line.length;
    }
  }
  return lines.length > 0 ? lines : [""];
}

function splitIntoLines(text: string, box: HTMLElement, fontSize: number): string[] {
  const node = document.createTextNode(text);
  box.replaceChildren(node);
  const top = box.getBoundingClientRect().top;
  const range = document.createRange();
  const lineOf = (index: number) => {
    range.setStart(node, index);
    range.setEnd(node, index + 1);
    const rect = range.getBoundingClientRect();
    return Math.floor((rect.top + rect.height / 2 - top) / (fontSize * TEXT_LINE_HEIGHT));
  };

  const lines: string[] = [];
  let start = 0;
  while (start < text.length) {
    // Finds the first character of the next line by halving the distance each time.
    const line = lineOf(start);
    let low = start + 1;
    let high = text.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (lineOf(middle) > line) high = middle;
      else low = middle + 1;
    }
    lines.push(text.slice(start, low));
    start = low;
  }
  return lines;
}

function createHiddenText(fontSize: number): HTMLDivElement {
  const box = document.createElement("div");
  box.style.cssText = "position: absolute; top: 0; left: 0; visibility: hidden; white-space: pre";
  box.style.font = textFont(fontSize);
  box.style.lineHeight = `${fontSize * TEXT_LINE_HEIGHT}px`;
  return box;
}

/**
 * Distance from the top of a line to the baseline its letters stand on. Browsers round this
 * differently, so it is read from a real line of text instead of calculated.
 */
function getBaseline(fontSize: number): number {
  const cached = baselines.get(fontSize);
  if (cached !== undefined) return cached;

  const line = createHiddenText(fontSize);
  // An empty inline block sits right on the baseline.
  const marker = document.createElement("span");
  marker.style.display = "inline-block";
  line.append("x", marker);
  document.body.append(line);
  const baseline = marker.getBoundingClientRect().bottom - line.getBoundingClientRect().top;
  line.remove();

  if (baselines.size >= MAX_CACHED_BASELINES) baselines.clear();
  baselines.set(fontSize, baseline);
  return baseline;
}
