import { describe, expect, it } from "vitest";
import {
  attachArrow,
  createLabel,
  expandSelection,
  findBinding,
  findContainerAt,
  groupElements,
  growToFit,
  layoutLabel,
  sharedGroup,
  syncElements,
  ungroupElements,
  withLabels,
} from "./attachments";
import { createBox, createIdentity, createLine, createText, DEFAULT_STYLE } from "./elements";
import {
  copyElements,
  removeElements,
  reorderElements,
  resizeElements,
  translateElements,
  withBindings,
  type FitText,
} from "./transform";
import type { Binding, DoodleElement, LineElement, TextElement } from "./types";

const identity = createIdentity(DEFAULT_STYLE);
/** 10 units per letter and 40 per line. */
const fitText: FitText = (element) => {
  const width = element.wrapWidth ?? element.text.length * 10;
  const lines = Math.max(1, Math.ceil((element.text.length * 10) / width));
  return { ...element, width, height: lines * 40 };
};
const box = (
  id: string,
  [x, y, width, height]: [number, number, number, number],
  type: "rectangle" | "ellipse" | "diamond" = "rectangle",
) => ({ ...createBox(type, identity, { x, y }, { x: x + width, y: y + height }), id });
const arrowBetween = (from: [number, number], to: [number, number]) => ({
  ...(createLine(
    "arrow",
    identity,
    { x: from[0], y: from[1] },
    { x: to[0], y: to[1] },
  ) as LineElement),
  id: "arrow",
});
const ends = (element: DoodleElement | undefined) => {
  const { x, y, points } = element as LineElement;
  return points.map((point) => [
    Math.round((x + point.x) * 100) / 100,
    Math.round((y + point.y) * 100) / 100,
  ]);
};
const middle = (id: string): Binding => ({ id, x: 0.5, y: 0.5 });
const byId = (elements: readonly DoodleElement[]) => new Map(elements.map((e) => [e.id, e]));

describe("arrows attached to shapes", () => {
  const a = box("a", [0, 0, 100, 100]);
  const b = box("b", [300, 0, 100, 100]);
  const arrow = withBindings(arrowBetween([100, 50], [300, 50]), middle("a"), middle("b"));

  it("stop just short of both outlines", () => {
    // A gap of 6, plus half of the outline's width of 2.
    expect(ends(attachArrow(arrow, byId([a, b])))).toEqual([[107, 50], [293, 50]]);
  });

  it("follow a shape that moves, from whichever side is nearest", () => {
    const board = syncElements([a, b, arrow], fitText);
    const moved = syncElements(
      translateElements(board, new Set(["b"]), { x: -300, y: 300 }),
      fitText,
    );
    expect(ends(moved[2])).toEqual([[50, 107], [50, 293]]);
  });

  it("stop at the real outline of ellipses and diamonds", () => {
    for (const type of ["ellipse", "diamond"] as const) {
      const round = box("b", [300, 0, 100, 100], type);
      const diagonal = withBindings(arrowBetween([200, -100], [1, 1]), undefined, middle("b"));
      const [, end] = ends(attachArrow(diagonal, byId([round])));
      const distance = Math.hypot(end![0]! - 350, end![1]! - 50);
      // Measured along a diagonal, where a circle and a diamond differ.
      expect(distance).toBeCloseTo((type === "ellipse" ? 50 : 50 * Math.SQRT1_2) + 7, 0);
    }
  });

  it("never turn around when shapes are closer than the gaps", () => {
    for (const x of [101, 105, 110, 113, 115, 130]) {
      const near = box("b", [x, 0, 100, 100]);
      const [start, end] = ends(attachArrow(arrow, byId([a, near])));
      expect(end![0]! - start![0]!, `${x}`).toBeGreaterThan(0);
    }
  });

  it("cope with shapes on top of each other", () => {
    const attached = attachArrow(arrow, byId([a, { ...a, id: "b" }]));
    expect(ends(attached)).toEqual([[50, 50], [50, 50]]);
    // And recover once they are apart.
    expect(ends(attachArrow(attached, byId([a, b])))).toEqual([[107, 50], [293, 50]]);
  });

  it("stay where they are, unattached, when the shape is deleted", () => {
    const board = syncElements([a, b, arrow], fitText);
    const next = syncElements(removeElements(board, new Set(["b"])), fitText);
    expect(ends(next[1])).toEqual([[107, 50], [293, 50]]);
    expect(next[1]).toHaveProperty("startBinding");
    expect(next[1]).not.toHaveProperty("endBinding");
  });

  it("let go when dragged away alone, but not along with a shape", () => {
    const board = syncElements([a, b, arrow], fitText);
    const alone = translateElements(board, new Set(["arrow"]), { x: 0, y: 500 });
    expect(ends(syncElements(alone, fitText)[2])).toEqual([[107, 550], [293, 550]]);
    expect(alone[2]).not.toHaveProperty("startBinding");

    const together = translateElements(board, new Set(["arrow", "a"]), { x: 0, y: 10 });
    expect(together[2]).toMatchObject({ startBinding: { id: "a" }, endBinding: { id: "b" } });
  });

  it("survive resizing everything", () => {
    const board = syncElements([a, b, arrow], fitText);
    const ids = new Set(["a", "b", "arrow"]);
    const bigger = resizeElements(board, ids, "se", { x: 400, y: 100 }, false, fitText);
    expect(ends(syncElements(bigger, fitText)[2])).toEqual([[207, 100], [593, 100]]);
  });

  it("returns the same board when everything is in place", () => {
    const board = syncElements([a, b, arrow], fitText);
    expect(syncElements(board, fitText)).toBe(board);
    const plain = [a, b];
    expect(syncElements(plain, fitText)).toBe(plain);
  });
});

