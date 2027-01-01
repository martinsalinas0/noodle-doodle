import {
  createId,
  createLine,
  createPen,
  restyleElement,
  styleOf,
  type StyleChoices,
} from "./elements";
import { boundsOf, type Rect } from "./geometry";
import {
  angleOf,
  centerOf,
  isLine,
  outerBounds,
  reanchor,
  rotatePoint,
  withAngle,
} from "./rotation";
import { bendHandleOf, bendOf, endsOf } from "./route";
import type { Binding, DoodleElement, LineElement, TextElement, Vec } from "./types";

type Elements = readonly DoodleElement[];
type Ids = ReadonlySet<string>;

export type ResizeHandleId = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export type EndpointHandleId = "start" | "end";
/** Recalculates the size of a text box from its text, font size, and chosen dimensions. */
export type FitText = (element: TextElement) => TextElement;

export type Handle = Vec & { id: ResizeHandleId | EndpointHandleId | "bend" | "rotate" };

/** Gap between an element and its selection outline, in screen pixels. */
export const SELECTION_PADDING = 8;
/** Space between the selection outline and the handle that turns it, in screen pixels. */
export const ROTATE_GAP = 22;
/** Sides shorter than this many screen pixels have no room for a middle handle. */
const MIN_SIDE_FOR_MIDDLE_HANDLE = 40;
/** Less for text, where the side handles matter most and one line isn't very tall. */
const MIN_SIDE_FOR_TEXT_HANDLE = 20;
/** Resizing stops here instead of at zero, since a flattened element can't be stretched back. */
const MIN_SIZE = 1;

/**
 * Like every edit here, returns the same array when nothing changes, so that a drag ending
 * where it began is not saved as an action.
 */
