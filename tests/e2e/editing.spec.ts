import { expect, test, type Page } from "@playwright/test";
import { createBox, createIdentity, createLine, createPen, DEFAULT_STYLE } from "../../src/core/elements";
import type { DoodleElement, LineElement, TextElement } from "../../src/core/types";
import {
  drag,
  getEditingText,
  getElements,
  getPreview,
  getSelectedIds,
  openBoard,
  pick,
  setCamera,
  setElements,
} from "./helpers";

const identity = createIdentity(DEFAULT_STYLE);
const box = (id: string, x: number, y: number, width = 120, height = 80): DoodleElement => ({
  ...createBox("rectangle", identity, { x, y }, { x: x + width, y: y + height }),
  id,
});
const a = box("a", 300, 200);
const b = box("b", 700, 420);
const line: DoodleElement = {
  ...createLine("line", identity, { x: 300, y: 560 }, { x: 420, y: 600 }),
  id: "line",
};
const byId = async (page: Page, id: string) =>
  (await getElements(page)).find((element) => element.id === id)!;
const undo = (page: Page) => page.keyboard.press("ControlOrMeta+z");
const typed = (page: Page) => page.getByRole("textbox", { name: "Text" });
/** Both ends of a line or arrow, in whole world units. */
const ends = (element: DoodleElement) =>
  (element as LineElement).points.map(({ x, y }) => [
    Math.round(element.x + x),
    Math.round(element.y + y),
  ]);

test.beforeEach(async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press("v");
});

test.describe("clipboard and keyboard", () => {
  test("copy and paste puts copies under the pointer", async ({ page }) => {
    await setElements(page, [a, b, line]);
    await page.mouse.click(300, 220);
    await page.keyboard.press("ControlOrMeta+c");
    await page.mouse.move(900, 200);
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(() => getElements(page)).toHaveLength(4);
    const copy = (await getElements(page))[3]!;
    expect(copy).toMatchObject({ x: 840, y: 160, width: 120, height: 80, seed: a.seed });
    expect(copy.id).not.toBe("a");
    expect(await getSelectedIds(page)).toEqual([copy.id]);
    await undo(page);
    expect(await getElements(page)).toEqual([a, b, line]);
  });

  test("cut removes, and paste brings back", async ({ page }) => {
    await setElements(page, [a, b]);
    await page.mouse.click(300, 220);
    await page.keyboard.press("ControlOrMeta+x");
    await expect.poll(() => getElements(page)).toEqual([b]);
    await page.mouse.move(360, 240);
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(() => getElements(page)).toHaveLength(2);
    expect((await getElements(page))[1]).toMatchObject({ x: 300, y: 200 });
  });

  test("plain text pastes as text, and the text editor keeps its own clipboard", async ({
    page,
  }) => {
    await setElements(page, []);
    await page.keyboard.press("t");
    await page.mouse.click(400, 300);
    await page.keyboard.type("soup");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("ControlOrMeta+c");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(typed(page)).toHaveValue("soupsoup");
    await page.keyboard.press("Escape");
    expect(await getElements(page)).toHaveLength(1);

    await page.mouse.move(800, 400);
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(() => getElements(page)).toHaveLength(2);
    expect((await getElements(page))[1]).toMatchObject({ type: "text", text: "soup" });
  });

  test("pasted drawings are checked like files", async ({ page }) => {
    await setElements(page, [a]);
    await page.evaluate(() => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("application/x-noodle-doodle", '{"version":1,"elements":[{"id":1}]}');
      document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true }));
    });
    await expect(page.getByRole("alert")).toContainText("item 1 is damaged");
    expect(await getElements(page)).toEqual([a]);
  });

  test("select all works from any tool", async ({ page }) => {
    await setElements(page, [a, b, line]);
    await page.keyboard.press("r");
    await page.keyboard.press("ControlOrMeta+a");
    expect((await getSelectedIds(page)).sort()).toEqual(["a", "b", "line"]);
    await page.keyboard.press("Delete");
    expect(await getElements(page)).toEqual([]);
  });

  test("arrow keys nudge by a screen pixel, and quick presses are one undo", async ({ page }) => {
    await setElements(page, [a, b]);
    await setCamera(page, { x: 0, y: 0, zoom: 2 });
    await page.mouse.click(600, 440);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowUp");
    expect(await byId(page, "a")).toMatchObject({ x: 301, y: 195 });
    expect(await byId(page, "b")).toEqual(b);
    await undo(page);
    expect(await getElements(page)).toEqual([a, b]);
    await page.keyboard.press("ControlOrMeta+Shift+z");
    expect(await byId(page, "a")).toMatchObject({ x: 301, y: 195 });
  });
});

