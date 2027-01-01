import { describe, expect, it } from "vitest";
import {
  createBox,
  createIdentity,
  createImage,
  createLine,
  createPen,
  createText,
  DEFAULT_STYLE,
} from "./elements";
import { parseBoard, parseCamera, parseImportedBoard, serializeBoard } from "./serialize";
import type { DoodleElement } from "./types";

const create = () => createIdentity(DEFAULT_STYLE);
const a = { x: -10.123456789, y: 1 / 3 };
const b = { x: 250.1, y: 99.9 };
const box = { ...createBox("rectangle", create(), a, b), fillColor: "#FFd24a", opacity: 0.25 };
const pen = createPen(create(), [{ ...a, pressure: 0.123 }, b, { x: 0, y: 0 }]);
const text = { ...createText(create(), a), text: 'Hé "llo"\n  🍜', width: 80 };
const boxedText = { ...text, ...create(), wrapWidth: 80.5, minHeight: 200 };
const board: DoodleElement[] = [
  box,
  createBox("ellipse", create(), a, b),
  createLine("line", create(), b, a),
  createLine("arrow", create(), a, b),
  pen,
  text,
  boxedText,
  { ...box, ...create(), fillColor: "#8fd694", fillStyle: "solid" },
];

const fileWith = (...elements: unknown[]) => JSON.stringify({ version: 1, elements });

describe("board files", () => {
  it("round-trip every element type exactly", () => {
    expect(parseBoard(serializeBoard(board))).toMatchObject({ ok: true, elements: board });
    expect(parseBoard(serializeBoard([]))).toMatchObject({ ok: true, elements: [] });
  });

  it("open from before fill and line styles existed", () => {
    expect(parseBoard(fileWith({ ...box, fillStyle: undefined, strokeStyle: undefined }))).toMatchObject({
      ok: true,
      elements: [box],
    });
  });

  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  const shape = { ...box, id: "shape" };
  const label = { ...text, id: "label", containerId: "shape" };
  const picture = { ...createImage(create(), "pic", { x: 0, y: 0, width: 9, height: 9 }), id: "p" };
  const arrow = {
    ...createLine("arrow", create(), { x: 0, y: 0 }, { x: 90, y: 40 }),
    id: "arrow",
    startBinding: { id: "shape", x: 0.25, y: 1 },
    endBinding: { id: "p", x: 0, y: 0.5 },
  };
  const diamond = {
    ...createBox("diamond", create(), { x: 0, y: 0 }, { x: 5, y: 5 }),
    strokeStyle: "dotted" as const,
    groupId: "g",
  };

  it("round-trip attachments, groups, line styles, and pictures", () => {
    const elements = [shape, label, picture, arrow, diamond] as DoodleElement[];
    const result = parseBoard(serializeBoard(elements, new Map([["pic", PNG]])));
    expect(result).toEqual({ ok: true, elements, images: new Map([["pic", PNG]]) });
  });

  it("free text and arrows from elements that can't hold them", () => {
    const second = { ...label, id: "second" };
    const lost = { ...label, id: "lost", containerId: "gone" };
    const odd = { ...arrow, endBinding: { id: "label", x: 0, y: 0 } };
    const result = parseBoard(serializeBoard([shape, label, second, lost, odd] as DoodleElement[]));
    if (!result.ok) throw new Error(result.error);
    const [, first, ...rest] = result.elements;
    expect(first).toEqual(label);
    expect(rest[0]).not.toHaveProperty("containerId");
    expect(rest[1]).not.toHaveProperty("containerId");
    expect(rest[2]).toMatchObject({ startBinding: arrow.startBinding });
    expect(rest[2]).not.toHaveProperty("endBinding");
  });

  it.each([
    ["a web address", "https://example.com/a.png"],
    ["a script", "data:text/html;base64,PHA+"],
    ["an SVG", "data:image/svg+xml;base64,PHN2Zz4="],
    ["extra markup", `${PNG}" onload="x`],
  ])("refuse %s as a picture", (_name, data) => {
    expect(parseBoard(JSON.stringify({ version: 1, elements: [], images: { a: data } })).ok).toBe(
      false,
    );
  });

  it("leave out unknown fields", () => {
    expect(parseBoard(fileWith({ ...box, onload: "x" }))).toMatchObject({ ok: true, elements: [box] });
  });

  it.each([
    ["not JSON", "hello"],
    ["empty", ""],
    ["null", "null"],
    ["an array", "[]"],
    ["no elements", '{"version":1}'],
    ["elements that aren't a list", '{"version":1,"elements":{}}'],
    ["a newer version", '{"version":2,"elements":[]}'],
    ["a null element", fileWith(null)],
    ["an unknown type", fileWith({ ...box, type: "star" })],
    ["a missing field", fileWith({ ...box, seed: undefined })],
    ["a number as text", fileWith({ ...box, x: "5" })],
    ["a negative size", fileWith({ ...box, width: -5 })],
    ["an enormous size", fileWith({ ...box, width: 1e12 })],
    ["a zero seed", fileWith({ ...box, seed: 0 })],
    ["a bad color", fileWith({ ...box, strokeColor: "url(x)" })],
    ["too much opacity", fileWith({ ...box, opacity: 2 })],
    ["a duplicate id", fileWith(box, box)],
    ["a pen stroke without points", fileWith({ ...pen, points: [] })],
    ["a line with three points", fileWith({ ...pen, type: "line" })],
    ["a bad point", fileWith({ ...pen, points: [{ x: 1 }] })],
    ["a bad pressure", fileWith({ ...pen, points: [{ x: 1, y: 1, pressure: "hard" }] })],
    ["an unknown line style", fileWith({ ...box, strokeStyle: "wavy" })],
    ["an attachment outside the shape", fileWith({ ...arrow, startBinding: { id: "a", x: 2, y: 0 } })],
    ["an endless group id", fileWith({ ...box, groupId: "x".repeat(201) })],
    ["an unknown fill style", fileWith({ ...box, fillStyle: "plaid" })],
    ["a zero text width", fileWith({ ...text, wrapWidth: 0 })],
    ["text that isn't a string", fileWith({ ...text, text: 5 })],
    ["one bad element among good ones", fileWith(box, { ...text, fontSize: 0 })],
  ])("are rejected with %s", (_name, file) => {
    const result = parseBoard(file);
    expect(result.ok).toBe(false);
    expect("error" in result && result.error).toBeTruthy();
  });
});

