import { worldToScreen } from "../core/camera";
import type { Camera, LaserPoint } from "../core/types";

/** How long each part of the line can be seen, in milliseconds. */
export const LASER_TIME = 1000;
const COLOR = "#ff2d3d";
const WIDTH = 5;

/** Draws in screen pixels. The line gets thinner and fainter toward its older end. */
export function drawLaser(
  ctx: CanvasRenderingContext2D,
  points: readonly LaserPoint[],
  camera: Camera,
  now: number,
): void {
  ctx.save();
  ctx.strokeStyle = COLOR;
  ctx.fillStyle = COLOR;
  ctx.shadowColor = COLOR;
  ctx.shadowBlur = 8;
  ctx.lineCap = "round";
  points.forEach((point, index) => {
    const life = 1 - (now - point.time) / LASER_TIME;
    if (life <= 0) return;
    const { x, y } = worldToScreen(point, camera);
    const last = points[index - 1];
    ctx.globalAlpha = Math.min(1, life * 1.5);
    ctx.beginPath();
    if (last && !point.isStart) {
      const from = worldToScreen(last, camera);
      ctx.lineWidth = WIDTH * life;
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.arc(x, y, (WIDTH * life) / 2, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
  ctx.restore();
}
