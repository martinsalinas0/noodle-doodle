import { worldToScreen } from "../core/camera";
import { expandRect, type Rect } from "../core/geometry";
import { getHandles, SELECTION_PADDING } from "../core/transform";
import type { Camera, DoodleElement } from "../core/types";

const COLOR = "#2563eb";
const MARQUEE_FILL = "rgb(37 99 235 / 8%)";
const HANDLE_SIZE = 9;

export type SelectionScene = {
  selected: readonly DoodleElement[];
  /** In world coordinates. */
  marquee: Rect | null;
};

/** Draws in screen pixels, so outlines and handles stay the same size at any zoom. */
export function drawSelection(
  ctx: CanvasRenderingContext2D,
  { selected, marquee }: SelectionScene,
  camera: Camera,
): void {
  ctx.strokeStyle = COLOR;
  ctx.lineWidth = 1.5;

  const isSingle = selected.length === 1;
  for (const element of selected) {
    const isLine = element.type === "line" || element.type === "arrow";
    // One line is marked by its endpoint handles alone.
    if (!isSingle || !isLine) {
      const { x, y, width, height } = expandRect(toScreenRect(element, camera), SELECTION_PADDING);
      ctx.strokeRect(x, y, width, height);
    }
    if (isSingle) drawHandles(ctx, element, camera);
  }

  if (marquee) {
    const { x, y, width, height } = toScreenRect(marquee, camera);
    ctx.fillStyle = MARQUEE_FILL;
    ctx.fillRect(x, y, width, height);
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, width, height);
  }
}

function drawHandles(ctx: CanvasRenderingContext2D, element: DoodleElement, camera: Camera): void {
  ctx.fillStyle = "#fff";
  for (const handle of getHandles(element, camera.zoom)) {
    const { x, y } = worldToScreen(handle, camera);
    ctx.beginPath();
    if (handle.id === "start" || handle.id === "end") {
      ctx.arc(x, y, HANDLE_SIZE / 2 + 0.5, 0, 2 * Math.PI);
    } else {
      ctx.rect(x - HANDLE_SIZE / 2, y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
    }
    ctx.fill();
    ctx.stroke();
  }
}

function toScreenRect({ x, y, width, height }: Rect, camera: Camera): Rect {
  return {
    ...worldToScreen({ x, y }, camera),
    width: width * camera.zoom,
    height: height * camera.zoom,
  };
}
