import { isAccidental } from "../core/elements";
import {
  boundsOf,
  constrainTo45Degrees,
  rectContains,
  rectHasPoint,
  type Rect,
} from "../core/geometry";
import { findElementAt } from "../core/hitTest";
import {
  getHandles,
  moveEndpoint,
  replaceElement,
  resizeElement,
  translateElements,
  type Handle,
} from "../core/transform";
import type { DoodleElement, Vec } from "../core/types";
import type { Tool, ToolContext, ToolEvent } from "./types";

// All in screen pixels, so they feel the same at any zoom.
const DRAG_THRESHOLD = 3;
const HIT_TOLERANCE = { fine: 6, coarse: 12 };
const HANDLE_REACH = { fine: 8, coarse: 14 };

const CURSORS: Record<Handle["id"], string> = {
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  start: "pointer",
  end: "pointer",
};

type Elements = readonly DoodleElement[];
type Action = {
  /** Runs when the pointer is released without having moved. */
  click?: (context: ToolContext) => void;
  /** Returns the edited board, or null if this drag doesn't change any elements. */
  drag: (event: ToolEvent, context: ToolContext) => Elements | null;
};
type Gesture = Action & { start: Vec; dragging: boolean; selectedBefore: ReadonlySet<string> };
type Target =
  | { kind: "handle"; element: DoodleElement; handle: Handle }
  | { kind: "element"; element: DoodleElement }
  | { kind: "insideSelection" }
  | { kind: "nothing" };

let gesture: Gesture | null = null;

function findTarget(event: ToolEvent, { elements, selectedIds }: ToolContext): Target {
  const { world, zoom } = event;
  const precision = event.coarse ? "coarse" : "fine";
  const selected = elements.filter(({ id }) => selectedIds.has(id));

  const [only] = selected;
  if (only && selected.length === 1) {
    const handle = findHandleAt(only, world, zoom, HANDLE_REACH[precision] / zoom);
    if (handle) return { kind: "handle", element: only, handle };
  }
  const element = findElementAt(elements, world, HIT_TOLERANCE[precision] / zoom);
  if (element) return { kind: "element", element };

  // Lets you grab a hollow shape by its middle once it is selected.
  const isInside = selected.some(
    (candidate) =>
      candidate.type !== "line" && candidate.type !== "arrow" && rectHasPoint(candidate, world),
  );
  return { kind: isInside ? "insideSelection" : "nothing" };
}

function findHandleAt(
  element: DoodleElement,
  { x, y }: Vec,
  zoom: number,
  reach: number,
): Handle | undefined {
  const distance = (handle: Handle) => Math.max(Math.abs(handle.x - x), Math.abs(handle.y - y));
  return getHandles(element, zoom)
    .filter((handle) => distance(handle) <= reach)
    .sort((a, b) => distance(a) - distance(b))[0];
}

function offsetFrom(start: Vec, { world }: ToolEvent): Vec {
  return { x: world.x - start.x, y: world.y - start.y };
}

function startAction(event: ToolEvent, context: ToolContext): Action {
  const target = findTarget(event, context);
  const { selectedIds, select } = context;
  const start = event.world;

  const moveSelection: Action["drag"] = (next, { elements, selectedIds: ids }) =>
    translateElements(elements, ids, offsetFrom(start, next));
  const clearSelection = () => {
    if (!event.shift) select([]);
  };

  switch (target.kind) {
    case "handle":
      return { drag: dragHandle(target.element, target.handle, start) };

    case "element": {
      const { element } = target;
      const { id } = element;
      if (!selectedIds.has(id)) {
        select(event.shift ? [...selectedIds, id] : [id]);
        return { drag: moveSelection };
      }
      if (element.type === "text" && event.isDoubleClick) {
        return { drag: moveSelection, click: () => context.editText(element) };
      }
      // It may be the start of dragging the whole selection, so wait for the release.
      return {
        drag: moveSelection,
        click: () =>
          select(event.shift ? [...selectedIds].filter((other) => other !== id) : [id]),
      };
    }

    case "insideSelection":
      return { drag: moveSelection, click: clearSelection };

    case "nothing": {
      const kept = event.shift ? [...selectedIds] : [];
      return {
        click: clearSelection,
        drag(next, { elements, setMarquee }) {
          const marquee: Rect = boundsOf([start, next.world]);
          const enclosed = elements.filter((element) => rectContains(marquee, element));
          setMarquee(marquee);
          select([...kept, ...enclosed.map(({ id }) => id)]);
          return null;
        },
      };
    }
  }
}

function dragHandle(element: DoodleElement, handle: Handle, start: Vec): Action["drag"] {
  return (event, { elements }) => {
    const delta = offsetFrom(start, event);
    if (handle.id !== "start" && handle.id !== "end") {
      return replaceElement(elements, resizeElement(element, handle.id, delta, event.shift));
    }
    const end = { x: handle.x + delta.x, y: handle.y + delta.y };
    const next = moveEndpoint(element, handle.id, (otherEnd) =>
      event.shift ? constrainTo45Degrees(otherEnd, end) : end,
    );
    // Bringing both ends together would leave a line too short to see or grab.
    return isAccidental(next, event.zoom) ? elements : replaceElement(elements, next);
  };
}

export const selectTool: Tool = {
  id: "select",
  label: "Select",
  shortcut: "V",
  onPointerDown(event, context) {
    gesture = {
      start: event.world,
      dragging: false,
      selectedBefore: context.selectedIds,
      ...startAction(event, context),
    };
  },
  onPointerMove(event, context) {
    if (!gesture) return;
    const { x, y } = offsetFrom(gesture.start, event);
    gesture.dragging ||= Math.hypot(x, y) * event.zoom >= DRAG_THRESHOLD;
    if (gesture.dragging) context.setPreview(gesture.drag(event, context));
  },
  onPointerUp(event, context) {
    if (!gesture) return;
    const { dragging, drag, click } = gesture;
    gesture = null;
    if (!dragging) {
      click?.(context);
      return;
    }
    const next = drag(event, context);
    context.setMarquee(null);
    if (next) context.commitElements(next);
  },
  onCancel(context) {
    const selectedBefore = gesture?.selectedBefore;
    gesture = null;
    context.setPreview(null);
    context.setMarquee(null);
    if (selectedBefore) context.select(selectedBefore);
  },
  getCursor(event, context) {
    const target = findTarget(event, context);
    if (target.kind === "handle") return CURSORS[target.handle.id];
    return target.kind === "nothing" ? "default" : "move";
  },
};
