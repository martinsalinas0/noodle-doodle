import { expandSelection, withLabels } from "../core/attachments";
import { hitsElement } from "../core/hitTest";
import { removeElements } from "../core/transform";
import type { DoodleElement, Vec } from "../core/types";
import { HIT_TOLERANCE } from "./reach";
import type { Tool, ToolContext, ToolEvent } from "./types";

/** How visible things are that will be erased on release. */
const FADED_OPACITY = 0.2;

let gesture: { last: Vec; erased: Set<string>; faded: Map<string, DoodleElement> } | null = null;

function erase(event: ToolEvent, { elements, setPreview }: ToolContext): void {
  if (!gesture) return;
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
    gesture = { last: event.world, erased: new Set(), faded: new Map() };
    erase(event, context);
  },
  onPointerMove(event, context) {
    erase(event, context);
  },
  onPointerUp(event, context) {
    if (!gesture) return;
    erase({ ...event, path: [event.world] }, context);
    const { erased } = gesture;
    gesture = null;
    const { elements, commitElements } = context;
    commitElements(erased.size > 0 ? removeElements(elements, erased) : elements);
  },
  onCancel(context) {
    gesture = null;
    context.setPreview(null);
  },
};
