import {
  createText,
  hasFill,
  restyleElement,
  type ElementIdentity,
  type StyleChoices,
} from "./elements";
import {
  boundsOf,
  distanceToPath,
  firstCrossing,
  isInsideShape,
  outlineOf,
  reachWithin,
  type Rect,
} from "./geometry";
import {
  angleOf,
  outerBounds,
  reanchor,
  toLocal,
  toWorld,
  withAngle,
} from "./rotation";
import { bendOf, curveControl, endsOf, leanOf, routeOf } from "./route";
import type { FitText } from "./transform";
import type { Binding, DoodleElement, LineElement, TextElement, Vec } from "./types";

type Elements = readonly DoodleElement[];
type Ids = ReadonlySet<string>;

/** Space between an attached arrow and the shape it points at. */
const ARROW_GAP = 6;
/** An elbow leaves a shape at least this far from its corners, as a fraction of each side. */
const ELBOW_MARGIN = 0.1;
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
  { fontSize, font }: Pick<StyleChoices, "fontSize" | "font">,
): TextElement {
  const text = { ...createText(identity, container, fontSize), containerId: container.id };
  return restyleElement(text, { font });
}

/** Wraps the text to the shape and centers it there. It turns and is locked with the shape. */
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
  if (container.locked) next.locked = true;
  else delete next.locked;
  const turned = withAngle(next, angleOf(container));
  const keys = ["x", "y", "width", "height", "wrapWidth", "angle", "locked"] as const;
  return keys.every((key) => turned[key] === label[key]) ? label : turned;
}

/** Makes a shape taller if the text inside doesn't fit. */
export function growToFit(container: DoodleElement, label: TextElement): DoodleElement {
  const needed = (label.height + LABEL_PADDING * 2) / labelRoom(container);
  // A little slack, so that rounding never counts as a change.
  return needed > container.height + 0.01
    ? reanchor(container, { ...container, height: needed })
    : container;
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
 * any member of a group for the whole group. Locked elements are only ever selected by themselves.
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
  const unlocked = selected.filter(({ locked }) => !locked);
  return new Set((unlocked.length > 0 ? unlocked : selected).map(({ id }) => id));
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

// Locking

export function setLocked(elements: Elements, ids: Ids, locked: boolean): Elements {
  return elements.map((element) => {
    if (!ids.has(element.id) || Boolean(element.locked) === locked) return element;
    const next = { ...element };
    if (locked) next.locked = true;
    else delete next.locked;
    return next;
  });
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
  if (!target || isInsideShape(target.type, target, toLocal(target, otherEnd))) {
    return undefined;
  }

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

  const [start, end] = endsOf(arrow);
  const axis =
    routeOf(arrow) === "elbow"
      ? freeAxis(
          startTarget ? outerBounds(startTarget) : { ...start, width: 0, height: 0 },
          endTarget ? outerBounds(endTarget) : { ...end, width: 0, height: 0 },
        )
      : undefined;
  const margin = axis ? ELBOW_MARGIN : 0;
  const startAim = startTarget ? aimAt(startTarget, startBinding as Binding, margin) : start;
  const endAim = endTarget ? aimAt(endTarget, endBinding as Binding, margin) : end;
  const [startFrom, endFrom] = approaches(arrow, startAim, endAim, axis);
  // Without room for the gaps, the ends would pass each other and turn the arrow around.
  let nextStart = startAim;
  let nextEnd = endAim;
  for (const gap of [ARROW_GAP, 0]) {
    const a = startTarget ? stopAt(startTarget, startFrom, endAim, startAim, gap) : start;
    const b = endTarget ? stopAt(endTarget, endFrom, startAim, endAim, gap) : end;
    const alongX = (b.x - a.x) * (endAim.x - startAim.x);
    const alongY = (b.y - a.y) * (endAim.y - startAim.y);
    const along = axis ? { x: alongX, y: alongY }[axis] : alongX + alongY;
    if (along <= 0) continue;
    nextStart = a;
    nextEnd = b;
    break;
  }

  const next = { ...arrow };
  if (axis) next.axis = axis;
  else delete next.axis;
  // What it was attached to is gone, so that end stays where it was.
  if (!startTarget) delete next.startBinding;
  if (!endTarget) delete next.endBinding;
  const isReleased = (startBinding && !startTarget) || (endBinding && !endTarget);
  const moved = Math.max(distance(start, nextStart), distance(end, nextEnd));
  if (moved < 1e-6) return isReleased || next.axis !== arrow.axis ? next : arrow;

  const bounds = boundsOf([nextStart, nextEnd]);
  return { ...next, ...bounds, points: [minus(nextStart, bounds), minus(nextEnd, bounds)] };
}

/** The direction with the most free space between two boxes, which an elbow should cross. */
function freeAxis(a: Rect, b: Rect): "x" | "y" | undefined {
  const gapX = Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width));
  const gapY = Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height));
  if (Math.max(gapX, gapY) <= 0) return undefined;
  return gapX >= gapY ? "x" : "y";
}

/** The points from which a line comes toward its start and toward its end. */
function approaches(
  line: LineElement,
  start: Vec,
  end: Vec,
  axis: "x" | "y" | undefined,
): [Vec, Vec] {
  if (axis === "x") return [{ x: end.x, y: start.y }, { x: start.x, y: end.y }];
  if (axis === "y") return [{ x: start.x, y: end.y }, { x: end.x, y: start.y }];
  if (routeOf(line) !== "curved") return [end, start];
  const control = curveControl(start, end, bendOf(line), leanOf(line));
  return [control, control];
}

function aimAt(shape: DoodleElement, spot: Binding, margin: number): Vec {
  const inset = (share: number) => Math.min(1 - margin, Math.max(margin, share));
  return toWorld(shape, { x: shape.width * inset(spot.x), y: shape.height * inset(spot.y) });
}

/**
 * Where a line to a spot in the shape comes within `space` of the outline. It comes from `from`,
 * or from `otherEnd` if that is inside the shape, as with a tight curve.
 */
function stopAt(
  shape: DoodleElement,
  from: Vec,
  otherEnd: Vec,
  spot: Vec,
  space: number,
): Vec {
  const gap = space + (hasFill(shape.type) ? shape.strokeWidth / 2 : 0);
  const { width, height } = shape;
  // Moving the sides of a diamond out by the gap moves its corners out by more.
  const slant = (side: number) =>
    shape.type === "diamond" && side > 0 ? Math.hypot(width, height) / side : 1;
  const growX = gap * slant(height);
  const growY = gap * slant(width);
  const outer = {
    ...shape,
    x: shape.x - growX,
    y: shape.y - growY,
    width: width + growX * 2,
    height: height + growY * 2,
  };
  const origin = [from, otherEnd]
    .map((point) => toLocal(outer, point))
    .find((point) => !isInsideShape(shape.type, outer, point));
  if (!origin) return spot;
  const crossing = firstCrossing(origin, toLocal(outer, spot), outlineOf(shape.type, outer));
  return crossing ? toWorld(outer, crossing) : spot;
}

function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function minus(point: Vec, origin: Vec): Vec {
  return { x: point.x - origin.x, y: point.y - origin.y };
}
