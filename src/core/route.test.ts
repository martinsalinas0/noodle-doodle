import { describe, expect, it } from "vitest";
import { attachArrow } from "./attachments";
import { createBox, createIdentity, createLine, DEFAULT_STYLE, restyleElement } from "./elements";
import { hitsElement } from "./hitTest";
import { headOf, outerBounds, toLocal, withAngle } from "./rotation";
import { bendHandleOf, bendTo, endsOf, routePath } from "./route";
import { getHandles, rotateElements, withBindings } from "./transform";
import type { DoodleElement, LineElement } from "./types";

const identity = createIdentity(DEFAULT_STYLE);
const straight = createLine("arrow", identity, { x: 100, y: 100 }, { x: 300, y: 200 });
const curved = restyleElement(straight, { route: "curved" });
const elbow = restyleElement(straight, { route: "elbow" });

describe("routes", () => {
  it("leaves straight lines exactly as they were", () => {
    expect(routePath(straight)).toEqual(straight.points);
    expect(getHandles(straight, 1)).toHaveLength(2);
    expect(restyleElement(curved, { route: "straight" })).toEqual(straight);
  });

  it("starts and ends at the ends, whichever way it goes", () => {
    for (const line of [curved, elbow, { ...elbow, bend: 0 }, { ...elbow, bend: 1 }]) {
      const path = routePath(line);
      expect(path[0]).toEqual(line.points[0]);
      expect(path.at(-1)).toEqual(line.points[1]);
    }
  });

  it("turns only at right angles", () => {
    for (const axis of [undefined, "x", "y"] as const) {
      const path = routePath({ ...elbow, axis });
      path.slice(1).forEach((point, index) => {
        const last = path[index]!;
        expect(Math.min(Math.abs(point.x - last.x), Math.abs(point.y - last.y))).toBe(0);
      });
    }
  });

  it("follows the handle as it is dragged", () => {
    const handle = bendHandleOf(bendTo(curved, { x: 180, y: 190 }))!;
    // Only the part of the move that is square to the line counts.
    expect((handle.x - 200) * 200 + (handle.y - 150) * 100).toBeCloseTo(0);
    const { x, y } = bendHandleOf(bendTo(curved, handle))!;
    expect(x).toBeCloseTo(handle.x);
    expect(y).toBeCloseTo(handle.y);
    expect(bendHandleOf(bendTo(elbow, { x: 250, y: 0 }))!.x).toBeCloseTo(250);
    expect(bendTo(elbow, { x: 999, y: 0 }).bend).toBe(1);
  });

  it("is hit and measured along the bend", () => {
    const big = bendTo(curved, { x: 100, y: 350 });
    const top = bendHandleOf(big)!;
    expect(hitsElement(big, top, 3)).toBe(true);
    expect(hitsElement(big, { x: 200, y: 150 }, 3)).toBe(false);
    const { y, height } = outerBounds(big);
    expect(y + height).toBeGreaterThan(210);
    expect(hitsElement(elbow, { x: 200, y: 150 }, 3)).toBe(true);
    expect(hitsElement(elbow, { x: 150, y: 125 }, 3)).toBe(false);
  });

  it("points the head the way the line arrives", () => {
    const [left, tip, right] = headOf(elbow);
    expect(tip).toEqual({ x: 200, y: 100 });
    expect(left.x).toBeCloseTo(right.x);
    expect(left.x).toBeLessThan(200);
  });

  it("keeps its bend when it is turned around", () => {
    const [turned] = rotateElements([curved], new Set([curved.id]), { x: 0, y: 0 }, 1) as [LineElement];
    expect(turned.bend).toBe(curved.bend);
    expect(turned).not.toHaveProperty("angle");
  });
});

describe("attached bent arrows", () => {
  const at = (id: string, x: number, y: number): DoodleElement => ({
    ...createBox("rectangle", identity, { x, y }, { x: x + 100, y: y + 60 }), id,
  });
  const join = (line: LineElement, a: DoodleElement, b: DoodleElement) =>
    attachArrow(
      withBindings(line, { id: "a", x: 1, y: 0.5 }, { id: "b", x: 0, y: 0.5 }),
      new Map([["a", a], ["b", b]]),
    );

  it("elbows leave and arrive straight through the sides that face each other", () => {
    const a = at("a", 0, 0);
    const right = join(elbow, a, at("b", 400, 200));
    expect(right.axis).toBe("x");
    expect(endsOf(right)).toEqual([{ x: 107, y: 30 }, { x: 393, y: 230 }]);
    const below = join(elbow, a, at("b", 20, 300));
    expect(below.axis).toBe("y");
    const [start, end] = endsOf(below);
    expect([start.y, end.y]).toEqual([67, 293]);
    const left = join(elbow, a, at("b", -400, 50));
    expect(endsOf(left)[0].x).toBe(-7);
    expect(endsOf(left)[1].x).toBe(-293);
    // Nothing changes once it is in place.
    expect(attachArrow(below, new Map([["a", a], ["b", at("b", 20, 300)]]))).toBe(below);
  });

  it("curves stop at the outline where they arrive", () => {
    for (const bend of [-1.5, -0.4, 0.2, 0.8]) {
      const arrow = join({ ...curved, bend }, at("a", 0, 0), withAngle(at("b", 400, 200), 0.5));
      for (const [index, shape] of [at("a", 0, 0), withAngle(at("b", 400, 200), 0.5)].entries()) {
        const { x, y } = toLocal(shape, endsOf(arrow)[index as 0 | 1]);
        const outside = Math.max(-x, x - 100, -y, y - 60);
        expect(outside).toBeCloseTo(7);
      }
    }
  });

  it("never fails when shapes overlap", () => {
    for (const line of [curved, elbow]) {
      const arrow = join(line, at("a", 0, 0), at("b", 30, 20));
      expect(endsOf(arrow).every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
      expect(routePath(arrow).length).toBeGreaterThan(1);
    }
  });
});