describe("findBinding", () => {
  const far = { x: -500, y: 50 };
  const hollow = box("hollow", [0, 0, 400, 400]);
  const filled = { ...hollow, id: "filled", fillColor: "#ffffff" };

  it("finds outlines within reach, from inside and outside", () => {
    expect(findBinding([hollow], { x: -8, y: 200 }, far, 10)?.id).toBe("hollow");
    expect(findBinding([hollow], { x: 8, y: 200 }, far, 10)?.id).toBe("hollow");
    expect(findBinding([hollow], { x: -12, y: 200 }, far, 10)).toBeUndefined();
  });

  it("finds the inside only of shapes with something in them", () => {
    const point = { x: 200, y: 200 };
    expect(findBinding([hollow], point, far, 10)).toBeUndefined();
    expect(findBinding([filled], point, far, 10)).toEqual({ id: "filled", x: 0.5, y: 0.5 });
    const label = createLabel(identity, hollow, { ...DEFAULT_STYLE, fontSize: 28 });
    expect(findBinding([hollow, label], point, far, 10)?.id).toBe("hollow");
  });

  it("ignores the shape that the other end is in", () => {
    const inner = box("inner", [300, 300, 50, 50]);
    const start = { x: 100, y: 100 };
    expect(findBinding([filled], { x: 300, y: 200 }, start, 10)).toBeUndefined();
    expect(findBinding([filled, inner], { x: 300, y: 320 }, start, 10)?.id).toBe("inner");
  });

  it("always aims at a spot inside the shape", () => {
    for (const type of ["rectangle", "ellipse", "diamond"] as const) {
      const shape = box("s", [0, 0, 100, 60], type);
      for (let angle = 0; angle < 6.3; angle += 0.1) {
        const point = { x: 50 + 54 * Math.cos(angle), y: 30 + 34 * Math.sin(angle) };
        const binding = findBinding([shape], point, far, 40)!;
        const aim = { x: binding.x * 100, y: binding.y * 60 };
        expect(findContainerAt([shape], aim), `${type} ${angle}`).toBe(shape);
      }
    }
  });
});

