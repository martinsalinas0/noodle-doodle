import { TEXT_LINE_HEIGHT } from "../core/elements";
import type { Size } from "../core/types";

export const TEXT_FONT_FAMILY = '"Patrick Hand", "Comic Sans MS", cursive';

const MAX_CACHED_BASELINES = 500;

let measuringContext: CanvasRenderingContext2D | null = null;
const baselines = new Map<number, number>();

export function textFont(fontSize: number): string {
  return `${fontSize}px ${TEXT_FONT_FAMILY}`;
}

/** Starts fetching the font early, so it is ready before the first text is typed. */
export function loadTextFont(): void {
  document.fonts.addEventListener("loadingdone", () => baselines.clear());
  // Without it, text falls back to another handwriting font and still works.
  document.fonts.load(textFont(16)).catch(() => {});
}

/** The size of a block of text in world units. Lines break only where the user breaks them. */
export function measureText(text: string, fontSize: number): Size {
  measuringContext ??= document.createElement("canvas").getContext("2d");
  const ctx = measuringContext;
  const lines = text.split("\n");
  if (!ctx) return { width: 0, height: lines.length * fontSize * TEXT_LINE_HEIGHT };
  ctx.font = textFont(fontSize);
  return {
    width: Math.max(...lines.map((line) => ctx.measureText(line).width)),
    height: lines.length * fontSize * TEXT_LINE_HEIGHT,
  };
}

/** Draws text at (0, 0), placing each line exactly where the browser would in a textarea. */
export function paintText(ctx: CanvasRenderingContext2D, text: string, fontSize: number): void {
  ctx.font = textFont(fontSize);
  ctx.textBaseline = "alphabetic";
  const baseline = getBaseline(fontSize);
  text.split("\n").forEach((line, index) => {
    ctx.fillText(line, 0, baseline + index * fontSize * TEXT_LINE_HEIGHT);
  });
}

/**
 * Distance from the top of a line to the baseline its letters stand on. Browsers round this
 * differently, so it is read from a real line of text instead of calculated.
 */
function getBaseline(fontSize: number): number {
  const cached = baselines.get(fontSize);
  if (cached !== undefined) return cached;

  const line = document.createElement("div");
  line.style.cssText = "position: absolute; top: 0; left: 0; visibility: hidden; white-space: pre";
  line.style.font = textFont(fontSize);
  line.style.lineHeight = `${fontSize * TEXT_LINE_HEIGHT}px`;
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
