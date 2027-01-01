import { describe, expect, it } from "vitest";
import { createBox, createIdentity, createLine, createPen, DEFAULT_STYLE } from "./elements";
import { findElementAt, hitsElement } from "./hitTest";
import type { DoodleElement, Vec } from "./types";

const hollow = { ...createIdentity(DEFAULT_STYLE), strokeWidth: 2 };
const filled = { ...hollow, fillColor: "#ff0000" };
const a = { x: 100, y: 100 };
const b = { x: 200, y: 160 };
const TOLERANCE = 5;

const text: DoodleElement = {
  ...hollow,
  type: "text",
  x: 100,
  y: 100,
  width: 100,
  height: 60,
  text: "hi",
  fontSize: 20,
};
const pen = createPen(hollow, [a, { x: 150, y: 100 }, { x: 150, y: 160 }]);

const cases: [string, DoodleElement, Vec[], Vec[]][] = [
  [
    "hollow rectangle",
    createBox("rectangle", hollow, a, b),
    [{ x: 150, y: 104 }, { x: 96, y: 130 }, { x: 200, y: 160 }],
    [{ x: 150, y: 130 }, { x: 150, y: 90 }, { x: 207, y: 130 }],
  ],
  [
    "filled rectangle",
    createBox("rectangle", filled, a, b),
    [{ x: 150, y: 130 }, { x: 150, y: 96 }],
    [{ x: 150, y: 90 }],
  ],
  [
    "hollow ellipse",
    createBox("ellipse", hollow, a, b),
    [{ x: 150, y: 103 }, { x: 98, y: 130 }, { x: 185.4, y: 151.2 }],
    [{ x: 150, y: 130 }, { x: 103, y: 103 }],
  ],
  [
    "filled ellipse",
    createBox("ellipse", filled, a, b),
    [{ x: 150, y: 130 }, { x: 150, y: 97 }],
    [{ x: 103, y: 103 }],
  ],
  [
    "line",
    createLine("line", filled, b, a),
    [{ x: 150, y: 130 }, { x: 150, y: 134 }, { x: 97, y: 98 }],
    [{ x: 150, y: 145 }, { x: 190, y: 105 }, { x: 90, y: 94 }],
  ],
  [
    "arrow",
    createLine("arrow", hollow, { x: 0, y: 100 }, { x: 100, y: 100 }),
    [{ x: 50, y: 103 }, { x: 84, y: 111 }, { x: 84, y: 89 }],
    [{ x: 50, y: 111 }, { x: 110, y: 100 }],
  ],
  ["pen stroke", pen, [{ x: 120, y: 105 }, { x: 155, y: 140 }], [{ x: 120, y: 130 }]],
  ["pen dot", createPen(hollow, [a]), [{ x: 103, y: 103 }], [{ x: 110, y: 100 }]],
  ["text", text, [{ x: 150, y: 130 }, { x: 97, y: 97 }], [{ x: 150, y: 170 }]],
];

describe("hitsElement", () => {
  it.each(cases)("%s", (_name, element, hits, misses) => {
    for (const point of hits) expect(hitsElement(element, point, TOLERANCE), `${point.x},${point.y}`).toBe(true);
    for (const point of misses) expect(hitsElement(element, point, TOLERANCE), `${point.x},${point.y}`).toBe(false);
  });

  it("follows the outline of a very large ellipse", () => {
    const big = createBox("ellipse", hollow, { x: -4000, y: -4000 }, { x: 4000, y: 4000 });
    for (let angle = 0; angle < 6.28; angle += 0.013) {
      const onEdge = { x: 4000 * Math.cos(angle), y: 4000 * Math.sin(angle) };
      expect(hitsElement(big, onEdge, TOLERANCE)).toBe(true);
    }
  });
});

describe("findElementAt", () => {
  const bottom = { ...createBox("rectangle", filled, a, b), id: "bottom" };
  const top = { ...createBox("rectangle", filled, a, b), id: "top" };
  const hollowTop = { ...createBox("rectangle", hollow, a, b), id: "hollow" };
  const middle = { x: 150, y: 130 };

  it("picks the topmost element", () => {
    expect(findElementAt([bottom, top], middle, TOLERANCE)?.id).toBe("top");
    expect(findElementAt([top, bottom], middle, TOLERANCE)?.id).toBe("bottom");
  });

  it("sees through the middle of a hollow shape", () => {
    expect(findElementAt([bottom, hollowTop], middle, TOLERANCE)?.id).toBe("bottom");
    expect(findElementAt([hollowTop], middle, TOLERANCE)).toBeUndefined();
  });
});
