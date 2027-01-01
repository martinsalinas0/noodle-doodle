import { worldToScreen } from "../core/camera";
import { expandRect, type Rect } from "../core/geometry";
import {
  boundsOfElements,
  getHandles,
  getResizeHandles,
  SELECTION_PADDING,
  type Handle,
} from "../core/transform";
import type { Guide } from "../core/snap";
import type { Camera, DoodleElement } from "../core/types";

const MARQUEE_OPACITY = 0.1;
const HANDLE_SIZE = 9;
/** Tighter than the box around the whole group, so the two stay apart. */
const GROUP_MEMBER_PADDING = 3;
const TARGET_PADDING = 5;

export type SelectionScene = {
  selected: readonly DoodleElement[];
  /** In world coordinates. */
  marquee: Rect | null;
  /** What an arrow being dragged would attach to. */
  targets: readonly DoodleElement[];
  /** Where something being dragged lines up with something else. */
  guides: readonly Guide[];
};

/** Draws in screen pixels, so outlines and handles stay the same size at any zoom. */
export function drawSelection(
  ctx: CanvasRenderingContext2D,
  { selected, marquee, targets, guides }: SelectionScene,
  camera: Camera,
  colors: { background: string; selection: string; guide: string },
): void {
  ctx.strokeStyle = colors.selection;
  ctx.lineWidth = 1.5;

  const isSingle = selected.length === 1;
  for (const element of selected) {
    const isLine = element.type === "line" || element.type === "arrow";
    // One line is marked by its endpoint handles alone.
    if (!isSingle || !isLine) {
      const padding = isSingle ? SELECTION_PADDING : GROUP_MEMBER_PADDING;
      const { x, y, width, height } = expandRect(toScreenRect(element, camera), padding);
      ctx.lineWidth = isSingle ? 1.5 : 1;
      ctx.strokeRect(x, y, width, height);
    }
  }

  ctx.lineWidth = 1.5;
  ctx.fillStyle = colors.background;
  const [first] = selected;
  if (first && isSingle) {
    drawHandles(ctx, getHandles(first, camera.zoom), camera);
  } else if (first && !marquee) {
    const bounds = boundsOfElements(selected);
    const { x, y, width, height } = expandRect(toScreenRect(bounds, camera), SELECTION_PADDING);
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x, y, width, height);
    ctx.setLineDash([]);
    drawHandles(ctx, getResizeHandles(bounds, camera.zoom), camera);
  }

  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.5;
  for (const target of targets) {
    const { x, y, width, height } = expandRect(toScreenRect(target, camera), TARGET_PADDING);
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = colors.guide;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const { from, to } of guides) {
    const start = worldToScreen(from, camera);
    const end = worldToScreen(to, camera);
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  }
  ctx.stroke();
  ctx.strokeStyle = colors.selection;

  if (marquee) {
    const { x, y, width, height } = toScreenRect(marquee, camera);
    ctx.fillStyle = colors.selection;
    ctx.globalAlpha = MARQUEE_OPACITY;
    ctx.fillRect(x, y, width, height);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, width, height);
  }
}

function drawHandles(
  ctx: CanvasRenderingContext2D,
  handles: readonly Handle[],
  camera: Camera,
): void {
  for (const handle of handles) {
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
