import { describe, expect, it } from "vitest";
import { snapMove, snapResize } from "./snap";

const still = { x: 200, y: 0, width: 100, height: 50 };
const moving = { x: 0, y: 300, width: 40, height: 40 };

describe("snapMove", () => {
  it("lines up edges and middles within reach", () => {
    const shift = (x: number) => snapMove(moving, [still], { x, y: 0 }, 6).delta.x;
    expect(shift(196)).toBe(200); // Left to left.
    expect(shift(163)).toBe(160); // Right to left.
    expect(shift(232)).toBe(230); // Middle to middle.
    expect(shift(222)).toBe(222); // Nothing near.
  });

  it("snaps each direction by itself, to whatever is closest", () => {
    const other = { x: 195, y: 297, width: 10, height: 10 };
    const { delta } = snapMove(moving, [still, other], { x: 198, y: 0 }, 6);
    expect(delta).toEqual({ x: 200, y: 2 });
  });

  it("shows a line across everything that shares it, and none otherwise", () => {
    expect(snapMove(moving, [still], { x: 199, y: 0 }, 6).guides).toEqual([
      { from: { x: 200, y: 0 }, to: { x: 200, y: 340 } },
    ]);
    expect(snapMove(moving, [still], { x: 100, y: 0 }, 6).guides).toEqual([]);
    expect(snapMove(moving, [], { x: 1, y: 2 }, 6)).toEqual({ delta: { x: 1, y: 2 }, guides: [] });
  });
});

describe("snapResize", () => {
  it("snaps only the sides being dragged", () => {
    const { delta, guides } = snapResize(moving, [still], "e", { x: 157, y: 9 }, 6);
    expect(delta).toEqual({ x: 160, y: 9 });
    expect(guides).toEqual([{ from: { x: 200, y: 0 }, to: { x: 200, y: 340 } }]);
  });

  it("snaps both sides of a corner", () => {
    const { delta } = snapResize(moving, [still], "ne", { x: 258, y: -247 }, 6);
    expect(delta).toEqual({ x: 260, y: -250 });
  });
});
