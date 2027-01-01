import { describe, expect, it } from "vitest";
import { boundsOf, constrainTo45Degrees, constrainToSquare } from "./geometry";

const start = { x: 100, y: 100 };

describe("boundsOf", () => {
  it.each([
    [{ x: 130, y: 120 }, { x: 100, y: 100, width: 30, height: 20 }],
    [{ x: 70, y: 120 }, { x: 70, y: 100, width: 30, height: 20 }],
    [{ x: 130, y: 80 }, { x: 100, y: 80, width: 30, height: 20 }],
    [{ x: 70, y: 80 }, { x: 70, y: 80, width: 30, height: 20 }],
  ])("normalizes a drag to %j", (end, expected) => {
    expect(boundsOf([start, end])).toEqual(expected);
  });

  it("handles one point and no points", () => {
    expect(boundsOf([start])).toEqual({ x: 100, y: 100, width: 0, height: 0 });
    expect(boundsOf([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});

describe("constrainToSquare", () => {
  it.each([
    [{ x: 130, y: 110 }, { x: 130, y: 130 }],
    [{ x: 90, y: 150 }, { x: 50, y: 150 }],
    [{ x: 110, y: 60 }, { x: 140, y: 60 }],
    [{ x: 60, y: 99 }, { x: 60, y: 60 }],
  ])("keeps the drag direction for %j", (end, expected) => {
    expect(constrainToSquare(start, end)).toEqual(expected);
  });
});

describe("constrainTo45Degrees", () => {
  it.each([0, 45, 90, 135, 180, -45, -90, -135])("snaps to %i degrees", (degrees) => {
    for (const offset of [-20, 0, 20]) {
      const angle = ((degrees + offset) * Math.PI) / 180;
      const end = { x: start.x + 50 * Math.cos(angle), y: start.y + 50 * Math.sin(angle) };
      const snapped = constrainTo45Degrees(start, end);
      const target = (degrees * Math.PI) / 180;
      expect(snapped.x).toBeCloseTo(start.x + 50 * Math.cos(target), 6);
      expect(snapped.y).toBeCloseTo(start.y + 50 * Math.sin(target), 6);
    }
  });

  it("is exactly flat or upright on the axes", () => {
    expect(constrainTo45Degrees(start, { x: 20, y: 103 }).y).toBe(100);
    expect(constrainTo45Degrees(start, { x: 103, y: 20 }).x).toBe(100);
  });

  it("leaves a zero-length line alone", () => {
    expect(constrainTo45Degrees(start, start)).toEqual(start);
  });
});
