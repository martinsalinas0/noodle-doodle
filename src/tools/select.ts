import {
  createLabel,
  expandSelection,
  findBinding,
  findContainerAt,
  findLabel,
} from "../core/attachments";
import { createIdentity, hasFill, isAccidental } from "../core/elements";
import {
  boundsOf,
  constrainTo45Degrees,
  rectContains,
  rectHasPoint,
  rectsOverlap,
  type Rect,
} from "../core/geometry";
import { angleOf, centerOf, isLine, outerBounds, toLocal } from "../core/rotation";
import { bendTo, endsOf } from "../core/route";
import { findElementAt } from "../core/hitTest";
import { canAlign, snapMove, snapResize } from "../core/snap";
import {
  boundsOfElements,
  getSelectionHandles,
  moveEndpoint,
  replaceElement,
  resizeElement,
  resizeElements,
  rotateElements,
  translateElements,
  withBindings,
  type Handle,
} from "../core/transform";
import type { DoodleElement, TextElement, Vec } from "../core/types";
import { ATTACH_REACH, HIT_TOLERANCE, SNAP_REACH } from "./reach";
import type { Tool, ToolContext, ToolEvent } from "./types";

// All in screen pixels, so they feel the same at any zoom.
const DRAG_THRESHOLD = 3;
const HANDLE_REACH = { fine: 8, coarse: 14 };

/** With Shift, turning stops at every multiple of this. */
const TURN_STEP = Math.PI / 12;
/** Without it, things still settle when they are nearly level. */
const LEVEL_REACH = Math.PI / 60;

/** In the order that an edge needs them as it turns clockwise, an eighth of a turn apart. */
const RESIZE_CURSORS = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"] as const;
const EIGHTHS: Partial<Record<Handle["id"], number>> = {
  e: 0, w: 0, se: 1, nw: 1, s: 2, n: 2, sw: 3, ne: 3,
};

function handleCursor(handle: Handle, [only, ...others]: Elements): string {
  const eighths = EIGHTHS[handle.id];
  if (eighths === undefined) return handle.id === "rotate" ? "grab" : "pointer";
  const angle = only && others.length === 0 ? angleOf(only) : 0;
  const turned = eighths + Math.round(angle / (Math.PI / 4));
  return RESIZE_CURSORS[((turned % 4) + 4) % 4] as string;
}

type Elements = readonly DoodleElement[];
type Action = {
  /** Runs when the pointer is released without having moved. */
  click?: (context: ToolContext) => void;
  /** Returns the edited board, or null if this drag doesn't change any elements. */
  drag: (event: ToolEvent, context: ToolContext) => Elements | null;
};
type Gesture = Action & { start: Vec; dragging: boolean; selectedBefore: ReadonlySet<string> };
type Target =
  | { kind: "handle"; selected: Elements; handle: Handle }
  | { kind: "element"; element: DoodleElement }
  | { kind: "insideSelection" }
  /** Perhaps on something locked, which a click selects so that it can be unlocked. */
  | { kind: "nothing"; locked: DoodleElement | undefined };

let gesture: Gesture | null = null;

function findTarget(event: ToolEvent, { elements, selectedIds }: ToolContext): Target {
  const { world, zoom } = event;
  const precision = event.coarse ? "coarse" : "fine";
  const selected = elements.filter(({ id }) => selectedIds.has(id));

  const handles = getSelectionHandles(selected, zoom);
  const handle = findHandleAt(handles, world, HANDLE_REACH[precision] / zoom);
  if (handle) return { kind: "handle", selected, handle };

  const tolerance = HIT_TOLERANCE[precision] / zoom;
  const element = findElementAt(elements.filter(isUnlocked), world, tolerance);
  if (element) return { kind: "element", element };

  // Lets you grab a hollow shape by its middle once it is selected.
  const isInside = selected.some(
    (candidate) =>
      !isLine(candidate) &&
      isUnlocked(candidate) &&
      rectHasPoint({ ...candidate, x: 0, y: 0 }, toLocal(candidate, world)),
  );
  if (isInside) return { kind: "insideSelection" };
  return { kind: "nothing", locked: findElementAt(elements, world, tolerance) };
}

/** Locked things can be drawn and selected over as if they were part of the paper. */
function isUnlocked({ locked }: DoodleElement): boolean {
  return !locked;
}