test.describe("eraser", () => {
  test("erases what it is dragged over, even quickly, as one undo", async ({ page }) => {
    await setElements(page, [a, b, line]);
    await page.keyboard.press("e");
    await page.mouse.move(360, 120);
    await page.mouse.down();
    await page.mouse.move(360, 700);
    const preview = (await getPreview(page))!;
    expect(preview.map(({ opacity }) => opacity)).toEqual([0.2, 1, 0.2]);
    expect(await getElements(page)).toHaveLength(3);
    await page.mouse.up();
    expect(await getElements(page)).toEqual([b]);
    await undo(page);
    expect(await getElements(page)).toEqual([a, b, line]);
  });

  test("Escape keeps everything, and a click erases too", async ({ page }) => {
    await setElements(page, [a, b]);
    await pick(page, "Eraser");
    await page.mouse.move(300, 240);
    await page.mouse.down();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect(await getElements(page)).toEqual([a, b]);
    expect(await getPreview(page)).toBeNull();
    await page.mouse.click(300, 240);
    expect(await getElements(page)).toEqual([b]);
    await page.mouse.click(1000, 650);
    await undo(page);
    expect(await getElements(page)).toEqual([a, b]);
  });

  test("can erase only what it touches, as one undo, and remembers that", async ({ page }) => {
    await page.keyboard.press("p");
    await drag(page, { x: 400, y: 300 }, { x: 800, y: 300 });
    const [stroke] = await getElements(page);
    await setElements(page, [a, stroke!]);
    await page.keyboard.press("e");
    await pick(page, "Erase only where I touch");

    await page.mouse.move(500, 200);
    await page.mouse.down();
    await page.mouse.move(500, 400);
    expect(await getPreview(page)).toHaveLength(3);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect(await getElements(page)).toEqual([a, stroke]);

    await page.mouse.move(500, 200);
    await page.mouse.down();
    await page.mouse.move(500, 400);
    await page.mouse.move(700, 400);
    await page.mouse.move(700, 200);
    await page.mouse.up();
    const [shape, ...pieces] = await getElements(page);
    expect(shape).toEqual(a);
    expect(pieces).toHaveLength(3);
    // 8 pixels for the eraser, and half the thickness of the stroke.
    expect(pieces[0]!.x + pieces[0]!.width).toBeCloseTo(500 - 10.5, 0);
    expect(pieces[1]!.x).toBeCloseTo(500 + 10.5, 0);
    await undo(page);
    expect(await getElements(page)).toEqual([a, stroke]);

    await page.reload();
    await openBoard(page);
    await page.keyboard.press("e");
    const whole = page.getByRole("button", { name: "Erase the whole thing" });
    await expect(whole).toHaveAttribute("aria-pressed", "false");
    await whole.click();
    await setElements(page, [a, stroke!]);
    await page.mouse.click(600, 300);
    expect(await getElements(page)).toEqual([a]);
  });
});

test("the eraser comes in sizes, shown by the cursor and remembered", async ({ page }) => {
  await page.keyboard.press("p");
  await drag(page, { x: 400, y: 300 }, { x: 800, y: 300 });
  const [stroke] = await getElements(page);
  await page.keyboard.press("e");
  const large = page.getByRole("button", { name: "Extra large eraser" });
  await expect(large).toHaveCount(0);
  await pick(page, "Erase only where I touch");

  /** The cursor's radius, and the width of the gap after erasing across the stroke. */
  const eraseAcross = async () => {
    await setElements(page, [stroke!]);
    await drag(page, { x: 600, y: 200 }, { x: 600, y: 400 });
    const cursor = await page
      .locator("canvas")
      .first()
      .evaluate((canvas) => decodeURIComponent(getComputedStyle(canvas).cursor));
    const [left, right] = (await getElements(page)).sort((one, two) => one.x - two.x);
    return { radius: Number(/ r="(\d+)"/.exec(cursor)?.[1]), gap: right!.x - left!.x - left!.width };
  };
  // The gap also includes the thickness of the stroke.
  for (const [name, radius] of [["Small", 4], ["Medium", 8], ["Large", 16], ["Extra large", 32]] as const) {
    await page.getByRole("button", { name: `${name} eraser`, exact: true }).click();
    const result = await eraseAcross();
    expect(result.radius).toBe(radius);
    expect(Math.abs(result.gap - (radius * 2 + 5))).toBeLessThan(1);
  }

  await page.reload();
  await openBoard(page);
  await page.keyboard.press("e");
  await expect(large).toHaveAttribute("aria-pressed", "true");
});

