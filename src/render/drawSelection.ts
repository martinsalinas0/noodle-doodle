import { worldToScreen } from "../core/camera";
import { expandRect, type Rect } from "../core/geometry";
import {
  boundsOfElements,
  getSelectionHandles,
  ROTATE_GAP,
  SELECTION_PADDING,
  type Handle,
} from "../core/transform";
import { angleOf, isLine, outerBounds } from "../core/rotation";
import type { Guide } from "../core/snap";
import type { Camera, DoodleElement, Vec } from "../core/types";

const MARQUEE_OPACITY = 0.1;
const HANDLE_SIZE = 9;
/** Tighter than the box around the whole group, so the two stay apart. */
const GROUP_MEMBER_PADDING = 3;
const TARGET_PADDING = 5;
const FOUND_PADDING = 6;

export type SelectionScene = {
  selected: readonly DoodleElement[];
  /** In world coordinates. */
  marquee: Rect | null;
  /** What an arrow being dragged would attach to. */
  targets: readonly DoodleElement[];
  /** Where something being dragged lines up with something else. */
  guides: readonly Guide[];
  /** The text that was searched for. */
  found: DoodleElement | undefined;
};

/** Draws in screen pixels, so outlines and handles stay the same size at any zoom. */
export function drawSelection(
  ctx: CanvasRenderingContext2D,
  { selected, marquee, targets, guides, found }: SelectionScene,
  camera: Camera,
  colors: { background: string; selection: string; guide: string },
): void {
  ctx.strokeStyle = colors.selection;
  ctx.lineWidth = 1.5;

  const isSingle = selected.length === 1;
  for (const element of selected) {
    // One line is marked by its handles alone, unless it is locked and has none.
    if (isSingle && isLine(element) && !element.locked) continue;
    ctx.lineWidth = isSingle ? 1.5 : 1;
    outlineElement(ctx, element, camera, isSingle ? SELECTION_PADDING : GROUP_MEMBER_PADDING);
  }

  ctx.lineWidth = 1.5;
  ctx.fillStyle = colors.background;
  const [first] = selected;
  if (first && isSingle) {
    drawHandles(ctx, selected, camera, colors.selection);
  } else if (first && !marquee) {
    const bounds = boundsOfElements(selected);
    const { x, y, width, height } = expandRect(toScreenRect(bounds, camera), SELECTION_PADDING);
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x, y, width, height);
    ctx.setLineDash([]);
    drawHandles(ctx, selected, camera, colors.selection);
  }

  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.5;
  for (const target of targets) {
    outlineElement(ctx, target, camera, TARGET_PADDING, 6);
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = colors.guide;
  if (found) outlineElement(ctx, found, camera, FOUND_PADDING, 6);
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

const ROUND_HANDLES = new Set<Handle["id"]>(["start", "end", "bend", "rotate"]);

function drawHandles(
  ctx: CanvasRenderingContext2D,
  selected: readonly DoodleElement[],
  camera: Camera,
  color: string,
): void {
  const { fillStyle } = ctx;
  for (const handle of getSelectionHandles(selected, camera.zoom)) {
    const { x, y } = worldToScreen(handle, camera);
    if (handle.id === "rotate") drawStem(ctx, selected, { x, y });
    // Filled, to set it apart from the ends of the line.
    ctx.fillStyle = handle.id === "bend" ? color : fillStyle;
    ctx.beginPath();
    if (ROUND_HANDLES.has(handle.id)) {
      ctx.arc(x, y, HANDLE_SIZE / 2 + 0.5, 0, 2 * Math.PI);
    } else {
      ctx.rect(x - HANDLE_SIZE / 2, y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
    }
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = fillStyle;
}

/** Joins the handle that turns a selection to the outline below it. */
function drawStem(ctx: CanvasRenderingContext2D, selected: readonly DoodleElement[], from: Vec): void {
  const [first] = selected;
  const angle = first && selected.length === 1 ? angleOf(first) : 0;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(from.x - Math.sin(angle) * ROTATE_GAP, from.y + Math.cos(angle) * ROTATE_GAP);
  ctx.stroke();
}

/** Draws a box around one element, turned with it. */
function outlineElement(
  ctx: CanvasRenderingContext2D,
  element: DoodleElement,
  camera: Camera,
  padding: number,
  radius = 0,
): void {
  const box = isLine(element) ? outerBounds(element) : element;
  const { x, y, width, height } = expandRect(toScreenRect(box, camera), padding);
  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  ctx.rotate(angleOf(element));
  ctx.beginPath();
  ctx.roundRect(-width / 2, -height / 2, width, height, radius);
  ctx.stroke();
  ctx.restore();
}

function toScreenRect({ x, y, width, height }: Rect, camera: Camera): Rect {
  return {
    ...worldToScreen({ x, y }, camera),
    width: width * camera.zoom,
    height: height * camera.zoom,
  };
}