export function translateElements(elements: Elements, ids: Ids, delta: Vec): Elements {
  if (delta.x === 0 && delta.y === 0) return elements;
  return releaseArrows(elements, ids).map((element) =>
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
  change: Partial<StyleChoices>,
): Elements {
  const next = elements.map((element) =>
    ids.has(element.id) ? restyleElement(element, change) : element,
  );
  return next.every((element, index) => element === elements[index]) ? elements : next;
}

export function removeElements(elements: Elements, ids: Ids): Elements {
  return elements.filter(({ id }) => !ids.has(id));
}

/**
 * Copies of the chosen elements, shifted by `offset`, with new ids but the same sketch. Copies
 * are grouped with and attached to each other like the originals, but never to the originals.
 */
export function copyElements(elements: Elements, ids: Ids, offset: Vec): DoodleElement[] {
  const chosen = elements.filter(({ id }) => ids.has(id));
  const newIds = new Map(chosen.map(({ id }) => [id, createId()]));
  const newGroups = new Map<string, string>();
  const copyBinding = (binding: Binding | undefined): Binding | undefined => {
    const id = binding && newIds.get(binding.id);
    return id === undefined ? undefined : { ...binding, id } as Binding;
  };

  return chosen.map((element) => {
    const copy: DoodleElement = {
      ...element,
      id: newIds.get(element.id) as string,
      x: element.x + offset.x,
      y: element.y + offset.y,
    };
    delete copy.locked;
    if (element.groupId !== undefined) {
      const groupId = newGroups.get(element.groupId) ?? createId();
      newGroups.set(element.groupId, groupId);
      copy.groupId = groupId;
    }
    if (copy.type === "text" && copy.containerId !== undefined) {
      const containerId = newIds.get(copy.containerId);
      if (containerId === undefined) delete copy.containerId;
      else copy.containerId = containerId;
    }
    if (copy.type === "line" || copy.type === "arrow") {
      return withBindings(copy, copyBinding(copy.startBinding), copyBinding(copy.endBinding));
    }
    return copy;
  });
}

/** Leaves the fields out entirely when there is nothing to attach to. */
export function withBindings<T extends DoodleElement>(
  element: T,
  startBinding: Binding | undefined,
  endBinding: Binding | undefined,
): T {
  const next = { ...element, startBinding, endBinding };
  if (!startBinding) delete next.startBinding;
  if (!endBinding) delete next.endBinding;
  return next;
}

/** Detaches arrows that are being moved away from everything they are attached to. */
function releaseArrows(elements: Elements, ids: Ids): Elements {
  return elements.map((element) => {
    if (element.type !== "arrow" || !ids.has(element.id)) return element;
    const { startBinding, endBinding } = element;
    if (!startBinding && !endBinding) return element;
    const staysAttached = [startBinding, endBinding].some((end) => end && ids.has(end.id));
    return staysAttached ? element : withBindings(element, undefined, undefined);
  });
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
  if (isLine(element)) {
    const [start, end] = endsOf(element);
    const bend = bendHandleOf(element);
    return [
      { id: "start", ...start },
      { id: "end", ...end },
      ...(bend ? [{ id: "bend" as const, ...bend }] : []),
    ];
  }
  return turnHandles(
    getResizeHandles(
      element,
      zoom,
      element.type === "text" ? MIN_SIDE_FOR_TEXT_HANDLE : MIN_SIDE_FOR_MIDDLE_HANDLE,
    ),
    element,
  );
}

/** Everything that can be grabbed on a selection: what resizes it, and what turns it. */
export function getSelectionHandles(selected: Elements, zoom: number): Handle[] {
  const [only] = selected;
  if (!only || selected.some(({ locked }) => locked)) return [];
  if (selected.length === 1) {
    if (isLine(only)) return getHandles(only, zoom);
    return [...getHandles(only, zoom), ...turnHandles([rotateHandle(only, zoom)], only)];
  }
  const bounds = boundsOfElements(selected);
  return [...getResizeHandles(bounds, zoom), rotateHandle(bounds, zoom)];
}

function rotateHandle({ x, y, width }: Rect, zoom: number): Handle {
  return { id: "rotate", x: x + width / 2, y: y - (SELECTION_PADDING + ROTATE_GAP) / zoom };
}

function turnHandles(handles: Handle[], element: DoodleElement): Handle[] {
  const angle = angleOf(element);
  if (angle === 0) return handles;
  const center = centerOf(element);
  return handles.map((handle) => ({ ...handle, ...rotatePoint(handle, center, angle) }));
}

/** The handles around one element or a whole selection. */
export function getResizeHandles(
  { x, y, width, height }: Rect,
  zoom: number,
  minSideOnScreen = MIN_SIDE_FOR_MIDDLE_HANDLE,
): Handle[] {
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
  const minSide = minSideOnScreen / zoom;
  if (height > 0 && (width === 0 || width >= minSide)) {
    handles.push({ id: "n", x: middleX, y: top }, { id: "s", x: middleX, y: bottom });
  }
  if (width > 0 && (height === 0 || height >= minSide)) {
    handles.push({ id: "w", x: left, y: middleY }, { id: "e", x: right, y: middleY });
  }
  return handles;
}

/** The smallest rectangle around all of these elements, as they look. */
export function boundsOfElements(elements: Elements): Rect {
  return boundsOf(
    elements.map(outerBounds).flatMap(({ x, y, width, height }) => [
      { x, y },
      { x: x + width, y: y + height },
    ]),
  );
}

/** Drags one of an element's resize handles by `delta`, along its own sides if it is turned. */
export function resizeElement(
  element: DoodleElement,
  handle: ResizeHandleId,
  delta: Vec,
  keepRatio: boolean,
  fitText: FitText,
): DoodleElement {
  const angle = angleOf(element);
  if (angle !== 0) {
    const level = withAngle(element, 0);
    const along = rotatePoint(delta, { x: 0, y: 0 }, -angle);
    const resized = resizeElement(level, handle, along, keepRatio, fitText);
    return resized === level ? element : reanchor(element, withAngle(resized, angle));
  }
  if (element.type === "text") return resizeTextBox(element, handle, delta, fitText);
  const scaling = getScaling(element, handle, delta, keepRatio);
  return scaling ? scaleElement(element, scaling, fitText) : element;
}

/** Turns the chosen elements around one point, clockwise. */
export function rotateElements(
  elements: Elements,
  ids: Ids,
  center: Vec,
  angle: number,
): Elements {
  if (angle === 0) return elements;
  return releaseArrows(elements, ids).map((element) => {
    if (!ids.has(element.id)) return element;
    if (isLine(element)) {
      const [start, end] = endsOf(element);
      return replaceEnds(element, rotatePoint(start, center, angle), rotatePoint(end, center, angle));
    }
    const middle = centerOf(element);
    const moved = rotatePoint(middle, center, angle);
    return withAngle(
      { ...element, x: element.x + moved.x - middle.x, y: element.y + moved.y - middle.y },
      angleOf(element) + angle,
    );
  });
}

/**
 * Sets the size of a text box to hold its text. Text that isn't wrapped grows away from the side
 * it is aligned to.
 */
export function refitText(element: TextElement, fitText: FitText): TextElement {
  const next = fitText(element);
  const shift = (element.width - next.width) * alignShare(element);
  return reanchor(element, shift === 0 ? next : { ...next, x: next.x + shift });
}

/** How much of the free space beside a line of text goes on its left. */
export function alignShare(element: TextElement): number {
  return { left: 0, center: 0.5, right: 1 }[styleOf(element, "textAlign")];
}

/** Drags a handle of the box around several elements, stretching them all with it. */
export function resizeElements(
  elements: Elements,
  ids: Ids,
  handle: ResizeHandleId,
  delta: Vec,
  keepRatio: boolean,
  fitText: FitText,
): Elements {
  const bounds = boundsOfElements(elements.filter(({ id }) => ids.has(id)));
  const scaling = getScaling(bounds, handle, delta, keepRatio);
  if (!scaling) return elements;
  return releaseArrows(elements, ids).map((element) =>
    ids.has(element.id) ? scaleElement(element, scaling, fitText) : element,
  );
}

/**
 * Changes the size of the box, never of the letters. The opposite side stays put. The box can't
 * get narrower than about one letter, or too short for its text.
 */
function resizeTextBox(
  element: TextElement,
  handle: ResizeHandleId,
  delta: Vec,
  fitText: FitText,
): TextElement {
  const { x, y, width, height, fontSize } = element;
  const growX = handle.includes("w") ? -delta.x : handle.includes("e") ? delta.x : 0;
  const growY = handle.includes("n") ? -delta.y : handle.includes("s") ? delta.y : 0;
  if (growX === 0 && growY === 0) return element;

  const next = fitText({
    ...element,
    ...(growX !== 0 && { wrapWidth: Math.max(fontSize, width + growX) }),
    ...(growY !== 0 && { minHeight: Math.max(0, height + growY) }),
  });
  return {
    ...next,
    x: handle.includes("w") ? x + width - next.width : x,
    y: handle.includes("n") ? y + height - next.height : y,
  };
}

/** A stretch away from a fixed point. Negative scales mirror. */
type Scaling = { anchor: Vec; scaleX: number; scaleY: number };

/**
 * The stretch made by dragging a handle while the opposite side stays put, or null if it changes
 * nothing. Dragging past that side mirrors. `keepRatio` applies to corner handles only.
 */
function getScaling(
  { x, y, width, height }: Rect,
  handle: ResizeHandleId,
  delta: Vec,
  keepRatio: boolean,
): Scaling | null {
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

  if (keepRatio && handle.length === 2) {
    const scale = Math.max(Math.abs(scaleX), Math.abs(scaleY));
    scaleX = Math.sign(scaleX) * scale;
    scaleY = Math.sign(scaleY) * scale;
  }
  return scaleX === 1 && scaleY === 1 ? null : { anchor, scaleX, scaleY };
}

function scaleElement(
  element: DoodleElement,
  { anchor, scaleX, scaleY }: Scaling,
  fitText: FitText,
): DoodleElement {
  const angle = angleOf(element);
  if (angle !== 0) {
    // A turned box can't lean, so it is stretched along its own sides by about as much.
    const level = withAngle(element, 0);
    const center = centerOf(element);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const scaled = scaleElement(
      level,
      {
        anchor: center,
        scaleX: Math.sign(scaleX) * Math.hypot(cos * scaleX, sin * scaleY),
        scaleY: Math.sign(scaleY) * Math.hypot(sin * scaleX, cos * scaleY),
      },
      fitText,
    );
    const moved = {
      ...scaled,
      x: anchor.x + (center.x - anchor.x) * scaleX - scaled.width / 2,
      y: anchor.y + (center.y - anchor.y) * scaleY - scaled.height / 2,
    };
    return withAngle(moved, scaleX * scaleY < 0 ? -angle : angle);
  }
  const { x, y, width, height } = element;
  const place = (point: Vec): Vec => ({
    x: anchor.x + (point.x - anchor.x) * scaleX,
    y: anchor.y + (point.y - anchor.y) * scaleY,
  });
  const placePoint = <P extends Vec>(point: P): P => ({
    ...point,
    ...place({ x: x + point.x, y: y + point.y }),
  });

  switch (element.type) {
    case "pen":
      return createPen(element, element.points.map(placePoint));
    case "line":
    case "arrow": {
      const [start, end] = endsOf(element);
      const next = { ...element, ...createLine(element.type, element, place(start), place(end)) };
      // A mirrored curve bows out to the other side.
      if (element.route === "curved" && scaleX * scaleY < 0) next.bend = -bendOf(element);
      return next;
    }
    case "text": {
      // Keeps its letter size, and stays centered on the same spot, such as inside a shape.
      const { wrapWidth, minHeight, fontSize } = element;
      const next = fitText({
        ...element,
        ...(wrapWidth !== undefined && {
          wrapWidth: Math.max(fontSize, wrapWidth * Math.abs(scaleX)),
        }),
        ...(minHeight !== undefined && { minHeight: minHeight * Math.abs(scaleY) }),
      });
      const center = place({ x: x + width / 2, y: y + height / 2 });
      return { ...next, x: center.x - next.width / 2, y: center.y - next.height / 2 };
    }
    default:
      return { ...element, ...boundsOf([place({ x, y }), place({ x: x + width, y: y + height })]) };
  }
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
  if (!isLine(element)) return element;
  const [start, end] = endsOf(element);
  const [moving, other] = handle === "start" ? [start, end] : [end, start];
  const placed = place(other);
  if (placed.x === moving.x && placed.y === moving.y) return element;
  return handle === "start"
    ? replaceEnds(element, placed, end)
    : replaceEnds(element, start, placed);
}

function replaceEnds(line: LineElement, start: Vec, end: Vec): LineElement {
  const next = { ...line, ...createLine(line.type, line, start, end) };
  // If it is still attached, this is worked out again.
  delete next.axis;
  return next;
}