test.describe("arrows attached to shapes", () => {
  const connect = async (page: Page) => {
    await setElements(page, [a, b]);
    await page.keyboard.press("a");
    await drag(page, { x: 424, y: 240 }, { x: 696, y: 460 });
    await page.keyboard.press("v");
    return (await getElements(page))[2] as LineElement;
  };

  test("follow when a shape is moved, resized, or nudged, and undo together", async ({ page }) => {
    const arrow = await connect(page);
    expect(arrow).toMatchObject({ startBinding: { id: "a" }, endBinding: { id: "b" } });
    expect(ends(arrow)[1]![0]).toBeLessThan(700);

    await drag(page, { x: 700, y: 440 }, { x: 700, y: 183 });
    const moved = await byId(page, arrow.id);
    expect((await byId(page, "b")).y).toBeLessThan(200);
    const [, [endX, endY]] = ends(moved) as [number[], number[]];
    expect(endX).toBeLessThan(700);
    expect(endX).toBeGreaterThan(680);
    expect(endY).toBeGreaterThan(160);
    expect(endY).toBeLessThan(245);

    await page.keyboard.press("Shift+ArrowRight");
    expect(ends(await byId(page, arrow.id))[1]![0]).toBe(endX! + 10);
    await undo(page);
    await undo(page);
    expect(await byId(page, arrow.id)).toEqual(arrow);
  });

  test("stay put when the shape is deleted, and detach when dragged away", async ({ page }) => {
    const arrow = await connect(page);
    const [start, end] = ends(arrow) as [number[], number[]];
    await page.mouse.click(700, 440);
    await page.keyboard.press("Delete");
    const left = await byId(page, arrow.id);
    expect(ends(left)).toEqual([start, end]);
    expect(left).not.toHaveProperty("endBinding");

    const middle = { x: (start[0]! + end[0]!) / 2, y: (start[1]! + end[1]!) / 2 };
    await drag(page, middle, { x: middle.x, y: middle.y + 150 });
    const away = await byId(page, arrow.id);
    expect(away).not.toHaveProperty("startBinding");
    expect(ends(away)[0]).toEqual([start[0], start[1]! + 150]);
  });

  test("attach and detach by dragging an end, and not while Ctrl or Cmd is held", async ({
    page,
  }) => {
    const free: DoodleElement = {
      ...createLine("arrow", identity, { x: 500, y: 600 }, { x: 600, y: 600 }),
      id: "free",
    };
    await setElements(page, [b, free]);
    await page.mouse.click(550, 600);
    await drag(page, { x: 600, y: 600 }, { x: 760, y: 504 });
    const attached = await byId(page, "free");
    expect(attached).toMatchObject({ endBinding: { id: "b" } });
    const [, end] = ends(attached) as [number[], number[]];
    await drag(page, { x: end[0]!, y: end[1]! }, { x: 640, y: 640 });
    expect(await byId(page, "free")).not.toHaveProperty("endBinding");

    await page.mouse.move(640, 640);
    await page.mouse.down();
    await page.mouse.move(700, 600);
    await page.keyboard.down("Meta");
    await page.mouse.move(760, 504);
    await page.mouse.up();
    await page.keyboard.up("Meta");
    const loose = await byId(page, "free");
    expect(loose).not.toHaveProperty("endBinding");
    expect(ends(loose)[1]).toEqual([760, 504]);
  });

  test("plain lines never attach, and neither do arrows inside one shape", async ({ page }) => {
    const frame = { ...box("frame", 300, 150, 600, 450), fillColor: "#ffd24a" };
    await setElements(page, [frame]);
    await page.keyboard.press("l");
    await drag(page, { x: 100, y: 400 }, { x: 304, y: 400 });
    await page.keyboard.press("a");
    await drag(page, { x: 400, y: 300 }, { x: 700, y: 500 });
    const [, plain, inside] = await getElements(page);
    expect(ends(plain!)[1]).toEqual([304, 400]);
    expect(ends(inside!)).toEqual([[400, 300], [700, 500]]);
    expect(inside).not.toHaveProperty("startBinding");
  });
});

