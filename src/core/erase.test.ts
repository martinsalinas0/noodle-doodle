import { describe, expect, it } from "vitest";
import { createBox, createIdentity, createLine, createNote, createPen, createText, DEFAULT_STYLE } from "./elements";
import { eraseAlong, parseEraserMode, parseEraserSize } from "./erase";
import { distanceToPath } from "./geometry";
import { toWorld } from "./rotation";
import { endsOf, routePath } from "./route";
import { parseBoard, serializeBoard } from "./serialize";
import type { DoodleElement, LineElement, Vec } from "./types";

const identity = { ...createIdentity(DEFAULT_STYLE), strokeWidth: 2 };
const at = (x: number, y: number): Vec => ({ x, y });
const straight = createLine("line", identity, at(0, 0), at(100, 0));
const arrow: LineElement = {
  ...createLine("arrow", identity, at(0, 0), at(200, 0)),
  startBinding: { id: "a", x: 0.5, y: 0.5 },
  endBinding: { id: "b", x: 0.5, y: 0.5 },
};
const pen = createPen(identity, [0, 20, 40, 60, 80, 100].map((x) => ({ x, y: 0, pressure: x / 100 })));

const pathOf = (element: DoodleElement): Vec[] => {
  if (element.type !== "pen" && element.type !== "line" && element.type !== "arrow") return [];
  const path = element.type === "pen" ? element.points : routePath(element);
  return path.map((point) => toWorld(element, point));
};
const lines = (elements: readonly DoodleElement[]) => elements as LineElement[];

describe("what it cuts", () => {
  it("cuts a line in two, with a gap as wide as the eraser", () => {
    const pieces = lines(eraseAlong([straight], at(50, -30), at(50, 30), 8));
    // The thickness of the line counts too, since its ends would stick out into the gap.
    expect(pieces.map(endsOf)).toEqual([[at(0, 0), at(41, 0)], [at(59, 0), at(100, 0)]]);
    expect(pieces[0]!.id).toBe(straight.id);
    expect(pieces[1]!.id).not.toBe(straight.id);
  });

  it("shortens a line at its end, and removes all of it when dragged along it", () => {
    expect(lines(eraseAlong([straight], at(100, 0), at(100, 0), 8)).map(endsOf)).toEqual([[at(0, 0), at(91, 0)]]);
    expect(eraseAlong([straight], at(0, 3), at(100, 3), 8)).toEqual([]);
  });

  it("keeps the pressure of pen strokes", () => {
    const pieces = eraseAlong([pen], at(50, -30), at(50, 30), 7.5);
    expect(pieces.map(pathOf)).toEqual([
      [at(0, 0), at(20, 0), at(40, 0)], [at(60, 0), at(80, 0), at(100, 0)],
    ]);
    const last = pieces[1]!;
    expect(last.type === "pen" && last.points.map(({ pressure }) => pressure)).toEqual([0.6, 0.8, 1]);
  });

  it("removes dots, and cuts turned strokes where they are seen", () => {
    expect(eraseAlong([createPen(identity, [at(5, 5)])], at(0, 0), at(10, 10), 4)).toEqual([]);
    // Now it goes straight up and down through (50, 0).
    const turned = { ...pen, angle: Math.PI / 2 };
    expect(eraseAlong([turned], at(20, -5), at(20, 5), 8)).toEqual([turned]);
    const pieces = eraseAlong([turned], at(30, 20), at(70, 20), 8);
    expect(pieces).toHaveLength(2);
    for (const point of pieces.flatMap(pathOf)) {
      expect(point.x).toBeCloseTo(50, 9);
      expect(Math.abs(point.y - 20)).toBeGreaterThan(8);
    }
  });

  it("leaves the same board when it misses, and never touches locked things", () => {
    const board = [straight, { ...pen, locked: true as const }];
    expect(eraseAlong(board, at(0, 30), at(100, 30), 8)).toBe(board);
    expect(eraseAlong([board[1]!], at(0, 0), at(100, 0), 8)).toEqual([board[1]]);
  });

  it("leaves shapes, notes, text, and pictures", () => {
    const board: DoodleElement[] = [
      createBox("rectangle", { ...identity, fillColor: "#ffd24a" }, at(0, 0), at(80, 80)),
      createNote(identity, at(50, 50)),
      { ...createText(identity, at(0, 20)), text: "hello", width: 80 },
      { ...createBox("rectangle", identity, at(0, 0), at(80, 80)), type: "image", imageId: "x" } as DoodleElement,
    ];
    expect(eraseAlong(board, at(0, 0), at(80, 80), 20)).toBe(board);
  });

  it("keeps pieces at their place in the stack, in their group", () => {
    const grouped = { ...straight, groupId: "g" };
    const pieces = eraseAlong([pen, grouped, pen], at(50, 9), at(50, 9), 9);
    const middle = pieces.filter(({ type }) => type === "line");
    expect(middle.map(({ groupId }) => groupId)).toEqual(["g", "g"]);
    expect(pieces.map(({ type }) => type)).toEqual(["pen", "pen", "line", "line", "pen", "pen"]);
  });
});

