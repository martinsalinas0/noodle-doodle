import type { Backdrop } from "../core/backdrop";
import type { Camera, Size } from "../core/types";

const BASE_SPACING = 20;
const MIN_SCREEN_SPACING = 14;
const DOT_SIZE = 1.5;
/** Ruled lines need more room than dots to write between. */
const LINE_SPACING = 2;
/** Whole lines stand out much more than dots do. */
const LINE_OPACITY = 0.45;

/** World distance between dots. Doubles as you zoom out so dots never crowd together. */
function gridSpacing(zoom: number): number {
  let spacing = BASE_SPACING;
  while (spacing * zoom < MIN_SCREEN_SPACING) spacing *= 2;
  return spacing;
}

/** Draws in device pixels, so everything can be snapped to whole pixels and stay sharp. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  backdrop: Backdrop,
  camera: Camera,
  size: Size,
  dpr: number,
  color: string,
): void {
  if (backdrop === "plain") return;
  const spacing = gridSpacing(camera.zoom) * (backdrop === "dots" ? 1 : LINE_SPACING);
  const thickness = Math.max(1, Math.round((backdrop === "dots" ? DOT_SIZE : 1) * dpr));
  const positions = (from: number, length: number): number[] => {
    const result: number[] = [];
    const to = from + length / camera.zoom;
    for (let step = Math.floor(from / spacing); step * spacing <= to; step++) {
      result.push(Math.round((step * spacing - from) * camera.zoom * dpr - thickness / 2));
    }
    return result;
  };
  const rows = positions(camera.y, size.height);
  const columns = backdrop === "lines" ? [] : positions(camera.x, size.width);

  ctx.fillStyle = color;
  if (backdrop === "dots") {
    for (const y of rows) for (const x of columns) ctx.fillRect(x, y, thickness, thickness);
    return;
  }
  ctx.globalAlpha = LINE_OPACITY;
  for (const y of rows) ctx.fillRect(0, y, ctx.canvas.width, thickness);
  for (const x of columns) ctx.fillRect(x, 0, thickness, ctx.canvas.height);
  ctx.globalAlpha = 1;
}