describe("parseImportedBoard", () => {
  const many = (count: number, element: DoodleElement) =>
    serializeBoard(Array.from({ length: count }, (_, i) => ({ ...element, id: `${i}` })));
  const ordinary = { ...box, width: 200, height: 100 };
  const gigantic = { ...box, width: 1e6, height: 1e6 };

  it("accepts large ordinary boards and refuses damaged ones", () => {
    expect(parseImportedBoard(many(5000, ordinary)).ok).toBe(true);
    expect(parseImportedBoard("{}").ok).toBe(false);
  });

  it.each([
    ["many gigantic fills", many(2, gigantic)],
    ["far too many elements", many(60_000, { ...ordinary, fillColor: null })],
    ["endless text", many(1, { ...text, text: "x".repeat(600_000) })],
    ["endless wrapping", many(1, { ...text, text: "x".repeat(100_000), wrapWidth: 1 })],
  ])("refuses %s, which a saved board may still have", (_name, file) => {
    expect(parseImportedBoard(file)).toEqual({ ok: false, error: "it's too big to draw" });
    expect(parseBoard(file).ok).toBe(true);
  });

  it("doesn't count the size of hollow shapes", () => {
    expect(parseImportedBoard(many(50, { ...gigantic, fillColor: null })).ok).toBe(true);
  });
});

describe("parseCamera", () => {
  it("accepts a valid camera and nothing else", () => {
    expect(parseCamera('{"x":1,"y":-2.5,"zoom":0.5}', 0.1, 5)).toEqual({ x: 1, y: -2.5, zoom: 0.5 });
    for (const bad of ["", "null", "{}", '{"x":1,"y":2,"zoom":0}', '{"x":null,"y":2,"zoom":1}']) {
      expect(parseCamera(bad, 0.1, 5)).toBeNull();
    }
  });
});
