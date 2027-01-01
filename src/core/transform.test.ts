import { describe, expect, it } from "vitest";
import { createBox, createIdentity, createLine, createPen, createText, DEFAULT_STYLE } from "./elements";
import {
  copyElements,
  getHandles,
  moveEndpoint,
  removeElements,
  reorderElements,
  replaceElement,
  resizeElement,
  restyleElements,
  translateElements,
  type ResizeHandleId,
} from "./transform";

const identity = createIdentity(DEFAULT_STYLE);
const box = createBox("rectangle", identity, { x: 100, y: 100 }, { x: 200, y: 150 });
const stroke = createPen(identity, [
  { x: 100, y: 100, pressure: 0.3 },
  { x: 120, y: 150 },
  { x: 200, y: 110 },
]);
const named = ["a", "b", "c", "d"].map((id) => ({ ...box, id }));
const order = (elements: readonly { id: string }[]) => elements.map(({ id }) => id).join("");

describe("resizeElement", () => {
  it.each<[ResizeHandleId, object]>([
    ["nw", { x: 110, y: 120, width: 90, height: 30 }],
    ["n", { x: 100, y: 120, width: 100, height: 30 }],
    ["ne", { x: 100, y: 120, width: 110, height: 30 }],
    ["e", { x: 100, y: 100, width: 110, height: 50 }],
    ["se", { x: 100, y: 100, width: 110, height: 70 }],
    ["s", { x: 100, y: 100, width: 100, height: 70 }],
    ["sw", { x: 110, y: 100, width: 90, height: 70 }],
    ["w", { x: 110, y: 100, width: 90, height: 50 }],
  ])("drags %s while the opposite side stays put", (handle, expected) => {
    const next = resizeElement(box, handle, { x: 10, y: 20 }, false);
    const { x, y, width, height } = next;
    for (const [key, value] of Object.entries(expected)) {
      expect({ x, y, width, height }[key as "x"]).toBeCloseTo(value);
    }
    expect(next).toMatchObject({ id: box.id, seed: box.seed, type: "rectangle" });
  });

  it("flips past the opposite corner without negative sizes", () => {
    const next = resizeElement(box, "se", { x: -160, y: -90 }, false);
    expect(next.x).toBeCloseTo(40);
    expect(next.y).toBeCloseTo(60);
    expect(next.width).toBeCloseTo(60);
    expect(next.height).toBeCloseTo(40);
  });

  it("mirrors the points of a pen stroke when flipped, and keeps pressure", () => {
    const next = resizeElement(stroke, "e", { x: -200, y: 0 }, false);
    expect(next).toMatchObject({ x: 0, y: 100, width: 100, height: 50 });
    expect("points" in next && next.points).toEqual([
      { x: 100, y: 0, pressure: 0.3 },
      { x: 80, y: 50 },
      { x: 0, y: 10 },
    ]);
  });

  it("never collapses to nothing", () => {
    const next = resizeElement(stroke, "se", { x: -100, y: -50 }, false);
    expect(next.width).toBeCloseTo(1);
    expect(next.height).toBeCloseTo(1);
  });

  it("keeps the proportions from a corner, even when flipped", () => {
    for (const delta of [{ x: 100, y: 0 }, { x: -300, y: -60 }]) {
      const next = resizeElement(box, "se", delta, true);
      expect(next.width / next.height).toBeCloseTo(2);
      expect(next.width).toBeCloseTo(200);
    }
  });
});

describe("resizing text", () => {
  const text = { ...createText(identity, { x: 0, y: 0 }), x: 0, y: 0, width: 100, height: 40 };

  it("scales the font with the box, from corners only", () => {
    expect(getHandles(text, 1).map(({ id }) => id)).toEqual(["nw", "ne", "se", "sw"]);
    const next = resizeElement(text, "se", { x: 100, y: 5 }, false);
    expect(next).toMatchObject({ x: 0, y: 0, width: 200, height: 80, fontSize: 56 });
  });

  it("flips to the other side without mirroring or vanishing", () => {
    expect(resizeElement(text, "se", { x: -200, y: -80 }, false)).toMatchObject({
      x: -100,
      y: -40,
      width: 100,
      height: 40,
      fontSize: 28,
    });
    const tiny = resizeElement(text, "se", { x: -100, y: -40 }, false);
    expect("fontSize" in tiny && tiny.fontSize).toBeCloseTo(4);
  });
});

describe("getHandles", () => {
  const ids = (element: Parameters<typeof getHandles>[0], zoom = 1) =>
    getHandles(element, zoom).map(({ id }) => id);

  it("drops middle handles when the element is small on screen", () => {
    expect(ids(box)).toHaveLength(8);
    expect(ids(box, 0.2)).toEqual(["nw", "ne", "se", "sw"]);
  });

  it("only offers directions that can be stretched", () => {
    expect(ids(createPen(identity, [{ x: 0, y: 0 }, { x: 90, y: 0 }]))).toEqual(["w", "e"]);
    expect(ids(createPen(identity, [{ x: 0, y: 0 }]))).toEqual([]);
  });

  it("gives lines their two endpoints", () => {
    const line = createLine("line", identity, { x: 50, y: 5 }, { x: 10, y: 25 });
    expect(getHandles(line, 1)).toEqual([
      { id: "start", x: 50, y: 5 },
      { id: "end", x: 10, y: 25 },
    ]);
  });
});

describe("moveEndpoint", () => {
  it("moves one end past the other and keeps the direction", () => {
    const line = createLine("arrow", identity, { x: 0, y: 0 }, { x: 50, y: 50 });
    expect(moveEndpoint(line, "start", () => ({ x: 80, y: 20 }))).toMatchObject({
      type: "arrow",
      x: 50,
      y: 20,
      width: 30,
      height: 30,
      points: [
        { x: 30, y: 0 },
        { x: 0, y: 30 },
      ],
    });
  });
});

describe("edits that change nothing", () => {
  it("return the same objects", () => {
    const zero = { x: 0, y: 0 };
    const arrow = createLine("arrow", identity, { x: 3.3, y: 0.1 }, { x: 50.7, y: 50.2 });
    const end = getHandles(arrow, 1)[1]!;
    expect(translateElements(named, new Set(["a"]), zero)).toBe(named);
    expect(resizeElement(stroke, "nw", zero, false)).toBe(stroke);
    expect(moveEndpoint(arrow, "end", () => ({ x: end.x, y: end.y }))).toBe(arrow);
    expect(replaceElement(named, named[1]!)).toBe(named);
    expect(restyleElements(named, new Set(["a"]), { strokeWidth: box.strokeWidth })).toBe(named);
  });
});

describe("working on several elements", () => {
  const chosen = new Set(["a", "c"]);

  it("reorders them together and leaves an already sorted board alone", () => {
    expect(order(reorderElements(named, chosen, "front"))).toBe("bdac");
    expect(order(reorderElements(named, chosen, "back"))).toBe("acbd");
    expect(reorderElements(named, new Set(["a", "b"]), "back")).toBe(named);
  });

  it("removes, moves, and copies only the chosen ones", () => {
    expect(order(removeElements(named, chosen))).toBe("bd");
    const moved = translateElements(named, chosen, { x: 5, y: -5 });
    expect(moved.map(({ x }) => x)).toEqual([105, 100, 105, 100]);
    expect(moved[1]).toBe(named[1]);
    const copies = copyElements(named, chosen, 10);
    expect(copies).toHaveLength(2);
    expect(copies[0]).toMatchObject({ x: 110, y: 110, seed: box.seed });
    expect(copies[0]!.id).not.toBe("a");
  });
});
