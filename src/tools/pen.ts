import { createIdentity, createPen, type ElementIdentity } from "../core/elements";
import type { Point } from "../core/types";
import type { Tool, ToolEvent } from "./types";

let stroke: { identity: ElementIdentity; points: Point[] } | null = null;

function extend(points: Point[], event: ToolEvent): void {
  for (const point of event.path) {
    const last = points.at(-1);
    if (last?.x !== point.x || last.y !== point.y) points.push(point);
  }
}

export const penTool: Tool = {
  id: "pen",
  label: "Pen",
  shortcut: "P",
  onPointerDown(event, context) {
    stroke = { identity: createIdentity(context.style), points: [] };
    extend(stroke.points, event);
    context.setDraft(createPen(stroke.identity, stroke.points));
  },
  onPointerMove(event, context) {
    if (!stroke) return;
    extend(stroke.points, event);
    context.setDraft(createPen(stroke.identity, stroke.points));
  },
  onPointerUp(event, context) {
    if (!stroke) return;
    extend(stroke.points, event);
    context.commit(createPen(stroke.identity, stroke.points));
    stroke = null;
  },
  onCancel(context) {
    stroke = null;
    context.setDraft(null);
  },
};
