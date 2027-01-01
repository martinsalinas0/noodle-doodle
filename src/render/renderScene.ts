import type { Camera, Size } from "../core/types";
import { drawGrid } from "./drawGrid";

const BACKGROUND = "#fdfcf9";

export type Scene = { camera: Camera; size: Size; dpr: number };

/** Matches the canvas's pixel buffer to its CSS size. Setting it clears the canvas. */
function fitCanvas(canvas: HTMLCanvasElement, size: Size, dpr: number): void {
  const width = Math.round(size.width * dpr);
  const height = Math.round(size.height * dpr);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

export function renderScene(ctx: CanvasRenderingContext2D, { camera, size, dpr }: Scene): void {
  fitCanvas(ctx.canvas, size, dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawGrid(ctx, camera, size, dpr);
}
