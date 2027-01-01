import { attachArrow, findBinding } from "../core/attachments";
import { createIdentity, isAccidental, type ElementIdentity } from "../core/elements";
import { withBindings } from "../core/transform";
import type { DoodleElement, Vec } from "../core/types";
import { ATTACH_REACH } from "./reach";
import type { Tool, ToolContext, ToolEvent } from "./types";

type DragShape = Pick<Tool, "id" | "label" | "shortcut"> & {
  /** Adjusts the end point while Shift is held. */
  constrain: (start: Vec, end: Vec) => Vec;
  create: (identity: ElementIdentity, start: Vec, end: Vec) => DoodleElement;
};

/** Attaches the ends of a new arrow to what they touch, and points that out. */
function attach(element: DoodleElement, event: ToolEvent, context: ToolContext): DoodleElement {
  if (element.type !== "arrow") return element;
  const { elements, setHints } = context;
  const [start, end] = element.points.map(({ x, y }) => ({
    x: element.x + x,
    y: element.y + y,
  })) as [Vec, Vec];
  const reach = ATTACH_REACH / event.zoom;
  const startBinding = event.free ? undefined : findBinding(elements, start, end, reach);
  const endBinding = event.free ? undefined : findBinding(elements, end, start, reach);
  const targetIds = [startBinding, endBinding].flatMap((binding) => (binding ? [binding.id] : []));
  setHints({ targetIds, guides: [] });
  const byId = new Map(elements.map((item) => [item.id, item]));
  return attachArrow(withBindings(element, startBinding, endBinding), byId);
}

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
      if (drag) context.setDraft(attach(shapeAt(drag, event), event, context));
    },
    onPointerUp(event, context) {
      if (!drag) return;
      const element = shapeAt(drag, event);
      drag = null;
      if (isAccidental(element, event.zoom)) context.setDraft(null);
      else context.commit(attach(element, event, context));
    },
    onCancel(context) {
      drag = null;
      context.setDraft(null);
    },
  };
}
