import { expect, it } from "vitest";
import { alignElements, spaceOut } from "./arrange";
import { expandSelection, groupElements, setLocked, syncElements, withLabels } from "./attachments";
import { eraseAlong } from "./erase";
import { createBox, createIdentity, createLine, createNote, createPen, createText, DEFAULT_STYLE, restyleElement } from "./elements";
import { endsOf } from "./route";
import { parseBoard, serializeBoard } from "./serialize";
import { copyElements, resizeElement, resizeElements, rotateElements, translateElements, withBindings, type FitText } from "./transform";
import { centerOf, isLine } from "./rotation";
import type { DoodleElement } from "./types";

const fitText: FitText = (element) => {
  const full = element.text.length * element.fontSize * 0.5;
  const width = element.wrapWidth ?? full;
  const lines = Math.max(1, Math.ceil(full / Math.max(1, width)));
  return { ...element, width, height: Math.max(element.minHeight ?? 0, lines * element.fontSize * 1.4) };
};

/** Small and repeatable, so that a failure can be looked into. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

it("random edits never leave a board that is unsettled or can't be opened again", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const random = createRandom(seed);
    const at = (size = 600) => ({ x: random() * size, y: random() * size });
    const from = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T;
    const id = () => createIdentity({ ...DEFAULT_STYLE, fillColor: random() > 0.5 ? "#ffd24a" : null });
    const shapes = [
      createBox("rectangle", id(), at(), at()), createBox("ellipse", id(), at(), at()),
      createBox("diamond", id(), at(), at()), createNote(id(), at()),
    ];
    let board: readonly DoodleElement[] = [
      ...shapes,
      ...shapes.map((shape) => ({ ...createText(id(), at()), text: "some words here", containerId: shape.id })),
      { ...createText(id(), at()), text: "free", width: 56 },
      createPen(id(), [at(), at(), at()]),
      ...(["straight", "curved", "elbow"] as const).map((route) =>
        withBindings(
          restyleElement(createLine("arrow", id(), at(), at()), { route }),
          { id: from(shapes).id, ...at(1) }, random() > 0.5 ? { id: from(shapes).id, ...at(1) } : undefined,
        ),
      ),
    ];
    for (let step = 0; step < 40; step++) {
      const ids = expandSelection(board, board.filter(() => random() > 0.6).map((one) => one.id));
      const delta = { x: random() * 200 - 100, y: random() * 200 - 100 };
      const handle = from(["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const);
      const target = from(board);
      const edits: (() => readonly DoodleElement[])[] = [
        () => translateElements(board, ids, delta),
        () => rotateElements(board, ids, centerOf(target), random() * 9 - 4),
        () => resizeElements(board, ids, handle, delta, random() > 0.5, fitText),
        () => board.map((one) => one === target && !isLine(one) ? resizeElement(one, handle, delta, false, fitText) : one),
        () => alignElements(board, ids, from(["left", "center", "right", "top", "middle", "bottom"] as const)),
        () => spaceOut(board, ids, from(["x", "y"] as const)),
        () => groupElements(board, ids, `g${step}`),
        () => setLocked(board, withLabels(board, ids), random() > 0.5),
        () => board.length < 60 ? [...board, ...copyElements(board, withLabels(board, ids), delta)] : board,
        () => eraseAlong(board, at(), at(), 2 + random() * 15),
        () => board.filter((one) => one !== target || board.length < 6),
      ];
      board = syncElements(from(edits)(), fitText);
      expect(syncElements(board, fitText), `seed ${seed} step ${step}`).toBe(board);
      const saved = parseBoard(serializeBoard(board));
      expect(saved, `seed ${seed} step ${step}`).toMatchObject({ ok: true });
      expect(saved.ok && saved.elements).toEqual(board);
      for (const one of board) if (isLine(one)) expect(endsOf(one).flatMap(({ x, y }) => [x, y]).every(Number.isFinite)).toBe(true);
    }
  }
});
