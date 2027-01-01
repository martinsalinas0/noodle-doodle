import type { Rect } from "./geometry";
import { outerBounds } from "./rotation";
import { boundsOfElements, translateElements } from "./transform";
import type { DoodleElement } from "./types";

type Elements = readonly DoodleElement[];
type Ids = ReadonlySet<string>;
/** Something that moves as one: a single element or a whole group. */
type Unit = { ids: Set<string>; bounds: Rect };

export type Alignment = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** The things in a selection that can be lined up. Within a lone group, those are its members. */
export function getUnits(elements: Elements, ids: Ids): Unit[] {
  const chosen = elements.filter(
    (element) =>
      ids.has(element.id) &&
      // Attached arrows go wherever their shapes do.
      !(element.type === "arrow" && (element.startBinding ?? element.endBinding)),
  );
  const isOneGroup = new Set(chosen.map(({ id, groupId }) => groupId ?? id)).size === 1;
  const members = new Map<string, DoodleElement[]>();
  for (const element of chosen) {
    const key = isOneGroup ? element.id : (element.groupId ?? element.id);
    members.set(key, [...(members.get(key) ?? []), element]);
  }
  return [...members.values()].map((unit) => ({
    ids: new Set(unit.map(({ id }) => id)),
    bounds: unit.length === 1 ? outerBounds(unit[0] as DoodleElement) : boundsOfElements(unit),
  }));
}

/** Moves everything chosen to one edge, or the middle, of the box around it all. */
export function alignElements(elements: Elements, ids: Ids, alignment: Alignment): Elements {
  const units = getUnits(elements, ids);
  if (units.length < 2) return elements;
  const around = unionOf(units);
  const isAcross = alignment === "left" || alignment === "center" || alignment === "right";
  const share = { left: 0, top: 0, center: 0.5, middle: 0.5, right: 1, bottom: 1 }[alignment];
  return units.reduce((next, { ids: unitIds, bounds }) => {
    const delta = isAcross
      ? { x: around.x - bounds.x + (around.width - bounds.width) * share, y: 0 }
      : { x: 0, y: around.y - bounds.y + (around.height - bounds.height) * share };
    return translateElements(next, unitIds, delta);
  }, elements);
}

/** Makes the gaps between everything chosen the same. The outermost two stay where they are. */
export function spaceOut(elements: Elements, ids: Ids, axis: "x" | "y"): Elements {
  const size = axis === "x" ? "width" : "height";
  const middle = ({ bounds }: Unit) => bounds[axis] + bounds[size] / 2;
  const units = getUnits(elements, ids).sort((a, b) => middle(a) - middle(b));
  const first = units[0];
  const last = units.at(-1);
  if (!first || !last || units.length < 3) return elements;

  const start = first.bounds[axis];
  const end = last.bounds[axis] + last.bounds[size];
  const taken = units.reduce((total, { bounds }) => total + bounds[size], 0);
  const gap = (end - start - taken) / (units.length - 1);
  let position = start;
  return units.reduce((next, { ids: unitIds, bounds }) => {
    // The ends are exact already. Working them out again would only add rounding noise.
    const isEnd = unitIds === first.ids || unitIds === last.ids;
    const shift = isEnd ? 0 : position - bounds[axis];
    position += bounds[size] + gap;
    return translateElements(next, unitIds, axis === "x" ? { x: shift, y: 0 } : { x: 0, y: shift });
  }, elements);
}

function unionOf(units: readonly Unit[]): Rect {
  const left = Math.min(...units.map(({ bounds }) => bounds.x));
  const top = Math.min(...units.map(({ bounds }) => bounds.y));
  const right = Math.max(...units.map(({ bounds }) => bounds.x + bounds.width));
  const bottom = Math.max(...units.map(({ bounds }) => bounds.y + bounds.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}
