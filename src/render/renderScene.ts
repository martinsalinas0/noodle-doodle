import type { Camera, DoodleElement, Size } from "../core/types";
import { drawElement } from "./drawElement";
import { drawSelection, type SelectionScene } from "./drawSelection";
import { drawGrid } from "./drawGrid";

export const BACKGROUND = "#fdfcf9";

export type Scene = {
  camera: Camera;
  size: Size;
  dpr: number;
  elements: readonly DoodleElement[];
  draft: DoodleElement | null;
} & SelectionScene;

/** Matches the canvas's pixel buffer to its CSS size. Setting it clears the canvas. */
function fitCanvas(canvas: HTMLCanvasElement, size: Size, dpr: number): void {
  const width = Math.round(size.width * dpr);
  const height = Math.round(size.height * dpr);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

export function renderScene(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { camera, size, dpr, elements, draft } = scene;
  fitCanvas(ctx.canvas, size, dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawGrid(ctx, camera, size, dpr);

  const scale = camera.zoom * dpr;
  ctx.setTransform(scale, 0, 0, scale, -camera.x * scale, -camera.y * scale);
  for (const element of elements) drawElement(ctx, element);
  if (draft) drawElement(ctx, draft);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSelection(ctx, scene, camera);
}