function findHandleAt(handles: Handle[], { x, y }: Vec, reach: number): Handle | undefined {
  const distance = (handle: Handle) => Math.max(Math.abs(handle.x - x), Math.abs(handle.y - y));
  return handles
    .filter((handle) => distance(handle) <= reach)
    .sort((a, b) => distance(a) - distance(b))[0];
}

/** Text inside a shape is selected through its shape. */
function isLabel(element: DoodleElement): boolean {
  return element.type === "text" && element.containerId !== undefined;
}

function offsetFrom(start: Vec, { world }: ToolEvent): Vec {
  return { x: world.x - start.x, y: world.y - start.y };
}

function startAction(event: ToolEvent, context: ToolContext): Action {
  const target = findTarget(event, context);
  const { selectedIds, select } = context;
  const start = event.world;

  const moveSelection: Action["drag"] = (next, moveContext) => {
    const { elements, selectedIds: ids, setHints } = moveContext;
    const offset = offsetFrom(start, next);
    const moving = elements.filter(({ id }) => ids.has(id));
    const { delta, guides } =
      next.free || !moving.some(canAlign)
        ? { delta: offset, guides: [] }
        : snapMove(
            boundsOfElements(moving),
            getAlignable(moveContext),
            offset,
            SNAP_REACH / next.zoom,
          );
    setHints({ targetIds: [], guides });
    return translateElements(elements, ids, delta);
  };
  const clearSelection = () => {
    if (!event.shift) select([]);
  };

  switch (target.kind) {
    case "handle": {
      const { selected, handle } = target;
      const [only] = selected;
      const drag = dragHandle(selected, handle, start);
      // The first click may have put a handle right under the second one.
      if (only?.type === "text" && selected.length === 1 && event.isDoubleClick) {
        return { drag, click: () => context.editText(only) };
      }
      return { drag };
    }

    case "element": {
      // All of its group, or the shape it is the text of.
      const unit = expandSelection(context.elements, [target.element.id]);
      if (![...unit].every((id) => selectedIds.has(id))) {
        select(event.shift ? [...selectedIds, ...unit] : unit);
        return { drag: moveSelection };
      }
      // It may be the start of dragging the whole selection, so wait for the release.
      return {
        drag: moveSelection,
        click: () =>
          select(event.shift ? [...selectedIds].filter((id) => !unit.has(id)) : unit),
      };
    }

    case "insideSelection":
      return { drag: moveSelection, click: clearSelection };

    case "nothing": {
      const kept = event.shift ? [...selectedIds] : [];
      const { locked } = target;
      return {
        click: locked && !event.shift ? () => select([locked.id]) : clearSelection,
        drag(next, { elements, setMarquee }) {
          const marquee: Rect = boundsOf([start, next.world]);
          const enclosed = elements.filter(
            (element) =>
              !isLabel(element) &&
              isUnlocked(element) &&
              rectContains(marquee, outerBounds(element)),
          );
          setMarquee(marquee);
          select([...kept, ...enclosed.map(({ id }) => id)]);
          return null;
        },
      };
    }
  }
}

/** What can be lined up with: everything in view that isn't moving too. */
function getAlignable({ elements, selectedIds, getView }: ToolContext): Rect[] {
  const view = getView();
  return elements
    .filter((element) => canAlign(element) && !selectedIds.has(element.id))
    .map(outerBounds)
    .filter((bounds) => rectsOverlap(view, bounds));
}

/** The text to edit after a double-click, which may be new text for the shape that was hit. */
function findEditableText(event: ToolEvent, context: ToolContext): TextElement | undefined {
  const { style } = context;
  const elements = context.elements.filter(isUnlocked);
  const tolerance = HIT_TOLERANCE[event.coarse ? "coarse" : "fine"] / event.zoom;
  const hit = findElementAt(elements, event.world, tolerance);
  if (hit?.type === "text") return hit;
  if (hit && !hasFill(hit.type)) return undefined;
  const container = hit ?? findContainerAt(elements, event.world);
  if (!container) return undefined;
  return (
    findLabel(elements, container.id) ??
    createLabel(createIdentity(style), container, style)
  );
}

