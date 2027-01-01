import { exportBounds, exportSize } from "../core/export";
import { BOARD_COLORS } from "../core/theme";
import type { DoodleElement } from "../core/types";
import { drawElement } from "./drawElement";
import { textFont } from "./textLayout";

/** Most browsers manage the first. Older phones only the second, and fail without an error. */
const PIXEL_LIMITS = [8192 * 8192, 4096 * 4096];

/**
 * A picture of the whole board, whatever part of it is on screen, always in the light theme.
 * Null if it can't be made.
 */
export async function exportPng(
  elements: readonly DoodleElement[],
  { transparent }: { transparent: boolean },
): Promise<Blob | null> {
  const text = elements.map((element) => (element.type === "text" ? element.text : "")).join("");
  if (text) await document.fonts.load(textFont(16), text).catch(() => {});

  const bounds = exportBounds(elements);
  for (const limit of PIXEL_LIMITS) {
    const { width, height, scale } = exportSize(bounds, limit);
    const ctx = createContext(width, height);
    if (!ctx) continue;

    if (!transparent) {
      ctx.fillStyle = BOARD_COLORS.light.background;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.setTransform(scale, 0, 0, scale, -bounds.x * scale, -bounds.y * scale);
    for (const element of elements) drawElement(ctx, element, "light");
    return new Promise((resolve) => ctx.canvas.toBlob(resolve, "image/png"));
  }
  return null;
}

/** Null if the browser can't really hold a canvas this big, which it doesn't say itself. */
function createContext(width: number, height: number): CanvasRenderingContext2D | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillRect(width - 1, height - 1, 1, 1);
  const works = ctx.getImageData(width - 1, height - 1, 1, 1).data[3] === 255;
  ctx.clearRect(0, 0, width, height);
  return works ? ctx : null;
}
