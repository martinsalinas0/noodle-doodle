import { describe, expect, it } from "vitest";
import { createBox, createIdentity, createLine, createPen, DEFAULT_STYLE } from "./elements";
import { exportBounds, exportSize, visualBounds } from "./export";

const identity = createIdentity(DEFAULT_STYLE);

describe("exportBounds", () => {
  it("covers every element, however far apart, with padding around them", () => {
    const near = createBox("rectangle", identity, { x: 0, y: 0 }, { x: 100, y: 100 });
    const far = createBox("ellipse", identity, { x: -9000, y: 4000 }, { x: -8900, y: 4100 });
    const { x, y, width, height } = exportBounds([near, far]);
    expect(x).toBeLessThan(-9020);
    expect(x).toBeGreaterThan(-9040);
    expect(x + width).toBeGreaterThan(120);
    expect(y).toBeLessThan(-20);
    expect(y + height).toBeGreaterThan(4120);
  });
});

describe("visualBounds", () => {
  it("makes room for thick strokes and arrow heads", () => {
    const dot = createPen({ ...identity, strokeWidth: 8 }, [{ x: 0, y: 0 }]);
    expect(visualBounds(dot)).toEqual({ x: -10, y: -10, width: 20, height: 20 });
    const ends = [{ x: 0, y: 0 }, { x: 100, y: 0 }] as const;
    const arrow = visualBounds(createLine("arrow", identity, ...ends));
    const line = visualBounds(createLine("line", identity, ...ends));
    expect(arrow.height).toBeGreaterThan(line.height + 14);
  });
});

describe("exportSize", () => {
  it("is 2x for ordinary boards", () => {
    expect(exportSize({ width: 300, height: 200.4 }, 1e8)).toEqual({
      scale: 2,
      width: 600,
      height: 400,
    });
  });

  it("shrinks to what a browser can hold", () => {
    const wide = exportSize({ width: 100_000, height: 10 }, 1e8);
    expect(wide.width).toBeLessThanOrEqual(16384);
    const big = exportSize({ width: 10_000, height: 10_000 }, 1e8);
    expect(big.width * big.height).toBeLessThanOrEqual(1e8);
    expect(big.scale).toBeCloseTo(1);
  });
});
