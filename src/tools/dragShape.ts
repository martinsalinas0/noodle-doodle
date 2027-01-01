import { createIdentity, isAccidental, type ElementIdentity } from "../core/elements";
import type { DoodleElement, Vec } from "../core/types";
import type { Tool, ToolEvent } from "./types";

type DragShape = Pick<Tool, "id" | "label" | "shortcut"> & {
  /** Adjusts the end point while Shift is held. */
  constrain: (start: Vec, end: Vec) => Vec;
  create: (identity: ElementIdentity, start: Vec, end: Vec) => DoodleElement;
};

/** A tool that drags a shape out from one point to another. */
export function createDragShapeTool({ constrain, create, ...info }: DragShape): Tool {
  let drag: { start: Vec; identity: ElementIdentity } | null = null;

  const shapeAt = ({ start, identity }: NonNullable<typeof drag>, event: ToolEvent) =>
    create(identity, start, event.shift ? constrain(start, event.world) : event.world);

  return {
    ...info,
    onPointerDown(event, context) {
      drag = { start: event.world, identity: createIdentity(context.style) };
    },
    onPointerMove(event, context) {
      if (drag) context.setDraft(shapeAt(drag, event));
    },
    onPointerUp(event, context) {
      if (!drag) return;
      const element = shapeAt(drag, event);
      drag = null;
      if (isAccidental(element, event.zoom)) context.setDraft(null);
      else context.commit(element);
    },
    onCancel(context) {
      drag = null;
      context.setDraft(null);
    },
  };
}
