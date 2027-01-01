import { createId, createLine, createPen, restyleElement, type ElementStyle } from "./elements";
import { boundsOf, type Rect } from "./geometry";
import type { DoodleElement, Vec } from "./types";

type Elements = readonly DoodleElement[];
type Ids = ReadonlySet<string>;

export type ResizeHandleId = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export type EndpointHandleId = "start" | "end";
export type Handle = Vec & { id: ResizeHandleId | EndpointHandleId };

/** Gap between an element and its selection outline, in screen pixels. */
export const SELECTION_PADDING = 8;
/** Sides shorter than this many screen pixels have no room for a middle handle. */
const MIN_SIDE_FOR_MIDDLE_HANDLE = 40;
/** Resizing stops here instead of at zero, since a flattened element can't be stretched back. */
const MIN_SIZE = 1;
const MIN_FONT_SIZE = 4;

/**
 * Like every edit here, returns the same array when nothing changes, so that a drag ending
 * where it began is not saved as an action.
 */
export function translateElements(elements: Elements, ids: Ids, delta: Vec): Elements {
  if (delta.x === 0 && delta.y === 0) return elements;
  return elements.map((element) =>
    ids.has(element.id)
      ? { ...element, x: element.x + delta.x, y: element.y + delta.y }
      : element,
  );
}

export function replaceElement(elements: Elements, next: DoodleElement): Elements {
  if (elements.includes(next)) return elements;
  return elements.map((element) => (element.id === next.id ? next : element));
}

export function restyleElements(
  elements: Elements,
  ids: Ids,
  change: Partial<ElementStyle>,
): Elements {
  const next = elements.map((element) =>
    ids.has(element.id) ? restyleElement(element, change) : element,
  );
  return next.every((element, index) => element === elements[index]) ? elements : next;
}

export function removeElements(elements: Elements, ids: Ids): Elements {
  return elements.filter(({ id }) => !ids.has(id));
}

/** Copies of the chosen elements, shifted by `offset`, with new ids but the same sketch. */
export function copyElements(elements: Elements, ids: Ids, offset: number): DoodleElement[] {
  return elements
    .filter(({ id }) => ids.has(id))
    .map((element) => ({
      ...element,
      id: createId(),
      x: element.x + offset,
      y: element.y + offset,
    }));
}

/** Moves the chosen elements to one end of the stack, keeping their order among themselves. */
export function reorderElements(elements: Elements, ids: Ids, to: "front" | "back"): Elements {
  const chosen = elements.filter(({ id }) => ids.has(id));
  const others = removeElements(elements, ids);
  const next = to === "front" ? [...others, ...chosen] : [...chosen, ...others];
  return next.every((element, index) => element === elements[index]) ? elements : next;
}

/** The handles of a selected element, in world coordinates. */
export function getHandles(element: DoodleElement, zoom: number): Handle[] {
  const { type, x, y, width, height } = element;
  if (type === "line" || type === "arrow") {
    const [start, end] = element.points;
    return [
      { id: "start", x: x + start.x, y: y + start.y },
      { id: "end", x: x + end.x, y: y + end.y },
    ];
  }

  const gap = SELECTION_PADDING / zoom;
  const left = x - gap;
  const right = x + width + gap;
  const top = y - gap;
  const bottom = y + height + gap;
  const middleX = x + width / 2;
  const middleY = y + height / 2;
  const handles: Handle[] = [];

  // A perfectly flat pen stroke can only be stretched along its length.
  if (width > 0 && height > 0) {
    handles.push(
      { id: "nw", x: left, y: top },
      { id: "ne", x: right, y: top },
      { id: "se", x: right, y: bottom },
      { id: "sw", x: left, y: bottom },
    );
  }
  // Text always keeps its proportions, so stretching one side makes no sense.
  if (type === "text") return handles;

  const minSide = MIN_SIDE_FOR_MIDDLE_HANDLE / zoom;
  if (height > 0 && (width === 0 || width >= minSide)) {
    handles.push({ id: "n", x: middleX, y: top }, { id: "s", x: middleX, y: bottom });
  }
  if (width > 0 && (height === 0 || height >= minSide)) {
    handles.push({ id: "w", x: left, y: middleY }, { id: "e", x: right, y: middleY });
  }
  return handles;
}

/**
 * Drags a resize handle by `delta` while the opposite side stays put. Dragging past that side
 * mirrors the element, except that text stays readable. `keepRatio` applies to corner handles
 * only, and text always keeps its proportions.
 */
export function resizeElement(
  element: DoodleElement,
  handle: ResizeHandleId,
  delta: Vec,
  keepRatio: boolean,
): DoodleElement {
  const { x, y, width, height } = element;
  const anchor = {
    x: handle.includes("w") ? x + width : x,
    y: handle.includes("n") ? y + height : y,
  };
  let scaleX = 1;
  let scaleY = 1;
  if (handle.includes("w")) scaleX = dragScale(width, -delta.x);
  if (handle.includes("e")) scaleX = dragScale(width, delta.x);
  if (handle.includes("n")) scaleY = dragScale(height, -delta.y);
  if (handle.includes("s")) scaleY = dragScale(height, delta.y);

  const isText = element.type === "text";
  if ((keepRatio || isText) && handle.length === 2) {
    const smallest = isText ? MIN_FONT_SIZE / element.fontSize : 0;
    const scale = Math.max(Math.abs(scaleX), Math.abs(scaleY), smallest);
    scaleX = Math.sign(scaleX) * scale;
    scaleY = Math.sign(scaleY) * scale;
  }

  if (scaleX === 1 && scaleY === 1) return element;

  const place = (point: Vec): Vec => ({
    x: anchor.x + (point.x - anchor.x) * scaleX,
    y: anchor.y + (point.y - anchor.y) * scaleY,
  });

  if (element.type === "pen") {
    const points = element.points.map((point) => ({
      ...point,
      ...place({ x: x + point.x, y: y + point.y }),
    }));
    return createPen(element, points);
  }
  const bounds: Rect = boundsOf([place({ x, y }), place({ x: x + width, y: y + height })]);
  if (element.type === "text") {
    return { ...element, ...bounds, fontSize: element.fontSize * Math.abs(scaleX) };
  }
  return { ...element, ...bounds };
}

/** How much a side is scaled when one end moves outward by `growth`. Negative once flipped. */
function dragScale(size: number, growth: number): number {
  if (size === 0) return 1;
  const next = size + growth;
  const smallest = Math.min(MIN_SIZE, size);
  if (Math.abs(next) >= smallest) return next / size;
  return (next < 0 ? -smallest : smallest) / size;
}

/** Moves one end of a line or arrow to a world position. Other elements are unchanged. */
export function moveEndpoint(
  element: DoodleElement,
  handle: EndpointHandleId,
  place: (otherEnd: Vec) => Vec,
): DoodleElement {
  if (element.type !== "line" && element.type !== "arrow") return element;
  const [start, end] = element.points.map((point) => ({
    x: element.x + point.x,
    y: element.y + point.y,
  })) as [Vec, Vec];
  const [moving, other] = handle === "start" ? [start, end] : [end, start];
  const placed = place(other);
  if (placed.x === moving.x && placed.y === moving.y) return element;
  return handle === "start"
    ? createLine(element.type, element, placed, end)
    : createLine(element.type, element, start, placed);
}