test.describe("text inside shapes", () => {
  const label = async (page: Page) =>
    (await getElements(page)).find(({ type }) => type === "text") as TextElement;
  const expectCentered = (text: DoodleElement, shape: DoodleElement) => {
    expect(text.x + text.width / 2).toBeCloseTo(shape.x + shape.width / 2, 3);
    expect(text.y + text.height / 2).toBeCloseTo(shape.y + shape.height / 2, 3);
  };

  test("double-click types in a shape, and the text belongs to it", async ({ page }) => {
    await setElements(page, [a, b]);
    await page.mouse.dblclick(360, 240);
    await expect(typed(page)).toBeFocused();
    await page.keyboard.type("Boil");
    await page.keyboard.press("Escape");
    const text = await label(page);
    expect(text).toMatchObject({ text: "Boil", containerId: "a" });
    expectCentered(text, a);
    expect((await getElements(page)).map(({ id }) => id)).toEqual(["a", text.id, "b"]);

    // Clicking the text selects the shape, and dragging it moves both.
    await page.waitForTimeout(450);
    await page.mouse.click(360, 240);
    expect(await getSelectedIds(page)).toEqual(["a"]);
    await drag(page, { x: 360, y: 240 }, { x: 420, y: 360 });
    expectCentered(await label(page), await byId(page, "a"));
    expect((await byId(page, "a")).y).toBeGreaterThan(300);

    // Duplicates and deletes together.
    await page.keyboard.press("ControlOrMeta+d");
    const copies = (await getElements(page)).slice(3) as [DoodleElement, TextElement];
    expect(copies[1].containerId).toBe(copies[0].id);
    await page.keyboard.press("Delete");
    expect(await getElements(page)).toHaveLength(3);
    await undo(page);
    await undo(page);
    await undo(page);
    await undo(page);
    expect(await getElements(page)).toEqual([a, b]);
  });

  test("long text wraps and makes the shape taller, and editing doesn't move it", async ({
    page,
  }) => {
    for (const type of ["rectangle", "ellipse", "diamond"] as const) {
      const shape = { ...a, type } as DoodleElement;
      await setElements(page, [shape]);
      await page.mouse.dblclick(360, 240);
      await page.keyboard.type("add noodles and wait for three minutes");
      const editing = (await typed(page).boundingBox())!;
      await page.keyboard.press("Escape");
      const text = await label(page);
      const grown = await byId(page, "a");
      expect(grown.height).toBeGreaterThan(text.height);
      expect(grown.y).toBe(200);
      expectCentered(text, grown);
      expect(text.width).toBeLessThan(grown.width);
      // The editor has half a letter of padding around it.
      expect(editing.x + 14).toBeCloseTo(text.x, 0);

      await page.waitForTimeout(450);
      await page.mouse.dblclick(360, grown.y + grown.height / 2);
      const reopened = (await typed(page).boundingBox())!;
      expect(reopened.y + 14).toBeCloseTo(text.y, 0);
      await page.keyboard.press("Escape");
      expect(await byId(page, "a")).toEqual(grown);
      await page.waitForTimeout(450);
    }
  });

  test("emptying the text removes only the text", async ({ page }) => {
    await setElements(page, [a]);
    await page.mouse.dblclick(360, 240);
    await page.keyboard.press("Escape");
    expect(await getElements(page)).toEqual([a]);
    await page.waitForTimeout(450);
    await page.mouse.dblclick(360, 240);
    await page.keyboard.type("x");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(450);
    await page.mouse.dblclick(360, 240);
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Escape");
    expect(await getElements(page)).toEqual([a]);
  });

  test("the style panel reaches the text's size, but not its color", async ({ page }) => {
    await setElements(page, [a]);
    await page.mouse.dblclick(360, 240);
    await page.keyboard.type("hi");
    await page.keyboard.press("Escape");
    await page.mouse.click(300, 220);
    await pick(page, "Font size 56");
    await pick(page, "Red stroke");
    expect(await label(page)).toMatchObject({ fontSize: 56, strokeColor: DEFAULT_STYLE.strokeColor });
    expect(await byId(page, "a")).toMatchObject({ strokeColor: "#d13f36" });
    expect((await byId(page, "a")).height).toBeGreaterThan(80);
    expectCentered(await label(page), await byId(page, "a"));
  });

  test("double-clicking a line or empty space types nothing", async ({ page }) => {
    await setElements(page, [a, line]);
    await page.mouse.dblclick(360, 580);
    await page.waitForTimeout(450);
    await page.mouse.dblclick(900, 300);
    expect(await getEditingText(page)).toBeNull();
  });
});

