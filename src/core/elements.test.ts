import { describe, expect, it } from "vitest";
import {
  createBox,
  createIdentity,
  createLine,
  createPen,
  createSeed,
  DEFAULT_STYLE,
  isAccidental,
} from "./elements";

const identity = createIdentity(DEFAULT_STYLE);
const origin = { x: 0, y: 0 };

describe("createIdentity", () => {
  it("gives each element its own id", () => {
    expect(createIdentity(DEFAULT_STYLE).id).not.toBe(identity.id);
  });

  it("never makes a zero seed", () => {
    expect(createSeed(() => 0)).toBe(1);
    expect(createSeed(() => 0.999999999999)).toBeLessThan(2 ** 31);
    expect(Number.isInteger(createSeed())).toBe(true);
  });
});

describe("creating elements", () => {
  it("normalizes a box dragged up and left", () => {
    expect(createBox("rectangle", identity, { x: 50, y: 40 }, { x: 10, y: -20 })).toEqual({
      ...identity,
      type: "rectangle",
      x: 10,
      y: -20,
      width: 40,
      height: 60,
    });
  });

  it("keeps a line's direction while normalizing its bounds", () => {
    expect(createLine("arrow", identity, { x: 50, y: 40 }, { x: 10, y: 70 })).toMatchObject({
      type: "arrow",
      x: 10,
      y: 40,
      width: 40,
      height: 30,
      points: [
        { x: 40, y: 0 },
        { x: 0, y: 30 },
      ],
    });
  });

  it("stores pen points relative to their bounds, with pressure", () => {
    const points = [
      { x: 5, y: 5, pressure: 0.2 },
      { x: -5, y: 15, pressure: 0.8 },
    ];
    expect(createPen(identity, points)).toMatchObject({
      x: -5,
      y: 5,
      width: 10,
      height: 10,
      points: [
        { x: 10, y: 0, pressure: 0.2 },
        { x: 0, y: 10, pressure: 0.8 },
      ],
    });
  });
});

describe("isAccidental", () => {
  it("discards clicks and flat boxes but keeps flat lines and pen dots", () => {
    expect(isAccidental(createBox("ellipse", identity, origin, origin), 1)).toBe(true);
    expect(isAccidental(createBox("rectangle", identity, origin, { x: 90, y: 0 }), 1)).toBe(true);
    expect(isAccidental(createLine("line", identity, origin, origin), 1)).toBe(true);
    expect(isAccidental(createLine("line", identity, origin, { x: 90, y: 0 }), 1)).toBe(false);
    expect(isAccidental(createPen(identity, [origin]), 1)).toBe(false);
  });

  it("measures in screen pixels", () => {
    const box = createBox("rectangle", identity, origin, { x: 2, y: 2 });
    expect(isAccidental(box, 1)).toBe(true);
    expect(isAccidental(box, 5)).toBe(false);
  });
});
