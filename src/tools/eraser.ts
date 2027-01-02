import { expandSelection, withLabels } from "../core/attachments";
import { eraseAlong, ERASER_SIZES } from "../core/erase";
import { hitsElement } from "../core/hitTest";
import { removeElements } from "../core/transform";
import type { DoodleElement, Vec } from "../core/types";
import { ERASER_SCALE, HIT_TOLERANCE } from "./reach";
import type { Tool, ToolContext, ToolEvent } from "./types";

/** How visible things are that will be erased on release. */
const FADED_OPACITY = 0.2;

/** Show exactly how much the eraser rubs out. Readable on light and dark boards. */
const ROUND_CURSORS = new Map(ERASER_SIZES.map(({ value }) => [value, createRoundCursor(value)]));

type WholeGesture = { last: Vec; erased: Set<string>; faded: Map<string, DoodleElement> };
/** `left` is the board without the parts that were touched so far. */
type TouchedGesture = { last: Vec; left: readonly DoodleElement[] };

let gesture: WholeGesture | TouchedGesture | null = null;

function createRoundCursor(radius: number): string {
  const middle = radius + 2;
  const circle = (color: string, width: number) =>
    `<circle cx="${middle}" cy="${middle}" r="${radius}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
  const size = middle * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${circle("#fff", 3)}${circle("#1f1d1a", 1.5)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${middle} ${middle}, crosshair`;
}

function erase(event: ToolEvent, context: ToolContext): void {
  if (!gesture) return;
  if ("left" in gesture) eraseTouched(gesture, event, context);
  else eraseWhole(gesture, event, context);
}

function eraseTouched(
  gesture: TouchedGesture,
  event: ToolEvent,
  { eraserSize, setPreview }: ToolContext,
): void {
  const radius = (eraserSize * ERASER_SCALE[event.coarse ? "coarse" : "fine"]) / event.zoom;
  const before = gesture.left;
  for (const point of event.path) {
    gesture.left = eraseAlong(gesture.left, gesture.last, point, radius);
    gesture.last = point;
  }
  if (gesture.left !== before) setPreview(gesture.left);
}

function eraseWhole(
  gesture: WholeGesture,
  event: ToolEvent,
  { elements, setPreview }: ToolContext,
): void {
  const { erased, faded } = gesture;
  const tolerance = HIT_TOLERANCE[event.coarse ? "coarse" : "fine"] / event.zoom;
  const sizeBefore = erased.size;

  for (const point of event.path) {
    const { last } = gesture;
    // Fills in the way between, since a fast pointer skips over things.
    const steps = Math.ceil(Math.hypot(point.x - last.x, point.y - last.y) / tolerance) || 1;
    for (let step = 1; step <= steps; step++) {
      const spot = {
        x: last.x + ((point.x - last.x) * step) / steps,
        y: last.y + ((point.y - last.y) * step) / steps,
      };
      for (const element of elements) {
        if (element.locked || erased.has(element.id) || !hitsElement(element, spot, tolerance)) continue;
        // Text inside a shape can be erased by itself. Groups only go as a whole.
        const isLabel = element.type === "text" && element.containerId !== undefined;
        const ids = isLabel ? [element.id] : withLabels(elements, expandSelection(elements, [element.id]));
        for (const id of ids) erased.add(id);
      }
    }
    gesture.last = point;
  }

  if (erased.size === sizeBefore) return;
  for (const element of elements) {
    if (erased.has(element.id) && !faded.has(element.id)) {
      faded.set(element.id, { ...element, opacity: element.opacity * FADED_OPACITY });
    }
  }
  setPreview(elements.map((element) => faded.get(element.id) ?? element));
}

export const eraserTool: Tool = {
  id: "eraser",
  label: "Eraser",
  shortcut: "E",
  onPointerDown(event, context) {
    gesture =
      context.eraserMode === "touched"
        ? { last: event.world, left: context.elements }
        : { last: event.world, erased: new Set(), faded: new Map() };
    erase(event, context);
  },
  onPointerMove(event, context) {
    erase(event, context);
  },
  onPointerUp(event, context) {
    if (!gesture) return;
    erase({ ...event, path: [event.world] }, context);
    const finished = gesture;
    gesture = null;
    const { elements, commitElements } = context;
    if ("left" in finished) {
      commitElements(finished.left);
      return;
    }
    const { erased } = finished;
    commitElements(erased.size > 0 ? removeElements(elements, erased) : elements);
  },
  onCancel(context) {
    gesture = null;
    context.setPreview(null);
  },
  getCursor: (_event, { eraserMode, eraserSize }) =>
    (eraserMode === "touched" && ROUND_CURSORS.get(eraserSize)) || "crosshair",
};
