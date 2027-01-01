import { describe, expect, it } from "vitest";
import { syncElements } from "./attachments";
import { createBox, createIdentity, createLine, createPen, createText, DEFAULT_STYLE } from "./elements";
import { visualBounds } from "./export";
import { rectContains } from "./geometry";
import { hitsElement } from "./hitTest";
import { angleOf, outerBounds, toLocal, toWorld, withAngle } from "./rotation";
import {
  getSelectionHandles,
  refitText,
  resizeElement,
  resizeElements,
  rotateElements,
  type FitText,
  type ResizeHandleId,
} from "./transform";
import type { DoodleElement, TextElement } from "./types";

const identity = createIdentity(DEFAULT_STYLE);
const box = createBox("rectangle", identity, { x: 100, y: 100 }, { x: 300, y: 200 });
const fitText: FitText = (element) => ({
  ...element,
  width: element.wrapWidth ?? element.text.length * 10,
  height: 40,
});
const quarter = Math.PI / 2;
const only = (elements: readonly DoodleElement[]) => elements[0]!;
const expectClose = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
};

describe("rotating", () => {
  it("turns one element around its middle, and leaves no angle after a full turn", () => {
    const turned = only(rotateElements([box], new Set([box.id]), { x: 200, y: 150 }, quarter));
    expect(turned).toMatchObject({ x: 100, y: 100, width: 200, height: 100 });
    expect(angleOf(turned)).toBeCloseTo(quarter);
    const { x, y, width, height } = outerBounds(turned);
    expectClose({ x, y }, { x: 150, y: 50 });
    expectClose({ x: width, y: height }, { x: 100, y: 200 });
    const back = only(rotateElements([turned], new Set([box.id]), { x: 200, y: 150 }, 3 * quarter));
    expect(back).not.toHaveProperty("angle");
  });

  it("keeps angles within half a turn", () => {
    expect(angleOf(withAngle(box, 5 * quarter))).toBeCloseTo(quarter);
    expect(angleOf(withAngle(box, -5 * quarter))).toBeCloseTo(-quarter);
  });

  it("turns several elements around one point, lines by their ends", () => {
    const line = { ...createLine("line", identity, { x: 0, y: 0 }, { x: 100, y: 0 }), id: "line" };
    const [a, b] = rotateElements([box, line], new Set([box.id, "line"]), { x: 0, y: 0 }, quarter);
    expectClose({ x: a!.x + 100, y: a!.y + 50 }, { x: -150, y: 200 });
    expect(b).not.toHaveProperty("angle");
    expectClose({ x: b!.width, y: b!.height }, { x: 0, y: 100 });
  });

  it("is hit where it looks like it is", () => {
    const turned = { ...box, angle: quarter, fillColor: "#ffffff" };
    expect(hitsElement(turned, { x: 200, y: 60 }, 2)).toBe(true);
    expect(hitsElement(turned, { x: 110, y: 150 }, 2)).toBe(false);
    expect(rectContains(visualBounds(turned), outerBounds(turned))).toBe(true);
  });

  it("converts to an element's own coordinates and back", () => {
    const turned = { ...box, angle: 0.7 };
    expectClose(toWorld(turned, toLocal(turned, { x: 12, y: 34 })), { x: 12, y: 34 });
    expectClose(toLocal(turned, { x: 200, y: 150 }), { x: 100, y: 50 });
  });
});

describe("resizing turned elements", () => {
  const corners = (element: DoodleElement) => ({
    nw: toWorld(element, { x: 0, y: 0 }),
    ne: toWorld(element, { x: element.width, y: 0 }),
    se: toWorld(element, { x: element.width, y: element.height }),
    sw: toWorld(element, { x: 0, y: element.height }),
  });
  it.each<[ResizeHandleId, "nw" | "ne" | "se" | "sw"]>([
    ["se", "nw"], ["nw", "se"], ["ne", "sw"], ["sw", "ne"], ["e", "nw"], ["w", "se"], ["n", "sw"], ["s", "ne"],
  ])("dragging %s keeps %s where it is", (handle, fixed) => {
    for (const angle of [0.4, -1.2, 2.9]) {
      const turned = { ...box, angle };
      const next = resizeElement(turned, handle, { x: 21, y: -13 }, false, fitText);
      expectClose(corners(next)[fixed], corners(turned)[fixed]);
      expect(next.width === 200 && next.height === 100).toBe(false);
      if (handle.length === 2) {
        const moved = corners(turned)[handle as "nw"];
        expectClose(corners(next)[handle as "nw"], { x: moved.x + 21, y: moved.y - 13 });
      }
    }
  });

  it("puts the handles on the turned corners, with one to turn by", () => {
    const handles = getSelectionHandles([{ ...box, angle: quarter }], 1);
    expectClose(handles.find(({ id }) => id === "nw")!, { x: 258, y: 42 });
    expectClose(handles.find(({ id }) => id === "rotate")!, { x: 280, y: 150 });
  });

  it("stretches evenly within a selection without leaning", () => {
    const turned = { ...box, id: "t", angle: 0.5 };
    const ids = new Set([box.id, "t"]);
    const [, next] = resizeElements([box, turned], ids, "se", { x: 400, y: 400 }, true, fitText);
    expect(next!.width / next!.height).toBeCloseTo(2);
    expect(angleOf(next!)).toBeCloseTo(0.5);
    const pen = { ...createPen(identity, [{ x: 0, y: 0 }, { x: 10, y: 30 }]), id: "p", angle: 0.5 };
    const [, mirrored] = resizeElements([box, pen], new Set([box.id, "p"]), "e", { x: -700, y: 0 }, false, fitText);
    expect(angleOf(mirrored!)).toBeCloseTo(-0.5);
  });
});

describe("turned and lined-up text", () => {
  const text = (extra: Partial<TextElement>): TextElement => ({
    ...createText(identity, { x: 100, y: 100 }), width: 50, height: 40, text: "0123456789", ...extra,
  });

  it("grows away from the side it is lined up with", () => {
    expect(refitText(text({}), fitText).x).toBe(100);
    expect(refitText(text({ textAlign: "center" }), fitText).x).toBe(75);
    expect(refitText(text({ textAlign: "right" }), fitText).x).toBe(50);
  });

  it("keeps its start in place while turned", () => {
    const before = text({ angle: 0.6 });
    expectClose(toWorld(refitText(before, fitText), { x: 0, y: 0 }), toWorld(before, { x: 0, y: 0 }));
  });

  it("inside a shape turns with it", () => {
    const label = text({ id: "label", containerId: box.id });
    const [container, synced] = syncElements([{ ...box, angle: 0.3, locked: true }, label], fitText);
    expect(synced).toMatchObject({ angle: 0.3, locked: true });
    expectClose(
      toWorld(synced!, { x: synced!.width / 2, y: synced!.height / 2 }),
      toWorld(container!, { x: 100, y: 50 }),
    );
  });
});