test.describe("alignment", () => {
  test("shapes snap into line, and Ctrl or Cmd turns that off", async ({ page }) => {
    await setElements(page, [a, b]);
    await drag(page, { x: 700, y: 440 }, { x: 704, y: 223 });
    expect(await byId(page, "b")).toMatchObject({ x: 704, y: 200 });
    await undo(page);

    await page.mouse.move(700, 440);
    await page.mouse.down();
    await page.mouse.move(702, 300);
    await page.keyboard.down("Meta");
    await page.mouse.move(704, 223);
    await page.mouse.up();
    await page.keyboard.up("Meta");
    expect(await byId(page, "b")).toMatchObject({ x: 704, y: 203 });
  });

  test("guides show while dragging and go away after", async ({ page }) => {
    await setElements(page, [a, b]);
    const pinkPixels = () =>
      page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const canvas = document.querySelector("canvas")!;
        const { data } = canvas
          .getContext("2d")!
          .getImageData(0, 0, canvas.width, canvas.height);
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i]! > 200 && data[i + 1]! < 110 && data[i + 2]! > 100) count++;
        }
        return count;
      });
    await page.mouse.move(700, 440);
    await page.mouse.down();
    await page.mouse.move(704, 335);
    expect(await pinkPixels()).toBe(0);
    await page.mouse.move(704, 222);
    expect(await pinkPixels()).toBeGreaterThan(500);
    await page.mouse.up();
    expect(await pinkPixels()).toBe(0);
  });

  test("resizing snaps the dragged side", async ({ page }) => {
    await setElements(page, [a, box("c", 340, 400, 200, 80)]);
    await page.mouse.click(340, 420);
    await drag(page, { x: 548, y: 440 }, { x: 431, y: 440 });
    expect(await byId(page, "c")).toMatchObject({ x: 340, width: 80 });
  });
});

test.describe("groups", () => {
  test("act as one until they are ungrouped", async ({ page }) => {
    await setElements(page, [a, b, line]);
    await page.mouse.click(300, 220);
    await page.keyboard.down("Shift");
    await page.mouse.click(700, 440);
    await page.keyboard.up("Shift");
    await page.keyboard.press("ControlOrMeta+g");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(450); // So that the next click isn't a double-click.

    await page.mouse.click(700, 440);
    expect((await getSelectedIds(page)).sort()).toEqual(["a", "b"]);
    await page.keyboard.press("Shift+ArrowDown");
    expect(await byId(page, "a")).toMatchObject({ y: 210 });

    await pick(page, "Duplicate");
    const copies = (await getElements(page)).slice(3);
    expect(copies[0]!.groupId).toBe(copies[1]!.groupId);
    expect(copies[0]!.groupId).not.toBe((await byId(page, "a")).groupId);
    await undo(page);

    await page.mouse.click(700, 450);
    await pick(page, "Ungroup");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(450);
    await page.mouse.click(700, 450);
    expect(await getSelectedIds(page)).toEqual(["b"]);
  });

  test("shift-click takes a whole group out, and erasing takes all of it", async ({ page }) => {
    await setElements(page, [{ ...a, groupId: "g" }, { ...b, groupId: "g" }, line]);
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.down("Shift");
    await page.mouse.click(300, 220);
    await page.keyboard.up("Shift");
    expect(await getSelectedIds(page)).toEqual(["line"]);
    await page.keyboard.press("e");
    await page.mouse.click(700, 440);
    expect(await getElements(page)).toEqual([line]);
  });
});

