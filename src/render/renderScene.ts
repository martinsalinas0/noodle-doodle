import type { Backdrop } from "../core/backdrop";
import { visualBounds } from "../core/export";
import { rectsOverlap, type Rect } from "../core/geometry";
import { BOARD_COLORS, type Theme } from "../core/theme";
import type { Camera, DoodleElement, LaserPoint, Size } from "../core/types";
import { drawElement } from "./drawElement";
import { drawLaser } from "./drawLaser";
import { drawSelection, type SelectionScene } from "./drawSelection";
import { drawGrid } from "./drawGrid";

export type Scene = {
  camera: Camera;
  size: Size;
  dpr: number;
  theme: Theme;
  backdrop: Backdrop;
  laser: readonly LaserPoint[];
  /** On the same clock as the laser points. */
  now: number;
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
  const { camera, size, dpr, theme, elements, draft } = scene;
  const colors = BOARD_COLORS[theme];
  fitCanvas(ctx.canvas, size, dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawGrid(ctx, scene.backdrop, camera, size, dpr, colors.dots);

  const scale = camera.zoom * dpr;
  ctx.setTransform(scale, 0, 0, scale, -camera.x * scale, -camera.y * scale);
  const view: Rect = {
    x: camera.x,
    y: camera.y,
    width: size.width / camera.zoom,
    height: size.height / camera.zoom,
  };
  for (const element of elements) {
    if (rectsOverlap(view, visualBounds(element))) drawElement(ctx, element, theme);
  }
  if (draft) drawElement(ctx, draft, theme);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSelection(ctx, scene, camera, colors);
  if (scene.laser.length > 0) drawLaser(ctx, scene.laser, camera, scene.now);
}
