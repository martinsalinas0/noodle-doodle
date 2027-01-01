import { TEXT_LINE_HEIGHT } from "../core/elements";
import { alignShare } from "../core/transform";
import type { DoodleElement, TextElement, TextFont } from "../core/types";

const FONT_FAMILIES: Record<TextFont, string> = {
  hand: '"Patrick Hand", "Comic Sans MS", cursive',
  // Whatever the device uses itself, so there is nothing to download.
  plain: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
};

/** What decides the size of letters. */
type Lettering = Pick<TextElement, "fontSize" | "font">;

const MAX_CACHED_BASELINES = 500;

let measuringContext: CanvasRenderingContext2D | null = null;
const baselines = new Map<string, number>();
/** Keyed by everything that affects wrapping, so that moving text doesn't lay it out again. */
const wrappedLines = new Map<string, string[]>();
const MAX_WRAPPED_LINES = 2000;

export function fontFamily({ font = "hand" }: Lettering): string {
  return FONT_FAMILIES[font];
}

export function textFont(lettering: Lettering): string {
  return `${lettering.fontSize}px ${fontFamily(lettering)}`;
}

/** Starts fetching the font early, so it is ready before the first text is typed. */
export function loadTextFont(): void {
  document.fonts.addEventListener("loadingdone", () => {
    baselines.clear();
    wrappedLines.clear();
  });
  // Without it, text falls back to another handwriting font and still works.
  document.fonts.load(textFont({ fontSize: 16 })).catch(() => {});
}

/** Waits for the parts of the handwriting that a board needs, and returns the text in it. */
export async function loadFontFor(elements: readonly DoodleElement[]): Promise<string> {
  const text = elements.map((element) => (element.type === "text" && element.font !== "plain" ? element.text : "")).join("");
  if (text) await document.fonts.load(textFont({ fontSize: 16 }), text).catch(() => {});
  return text;
}

/** Sets the size of a text element to hold its text. */
export function fitText(element: TextElement): TextElement {
  const { fontSize, wrapWidth, minHeight = 0 } = element;
  const lines = getLines(element);
  return {
    ...element,
    width: wrapWidth ?? Math.max(...lines.map((line) => measureWidth(line, element))),
    height: Math.max(minHeight, lines.length * fontSize * TEXT_LINE_HEIGHT),
  };
}

export type TextLine = { text: string; x: number; y: number };

/**
 * Where each line of text goes relative to the element, measured to the left end of its
 * baseline. Exactly where the browser would place it in a textarea.
 */
export function layoutLines(element: TextElement): TextLine[] {
  const { fontSize, width, wrapWidth } = element;
  const baseline = getBaseline(element);
  const share = alignShare(element);
  return getLines(element).map((line, index) => {
    // Like the browser, ignores the spaces that a line was wrapped at.
    const text = share === 0 || wrapWidth === undefined ? line : line.trimEnd();
    return {
      text,
      x: share === 0 ? 0 : (width - measureWidth(text, element)) * share,
      y: baseline + index * fontSize * TEXT_LINE_HEIGHT,
    };
  });
}

function measureWidth(line: string, lettering: Lettering): number {
  measuringContext ??= document.createElement("canvas").getContext("2d");
  if (!measuringContext) return 0;
  measuringContext.font = textFont(lettering);
  return measuringContext.measureText(line).width;
}

function getLines(element: TextElement): string[] {
  const { text, fontSize, font, wrapWidth } = element;
  if (wrapWidth === undefined) return text.split("\n");
  const key = `${font} ${fontSize} ${wrapWidth} ${text}`;
  let lines = wrappedLines.get(key);
  if (!lines) {
    lines = wrapLines(text, element, wrapWidth);
    if (wrappedLines.size >= MAX_WRAPPED_LINES) wrappedLines.clear();
    wrappedLines.set(key, lines);
  }
  return lines;
}

/**
 * Splits text where the browser itself would wrap it. Working the breaks out separately could
 * disagree with the text editor about hyphens, long words, or other languages.
 */
function wrapLines(text: string, lettering: Lettering, width: number): string[] {
  const { fontSize } = lettering;
  const box = createHiddenText(lettering);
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

function createHiddenText(lettering: Lettering): HTMLDivElement {
  const box = document.createElement("div");
  box.style.cssText = "position: absolute; top: 0; left: 0; visibility: hidden; white-space: pre";
  box.style.font = textFont(lettering);
  box.style.lineHeight = `${lettering.fontSize * TEXT_LINE_HEIGHT}px`;
  return box;
}

/**
 * Distance from the top of a line to the baseline its letters stand on. Browsers round this
 * differently, so it is read from a real line of text instead of calculated.
 */
function getBaseline(lettering: Lettering): number {
  const key = textFont(lettering);
  const cached = baselines.get(key);
  if (cached !== undefined) return cached;

  const line = createHiddenText(lettering);
  // An empty inline block sits right on the baseline.
  const marker = document.createElement("span");
  marker.style.display = "inline-block";
  line.append("x", marker);
  document.body.append(line);
  const baseline = marker.getBoundingClientRect().bottom - line.getBoundingClientRect().top;
  line.remove();

  if (baselines.size >= MAX_CACHED_BASELINES) baselines.clear();
  baselines.set(key, baseline);
  return baseline;
}