describe("arrows", () => {
  it("keeps the head and what it points at only on the last piece", () => {
    const [tail, head] = lines(eraseAlong([arrow], at(100, 0), at(100, 0), 8));
    expect(tail).toMatchObject({ type: "line" });
    expect(tail!.startBinding ?? tail!.endBinding).toBeUndefined();
    expect(head).toMatchObject({ type: "arrow", endBinding: arrow.endBinding });
    expect(head!.startBinding).toBeUndefined();
  });

  it("turns into a line when its head is touched", () => {
    const [line, ...others] = lines(eraseAlong([arrow], at(200, 0), at(200, 0), 8));
    expect(others).toEqual([]);
    expect(line!.type).toBe("line");
    expect(line!.endBinding).toBeUndefined();
  });
});

describe("bent lines", () => {
  const bent: [string, Partial<LineElement>][] = [
    ["a curve", { route: "curved" }],
    ["a strong curve", { route: "curved", bend: -1.4 }],
    ["an elbow", { route: "elbow" }],
    ["an elbow that turns early", { route: "elbow", bend: 0.1 }],
    ["an elbow that leaves downward", { route: "elbow", axis: "y" }],
  ];
  it.each(bent)("leaves the rest of %s exactly where it was, even when cut again", (_, change) => {
    const whole: LineElement = { ...createLine("arrow", identity, at(0, 0), at(300, 200)), ...change };
    const path = pathOf(whole);
    let board: readonly DoodleElement[] = [whole];
    const cuts = [0.2, 0.45, 0.7, 0.85].map((share) => path[Math.floor(share * (path.length - 1))]!);
    if (whole.route === "elbow") cuts.push(at(0, 0), at(300, 200));
    for (const cut of cuts) {
      board = eraseAlong(board, cut, cut, 6);
      for (const point of board.flatMap(pathOf)) {
        expect(distanceToPath(point, path)).toBeLessThan(0.3);
        expect(Math.hypot(point.x - cut.x, point.y - cut.y)).toBeGreaterThan(6.5);
      }
    }
    expect(board.length).toBeGreaterThan(1);
    const pieces = board.map(pathOf);
    // Nothing is missing except what was touched.
    for (const point of path) {
      if (cuts.every((cut) => Math.hypot(point.x - cut.x, point.y - cut.y) > 10)) {
        expect(Math.min(...pieces.map((piece) => distanceToPath(point, piece)))).toBeLessThan(0.3);
      }
    }
    expect(parseBoard(serializeBoard(board))).toMatchObject({ ok: true, elements: board });
  });
});

it("starts with whole lines unless something else was chosen", () => {
  expect([null, "x", "whole", "touched"].map(parseEraserMode)).toEqual(["whole", "whole", "whole", "touched"]);
});

it("starts with a medium size unless another one was chosen", () => {
  expect([null, "x", "5", "4", "32"].map(parseEraserSize)).toEqual([8, 8, 8, 4, 32]);
});