test.describe("shapes and styles", () => {
  test("diamonds draw, fill, and are hit like diamonds", async ({ page }) => {
    await setElements(page, []);
    await page.keyboard.press("d");
    await pick(page, "Yellow fill");
    await drag(page, { x: 500, y: 200 }, { x: 700, y: 400 });
    const [diamond] = await getElements(page);
    expect(diamond).toMatchObject({ type: "diamond", x: 500, y: 200, width: 200, height: 200 });
    await page.keyboard.press("v");
    await page.mouse.click(515, 215);
    expect(await getSelectedIds(page)).toEqual([]);
    await page.mouse.click(600, 300);
    expect(await getSelectedIds(page)).toEqual([diamond!.id]);
  });

  test("dashed and dotted lines have gaps, and solid ones don't", async ({ page }) => {
    const wide = { ...createLine("line", identity, { x: 300, y: 400 }, { x: 900, y: 400 }), strokeWidth: 4 };
    const gaps: Record<string, number> = {};
    for (const strokeStyle of ["solid", "dashed", "dotted"] as const) {
      await setElements(page, [{ ...wide, strokeStyle }]);
      gaps[strokeStyle] = await page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const ctx = document.querySelector("canvas")!.getContext("2d")!;
        const { data, width, height } = ctx.getImageData(640, 780, 1120, 40);
        let empty = 0;
        for (let x = 0; x < width; x++) {
          const isInked = Array.from({ length: height }, (_, y) => data[(y * width + x) * 4]!).some(
            (value) => value < 90,
          );
          if (!isInked) empty++;
        }
        return empty;
      });
    }
    expect(gaps.solid).toBe(0);
    expect(gaps.dashed).toBeGreaterThan(200);
    expect(gaps.dotted).toBeGreaterThan(300);
  });

  test("line styles and custom colors apply, and one picking session is one undo", async ({
    page,
  }) => {
    await setElements(page, [a]);
    await page.mouse.click(300, 220);
    await pick(page, "Dashed line");
    const custom = page.getByLabel("Custom stroke color");
    const choose = (value: string) =>
      custom.evaluate((input: HTMLInputElement, next) => {
        const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
        set!.call(input, next);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }, value);
    for (const color of ["#123456", "#0a8f8f", "#ff00aa"]) await choose(color);
    expect(await byId(page, "a")).toMatchObject({ strokeStyle: "dashed", strokeColor: "#ff00aa" });
    await expect(page.locator(".custom-color[data-active=true]")).toHaveCount(1);
    await undo(page);
    expect(await byId(page, "a")).toMatchObject({
      strokeStyle: "dashed",
      strokeColor: DEFAULT_STYLE.strokeColor,
    });
    await undo(page);
    expect(await getElements(page)).toEqual([a]);
  });

  test("the custom color button gets the focus, and typing goes on", async ({ page }) => {
    await page.keyboard.press("t");
    await page.mouse.click(600, 400);
    await page.keyboard.type("hello");
    const custom = page.getByLabel("Custom stroke color");
    await custom.click();
    // iPhones and iPads don't open the picker without it.
    await expect(custom).toBeFocused();
    await expect(page.locator(".text-editor")).toHaveValue("hello");
  });

  test("the panel offers nothing that doesn't apply", async ({ page }) => {
    const pen = { ...createPen(identity, [{ x: 500, y: 300 }, { x: 560, y: 340 }]), id: "pen" };
    await setElements(page, [pen]);
    const panel = page.getByRole("group", { name: "Style options" });
    const titles = () => panel.getByRole("group").evaluateAll((all) => all.map((one) => one.ariaLabel));
    await page.mouse.click(530, 320);
    expect(await titles()).toEqual(["Stroke", "Width", "Opacity"]);
    await page.keyboard.press("e");
    expect(await titles()).toEqual(["Eraser"]);
    await page.keyboard.press("b");
    await expect(panel).toBeHidden();
    await page.keyboard.press("d");
    expect(await titles()).toEqual(["Stroke", "Fill", "Width", "Line style", "Opacity"]);
  });
});