describe("text inside shapes", () => {
  const shape = box("shape", [100, 100, 216, 100]);
  const label = { ...createLabel(identity, shape, { ...DEFAULT_STYLE, fontSize: 28 }), id: "label", text: "hello" };

  it("is centered and wraps to the shape", () => {
    const placed = layoutLabel(label, shape, fitText);
    expect(placed).toMatchObject({ x: 108, y: 130, width: 200, height: 40, wrapWidth: 200 });
    expect(layoutLabel(placed, shape, fitText)).toBe(placed);
  });

  it("has less room in round and pointed shapes", () => {
    const widths = (["rectangle", "ellipse", "diamond"] as const).map(
      (type) => layoutLabel(label, box("s", [0, 0, 400, 100], type), fitText).width,
    );
    expect(widths.map(Math.round)).toEqual([384, 267, 184]);
  });

  it("follows, and is deleted with, its shape", () => {
    const board = syncElements([shape, label], fitText);
    const moved = syncElements(
      translateElements(board, new Set(["shape"]), { x: 10, y: 20 }),
      fitText,
    );
    expect(moved[1]).toMatchObject({ x: 118, y: 150 });
    expect(syncElements(removeElements(board, new Set(["shape"])), fitText)).toEqual([]);
  });

  it("makes its shape taller when it doesn't fit, but never shorter", () => {
    const tall = { ...label, height: 200 };
    expect(growToFit(shape, tall).height).toBe(216);
    expect(growToFit({ ...shape, type: "diamond" } as DoodleElement, tall).height).toBe(432);
    expect(growToFit(shape, { ...label, height: 20 })).toBe(shape);
  });

  it("is never selected by itself, but included in edits that need it", () => {
    const board = [shape, label];
    expect(expandSelection(board, ["label"])).toEqual(new Set(["shape"]));
    expect(withLabels(board, new Set(["shape"]))).toEqual(new Set(["shape", "label"]));
    const other = box("other", [0, 0, 5, 5]);
    const ids = withLabels(board, new Set(["shape"]));
    const front = reorderElements([...board, other], ids, "front");
    expect(front.map(({ id }) => id)).toEqual(["other", "shape", "label"]);
  });
});

describe("groups", () => {
  const [a, b, c] = ["a", "b", "c"].map((id) => box(id, [0, 0, 10, 10])) as [
    DoodleElement,
    DoodleElement,
    DoodleElement,
  ];
  const board = groupElements([a, b, c], new Set(["a", "b"]), "g");

  it("are selected as a whole", () => {
    expect(expandSelection(board, ["b"])).toEqual(new Set(["a", "b"]));
    expect(expandSelection(board, ["c", "gone"])).toEqual(new Set(["c"]));
    expect(sharedGroup(board.slice(0, 2))).toBe("g");
    expect(sharedGroup(board)).toBeUndefined();
  });

  it("can be taken apart, and dissolve when one element is left", () => {
    expect(ungroupElements(board, new Set(["a", "b"]))).toEqual([a, b, c]);
    expect(syncElements(removeElements(board, new Set(["a"])), fitText)).toEqual([b, c]);
  });
});

describe("copies", () => {
  it("are linked to each other and never to the originals", () => {
    const a = box("a", [0, 0, 100, 100]);
    const b = box("b", [300, 0, 100, 100]);
    const label: TextElement = { ...createText(identity, { x: 0, y: 0 }), id: "l", containerId: "a" };
    const arrow = withBindings(arrowBetween([100, 50], [300, 50]), middle("a"), middle("b"));
    const board = groupElements([a, b, label, arrow], new Set(["a", "arrow"]), "g");

    const copies = copyElements(board, new Set(["a", "l", "arrow"]), { x: 5, y: 7 });
    const [nextA, nextLabel, nextArrow] = copies as [DoodleElement, TextElement, LineElement];
    expect(nextA).toMatchObject({ x: 5, y: 7 });
    expect(nextLabel.containerId).toBe(nextA.id);
    expect(nextArrow.startBinding).toEqual(middle(nextA.id));
    expect(nextArrow).not.toHaveProperty("endBinding");
    expect(nextArrow.groupId).toBe(nextA.groupId);
    expect(nextA.groupId).not.toBe("g");
    const [alone] = copyElements(board, new Set(["l"]), { x: 0, y: 0 });
    expect(alone).not.toHaveProperty("containerId");
  });
});
