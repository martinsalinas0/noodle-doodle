import { createText, hasFill, type ElementIdentity } from "./elements";
import {
  boundsOf,
  distanceToPath,
  firstCrossing,
  isInsideShape,
  outlineOf,
  reachWithin,
  rectHasPoint,
  type Rect,
} from "./geometry";
import type { FitText } from "./transform";
import type { Binding, DoodleElement, LineElement, TextElement, Vec } from "./types";

type Elements = readonly DoodleElement[];
type Ids = ReadonlySet<string>;

/** Space between an attached arrow and the shape it points at. */
const ARROW_GAP = 6;
/** Space between the outline of a shape and the text inside it. */
const LABEL_PADDING = 8;
/** How much of its width and height a shape has free for text in its middle. */
const LABEL_ROOM = { rectangle: 1, ellipse: Math.SQRT1_2, diamond: 0.5 };

/**
 * Brings everything that depends on another element up to date: text inside shapes, arrows
 * attached to shapes, and groups. Runs after every change. Returns the same array if nothing
 * had to change.
 */
export function syncElements(elements: Elements, fitText: FitText): Elements {
  const byId = new Map<string, DoodleElement>();
  const groupSizes = new Map<string, number>();
  let hasLinks = false;
  for (const element of elements) {
    byId.set(element.id, element);
    const { groupId } = element;
    if (groupId !== undefined) groupSizes.set(groupId, (groupSizes.get(groupId) ?? 0) + 1);
    hasLinks ||=
      groupId !== undefined ||
      (element.type === "text" && element.containerId !== undefined) ||
      (element.type === "arrow" && Boolean(element.startBinding ?? element.endBinding));
  }
  if (!hasLinks) return elements;

  const next: DoodleElement[] = [];
  for (const element of elements) {
    let synced: DoodleElement = element;
    if (element.type === "text" && element.containerId !== undefined) {
      const container = byId.get(element.containerId);
      // Text inside a shape is deleted along with it.
      if (!container) continue;
      synced = layoutLabel(element, container, fitText);
    } else if (element.type === "arrow") {
      synced = attachArrow(element, byId);
    }
    if (synced.groupId !== undefined && groupSizes.get(synced.groupId) === 1) {
      synced = withoutGroup(synced);
    }
    next.push(synced);
  }
  const isSame =
    next.length === elements.length && next.every((element, index) => element === elements[index]);
  return isSame ? elements : next;
}

// Text inside shapes

/** The text inside a shape, if it has any. */
export function findLabel(elements: Elements, containerId: string): TextElement | undefined {
  return elements.find(
    (element): element is TextElement =>
      element.type === "text" && element.containerId === containerId,
  );
}

export function createLabel(
  identity: ElementIdentity,
  container: DoodleElement,
  fontSize: number,
): TextElement {
  return { ...createText(identity, container, fontSize), containerId: container.id };
}

/** Wraps the text to the shape and centers it there. */
export function layoutLabel(
  label: TextElement,
  container: DoodleElement,
  fitText: FitText,
): TextElement {
  const room = container.width * labelRoom(container) - LABEL_PADDING * 2;
  const wrapWidth = Math.max(label.fontSize, room);
  const next = fitText({ ...label, wrapWidth });
  next.x = container.x + (container.width - next.width) / 2;
  next.y = container.y + (container.height - next.height) / 2;
  const keys = ["x", "y", "width", "height", "wrapWidth"] as const;
  return keys.every((key) => next[key] === label[key]) ? label : next;
}

/** Makes a shape taller if the text inside doesn't fit. */
export function growToFit(container: DoodleElement, label: TextElement): DoodleElement {
  const needed = (label.height + LABEL_PADDING * 2) / labelRoom(container);
  // A little slack, so that rounding never counts as a change.
  return needed > container.height + 0.01 ? { ...container, height: needed } : container;
}

function labelRoom({ type }: DoodleElement): number {
  return type === "ellipse" || type === "diamond" ? LABEL_ROOM[type] : LABEL_ROOM.rectangle;
}

/** The topmost shape around `point` that could have text inside. */
export function findContainerAt(elements: Elements, point: Vec): DoodleElement | undefined {
  return elements.findLast(
    (element) => hasFill(element.type) && isInsideShape(element.type, element, toLocal(element, point)),
  );
}

// Selecting

/**
 * The ids to select when asked to select `ids`. Text inside a shape stands for the shape, and
 * any member of a group for the whole group.
 */
export function expandSelection(elements: Elements, ids: Iterable<string>): Set<string> {
  const wanted = new Set(ids);
  if (wanted.size === 0) return wanted;
  for (const element of elements) {
    if (element.type === "text" && element.containerId !== undefined && wanted.has(element.id)) {
      wanted.add(element.containerId);
    }
  }
  const groups = new Set<string>();
  for (const { id, groupId } of elements) {
    if (groupId !== undefined && wanted.has(id)) groups.add(groupId);
  }
  const selected = elements.filter(
    ({ id, groupId, ...element }) =>
      (wanted.has(id) || (groupId !== undefined && groups.has(groupId))) &&
      !("containerId" in element),
  );
  return new Set(selected.map(({ id }) => id));
}

/** Adds the text inside the chosen shapes, for edits that have to include it. */
export function withLabels(elements: Elements, ids: Ids): Set<string> {
  const result = new Set(ids);
  for (const element of elements) {
    if (element.type === "text" && element.containerId !== undefined && ids.has(element.containerId)) {
      result.add(element.id);
    }
  }
  return result;
}

// Groups

/** The group that all of these elements form, if they do. */
export function sharedGroup(selected: Elements): string | undefined {
  const groupId = selected[0]?.groupId;
  return selected.every((element) => element.groupId === groupId) ? groupId : undefined;
}