function dragHandle(selected: Elements, handle: Handle, start: Vec): Action["drag"] {
  return (event, context) => {
    const { elements, selectedIds, fitText, setHints } = context;
    const offset = offsetFrom(start, event);
    const [element] = selected;
    if (!element) return elements;
    const isSingle = selected.length === 1;
    if (handle.id === "rotate") {
      const center = centerOf(isSingle ? element : boundsOfElements(selected));
      const angle = turnBetween(center, start, event, isSingle ? angleOf(element) : 0);
      return rotateElements(elements, selectedIds, center, angle);
    }
    if (handle.id === "bend") {
      if (!isLine(element)) return elements;
      const spot = { x: handle.x + offset.x, y: handle.y + offset.y };
      return replaceElement(elements, bendTo(element, spot));
    }
    if (handle.id !== "start" && handle.id !== "end") {
      // Pictures look wrong when stretched, so there Shift does the opposite.
      const keepRatio = event.shift !== (isSingle && element.type === "image");
      const isFree = event.free || (keepRatio && handle.id.length === 2);
      const { delta, guides } =
        // Turned sides have nothing level to line up with.
        isFree || !selected.some(canAlign) || (isSingle && angleOf(element) !== 0)
          ? { delta: offset, guides: [] }
          : snapResize(
              boundsOfElements(selected),
              getAlignable(context),
              handle.id,
              offset,
              SNAP_REACH / event.zoom,
            );
      setHints({ targetIds: [], guides });
      return isSingle
        ? replaceElement(elements, resizeElement(element, handle.id, delta, keepRatio, fitText))
        : resizeElements(elements, selectedIds, handle.id, delta, keepRatio, fitText);
    }
    const end = { x: handle.x + offset.x, y: handle.y + offset.y };
    const next = moveEndpoint(element, handle.id, (otherEnd) =>
      event.shift ? constrainTo45Degrees(otherEnd, end) : end,
    );
    // Bringing both ends together would leave a line too short to see or grab.
    if (isAccidental(next, event.zoom)) return elements;
    return replaceElement(elements, attachEndpoint(next, handle.id, event, context));
  };
}

/** How much to turn by when the handle is dragged from `start`, given the angle before. */
function turnBetween(center: Vec, start: Vec, event: ToolEvent, before: number): number {
  const direction = ({ x, y }: Vec) => Math.atan2(y - center.y, x - center.x);
  const turned = before + direction(event.world) - direction(start);
  const step = event.shift ? TURN_STEP : Math.PI / 2;
  const settled = Math.round(turned / step) * step;
  const settles = event.shift || (!event.free && Math.abs(turned - settled) < LEVEL_REACH);
  return (settles ? settled : turned) - before;
}

/** Attaches the dragged end of an arrow to what it touches, and points that out. */
function attachEndpoint(
  arrow: DoodleElement,
  handle: "start" | "end",
  event: ToolEvent,
  { elements, setHints }: ToolContext,
): DoodleElement {
  if (arrow.type !== "arrow") return arrow;
  const [start, end] = endsOf(arrow);
  const [dragged, other] = handle === "start" ? [start, end] : [end, start];
  const otherBinding = handle === "start" ? arrow.endBinding : arrow.startBinding;
  const found = event.free
    ? undefined
    : findBinding(elements, dragged, other, ATTACH_REACH / event.zoom);
  // Both ends on one shape would leave nothing between them.
  const binding = found?.id === otherBinding?.id ? undefined : found;
  setHints({ targetIds: binding ? [binding.id] : [], guides: [] });
  return handle === "start"
    ? withBindings(arrow, binding, otherBinding)
    : withBindings(arrow, otherBinding, binding);
}

export const selectTool: Tool = {
  id: "select",
  label: "Select",
  shortcut: "V",
  onPointerDown(event, context) {
    const isOnHandle = findTarget(event, context).kind === "handle";
    const text =
      event.isDoubleClick && !event.shift && !isOnHandle
        ? findEditableText(event, context)
        : undefined;
    const action = startAction(event, context);
    gesture = {
      start: event.world,
      dragging: false,
      selectedBefore: context.selectedIds,
      ...action,
      click: text ? (next) => next.editText(text) : action.click,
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
    if (target.kind === "handle") return handleCursor(target.handle, target.selected);
    return target.kind === "nothing" ? "default" : "move";
  },
};
