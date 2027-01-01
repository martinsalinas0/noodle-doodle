import { describe, expect, it } from "vitest";
import { alignElements, getUnits, spaceOut } from "./arrange";
import { copyElements } from "./transform";
import { expandSelection, setLocked } from "./attachments";
import { createBox, createIdentity, createLine, createText, DEFAULT_STYLE } from "./elements";
import { findText } from "./find";
import { parseBoard, serializeBoard } from "./serialize";
import type { DoodleElement } from "./types";

const identity = createIdentity(DEFAULT_STYLE);
const box = (id: string, x: number, y: number, width: number, height: number): DoodleElement => ({
  ...createBox("rectangle", identity, { x, y }, { x: x + width, y: y + height }), id,
});
const all = [box("a", 0, 0, 100, 50), box("b", 130, 40, 40, 90), box("c", 400, 10, 60, 20)];
const ids = new Set(["a", "b", "c"]);

describe("lining up", () => {
  it("moves edges and middles to those of the whole selection", () => {
    const xs = (how: Parameters<typeof alignElements>[2]) => alignElements(all, ids, how).map(({ x }) => x);
    const ys = (how: Parameters<typeof alignElements>[2]) => alignElements(all, ids, how).map(({ y }) => y);
    expect(xs("left")).toEqual([0, 0, 0]);
    expect(xs("center")).toEqual([180, 210, 200]);
    expect(xs("right")).toEqual([360, 420, 400]);
    expect(ys("top")).toEqual([0, 0, 0]);
    expect(ys("middle")).toEqual([40, 20, 55]);
    expect(ys("bottom")).toEqual([80, 40, 110]);
  });

  it("changes nothing when there is nothing to do", () => {
    const aligned = alignElements(all, ids, "left");
    expect(alignElements(aligned, ids, "left")).toBe(aligned);
    expect(alignElements(all, new Set(["a"]), "right")).toBe(all);
    expect(spaceOut(all, new Set(["a", "b"]), "x")).toBe(all);
  });

  it("evens out the gaps without moving the outermost", () => {
    expect(spaceOut(all, ids, "x").map(({ x }) => x)).toEqual([0, 230, 400]);
    const even = spaceOut(all, ids, "x");
    expect(spaceOut(even, ids, "x")).toBe(even);
  });

  it("keeps groups together, and lets attached arrows follow", () => {
    const arrow: DoodleElement = {
      ...createLine("arrow", identity, { x: 0, y: 0 }, { x: 9, y: 9 }),
      id: "arrow", startBinding: { id: "a", x: 0.5, y: 0.5 },
    };
    const grouped = [{ ...all[0]!, groupId: "g" }, { ...all[1]!, groupId: "g" }, all[2]!, arrow];
    const chosen = new Set([...ids, "arrow"]);
    expect(getUnits(grouped, chosen)).toHaveLength(2);
    expect(alignElements(grouped, chosen, "right").map(({ x }) => x)).toEqual([290, 420, 400, 0]);
    // One group by itself is lined up on the inside.
    expect(getUnits(grouped, new Set(["a", "b"]))).toHaveLength(2);
  });
});

describe("locking", () => {
  it("keeps locked things out of other selections, and copies are free", () => {
    const locked = setLocked(all, new Set(["a"]), true);
    expect([...expandSelection(locked, ids)]).toEqual(["b", "c"]);
    expect([...expandSelection(locked, ["a"])]).toEqual(["a"]);
    expect(setLocked(locked, new Set(["a"]), false)[0]).toEqual(all[0]);
    expect(copyElements(locked, ids, { x: 0, y: 0 })[0]).not.toHaveProperty("locked");
  });
});

describe("findText", () => {
  const text = (id: string, y: number, content: string) => ({
    ...createText(identity, { x: 0, y }), id, text: content,
  });
  const board = [text("low", 500, "Café au lait"), text("high", 0, "a CAFE\nand more"), all[0]!];
  it("ignores capitals, accents, and line breaks, and goes from top to bottom", () => {
    expect(findText(board, "cafe").map(({ id }) => id)).toEqual(["high", "low"]);
    expect(findText(board, "CAFÉ AND").map(({ id }) => id)).toEqual(["high"]);
    expect(findText(board, "  ")).toEqual([]);
    expect(findText(board, "(")).toEqual([]);
  });
});

describe("files with the newer choices", () => {
  const line = createLine("arrow", identity, { x: 0, y: 0 }, { x: 90, y: 50 });
  const parse = (element: object) =>
    parseBoard(JSON.stringify({ version: 1, elements: [element] }));
  it("come back the same", () => {
    const board: DoodleElement[] = [
      { ...all[0]!, angle: -1.5, locked: true },
      { ...createBox("note", identity, { x: 0, y: 0 }, { x: 9, y: 9 }), id: "n", fillColor: "#ffd24a" },
      { ...line, id: "1", route: "curved", bend: -0.4 },
      { ...line, id: "2", route: "elbow", bend: 0.3, axis: "y" },
      { ...createText(identity, { x: 0, y: 0 }), id: "t", text: "x", font: "plain", textAlign: "right" },
    ];
    expect(parseBoard(serializeBoard(board))).toMatchObject({ ok: true, elements: board });
    expect(parseBoard(serializeBoard(all))).toMatchObject({ elements: all });
  });
  it.each([
    { ...all[0], angle: 9 }, { ...all[0], angle: "1" }, { ...all[0], locked: "yes" },
    { ...line, route: "zigzag" }, { ...line, route: "curved", bend: 50 },
    { ...line, route: "elbow", bend: -1 }, { ...line, axis: "z" },
    { ...createText(identity, { x: 0, y: 0 }), font: "url(x)" },
    { ...createText(identity, { x: 0, y: 0 }), textAlign: "justify" },
  ])("are refused when damaged (%#)", (element) => {
    expect(parse(element).ok).toBe(false);
  });
});