/** Puts the elements in one group, taking them out of any other. */
export function groupElements(elements: Elements, ids: Ids, groupId: string): Elements {
  return elements.map((element) => (ids.has(element.id) ? { ...element, groupId } : element));
}

export function ungroupElements(elements: Elements, ids: Ids): Elements {
  return elements.map((element) =>
    ids.has(element.id) && element.groupId !== undefined ? withoutGroup(element) : element,
  );
}

function withoutGroup(element: DoodleElement): DoodleElement {
  const next = { ...element };
  delete next.groupId;
  return next;
}

// Arrows

/** Whether arrows can attach to this. Text inside a shape leaves that to the shape. */
export function canHoldArrows(element: DoodleElement): boolean {
  if (element.type === "text") return element.containerId === undefined;
  return hasFill(element.type) || element.type === "image";
}

/**
 * What the end of an arrow would attach to at `point`: the topmost element with its outline
 * within `reach`. The inside counts too if there is something in it. Otherwise an arrow couldn't
 * point at something within a large empty frame.
 */
export function findBinding(
  elements: Elements,
  point: Vec,
  otherEnd: Vec,
  reach: number,
): Binding | undefined {
  const labeled = new Set(
    elements.map((element) => (element.type === "text" ? element.containerId : undefined)),
  );
  const target = elements.findLast((element) => {
    if (!canHoldArrows(element)) return false;
    const local = toLocal(element, point);
    const isSolid = !hasFill(element.type) || element.fillColor !== null || labeled.has(element.id);
    const isInside = isInsideShape(element.type, element, local);
    return (isSolid && isInside) || distanceToPath(local, outlineOf(element.type, element)) <= reach;
  });
  // An arrow that starts inside a shape is about something else in there.
  if (!target || isInsideShape(target.type, target, toLocal(target, otherEnd))) return undefined;

  // Pulls spots just outside the outline back onto it, so that the arrow always aims at the shape.
  const { width, height } = target;
  const local = toLocal(target, point);
  const scale = 1 / Math.max(1, reachWithin(target.type, target, local) * 1.001);
  const spot = (value: number, size: number) =>
    size === 0 ? 0.5 : Math.min(1, Math.max(0, 0.5 + (value / size - 0.5) * scale));
  return { id: target.id, x: spot(local.x, width), y: spot(local.y, height) };
}

/** Moves the attached ends of an arrow to where they belong. */
export function attachArrow<T extends LineElement>(
  arrow: T,
  byId: ReadonlyMap<string, DoodleElement>,
): T {
  const { startBinding, endBinding } = arrow;
  const startTarget = startBinding && byId.get(startBinding.id);
  const endTarget = endBinding && byId.get(endBinding.id);
  if (!startBinding && !endBinding) return arrow;

  const [start, end] = arrow.points.map(({ x, y }) => ({ x: arrow.x + x, y: arrow.y + y })) as [
    Vec,
    Vec,
  ];
  const startAim = startTarget ? aimAt(startTarget, startBinding as Binding) : start;
  const endAim = endTarget ? aimAt(endTarget, endBinding as Binding) : end;
  // Without room for the gaps, the ends would pass each other and turn the arrow around.
  let nextStart = startAim;
  let nextEnd = endAim;
  for (const gap of [ARROW_GAP, 0]) {
    const a = startTarget ? stopAt(startTarget, endAim, startAim, gap) : start;
    const b = endTarget ? stopAt(endTarget, startAim, endAim, gap) : end;
    const along = (b.x - a.x) * (endAim.x - startAim.x) + (b.y - a.y) * (endAim.y - startAim.y);
    if (along <= 0) continue;
    nextStart = a;
    nextEnd = b;
    break;
  }

  const next = { ...arrow };
  // What it was attached to is gone, so that end stays where it was.
  if (!startTarget) delete next.startBinding;
  if (!endTarget) delete next.endBinding;
  const isReleased = (startBinding && !startTarget) || (endBinding && !endTarget);
  const moved = Math.max(distance(start, nextStart), distance(end, nextEnd));
  if (moved < 1e-6) return isReleased ? next : arrow;

  const bounds = boundsOf([nextStart, nextEnd]);
  return { ...next, ...bounds, points: [toLocal(bounds, nextStart), toLocal(bounds, nextEnd)] };
}

function aimAt({ x, y, width, height }: Rect, spot: Binding): Vec {
  return { x: x + width * spot.x, y: y + height * spot.y };
}

/** Where a line from `from` to a spot in the shape comes within `space` of the outline. */
function stopAt(shape: DoodleElement, from: Vec, spot: Vec, space: number): Vec {
  const gap = space + (hasFill(shape.type) ? shape.strokeWidth / 2 : 0);
  const { width, height } = shape;
  // Moving the sides of a diamond out by the gap moves its corners out by more.
  const slant = (side: number) =>
    shape.type === "diamond" && side > 0 ? Math.hypot(width, height) / side : 1;
  const growX = gap * slant(height);
  const growY = gap * slant(width);
  const outer: Rect = {
    x: shape.x - growX,
    y: shape.y - growY,
    width: width + growX * 2,
    height: height + growY * 2,
  };
  const isOverlapping = rectHasPoint(outer, from) && isInsideShape(shape.type, outer, toLocal(outer, from));
  if (isOverlapping) return spot;
  const crossing = firstCrossing(toLocal(outer, from), toLocal(outer, spot), outlineOf(shape.type, outer));
  return crossing ? { x: outer.x + crossing.x, y: outer.y + crossing.y } : spot;
}

function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function toLocal(origin: Vec, { x, y }: Vec): Vec {
  return { x: x - origin.x, y: y - origin.y };
}
