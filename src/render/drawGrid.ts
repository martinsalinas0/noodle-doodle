import type { Camera, Size } from "../core/types";

const BASE_SPACING = 20;
const MIN_SCREEN_SPACING = 14;
const DOT_SIZE = 1.5;
const DOT_COLOR = "#c9c5bd";

/** World distance between dots. Doubles as you zoom out so dots never crowd together. */
function gridSpacing(zoom: number): number {
  let spacing = BASE_SPACING;
  while (spacing * zoom < MIN_SCREEN_SPACING) spacing *= 2;
  return spacing;
}

/** Draws in device pixels, so each dot can be snapped to whole pixels and stay sharp. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  size: Size,
  dpr: number,
): void {
  const spacing = gridSpacing(camera.zoom);
  const scale = camera.zoom * dpr;
  const dot = Math.max(1, Math.round(DOT_SIZE * dpr));
  const right = camera.x + size.width / camera.zoom;
  const bottom = camera.y + size.height / camera.zoom;

  ctx.fillStyle = DOT_COLOR;
  for (let row = Math.floor(camera.y / spacing); row * spacing <= bottom; row++) {
    const y = Math.round((row * spacing - camera.y) * scale - dot / 2);
    for (let col = Math.floor(camera.x / spacing); col * spacing <= right; col++) {
      const x = Math.round((col * spacing - camera.x) * scale - dot / 2);
      ctx.fillRect(x, y, dot, dot);
    }
  }
}
