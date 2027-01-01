import { expect, test, type Page } from "@playwright/test";
import { createBox, createIdentity, createText, DEFAULT_STYLE } from "../../src/core/elements";
import { outerBounds } from "../../src/core/rotation";
import { endsOf } from "../../src/core/route";
import type { DoodleElement, LineElement, TextElement } from "../../src/core/types";
import {
  drag, getCamera, getEditingText, getElements, getSelectedIds, openBoard, pick, setCamera, setElements,
} from "./helpers";

const identity = createIdentity(DEFAULT_STYLE);
const box = (id: string, x: number, y: number, width = 120, height = 80): DoodleElement => ({
  ...createBox("rectangle", identity, { x, y }, { x: x + width, y: y + height }), id,
});
const a = box("a", 400, 250);
const b = box("b", 700, 420);
const byId = async (page: Page, id: string) => (await getElements(page)).find((one) => one.id === id)!;
const undo = (page: Page) => page.keyboard.press("ControlOrMeta+z");
const typed = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true });
const pause = (page: Page) => page.waitForTimeout(450); // So that the next click isn't a double-click.
const openMenu = async (page: Page, section?: string) => {
  await page.getByRole("button", { name: "Board menu" }).click();
  if (section) await page.getByRole("button", { name: section }).click();
};
const countPixels = (page: Page, kind: "red" | "dark" | "notPaper", [x, y, w, h]: number[]) =>
  page.evaluate(
    async ({ kind, area }) => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const ctx = document.querySelector("canvas")!.getContext("2d")!;
      const [x, y, w, h] = area.map((value) => value! * 2) as [number, number, number, number];
      const { data } = ctx.getImageData(x, y, w, h);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
        if (kind === "red" ? r > 200 && g < 120 : kind === "dark" ? r < 90 : r !== 253 || g !== 252 || b !== 249) count++;
      }
      return count;
    },
    { kind, area: [x, y, w, h] },
  );

test.beforeEach(async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press("v");
});

test("the style panel folds away and stays that way", async ({ page }) => {
  await page.keyboard.press("r");
  const panel = page.getByRole("group", { name: "Style options" });
  await expect(panel).toBeVisible();
  await pick(page, "Fold the style panel");
  await expect(panel).toBeHidden();
  await page.reload();
  await openBoard(page);
  await expect(panel).toBeHidden();
  await pick(page, "Style");
  await expect(panel).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Style", exact: true })).toBeHidden();
  await pick(page, "Blue stroke");
});

test.describe("turning", () => {
  test("by the handle, settling when level, by steps with Shift, as one undo", async ({ page }) => {
    await setElements(page, [a]);
    await page.mouse.click(400, 270);
    // The handle is above the middle of the top, and the middle of the box is at (460, 290).
    await drag(page, { x: 460, y: 220 }, { x: 530, y: 291 });
    expect((await byId(page, "a")).angle).toBeCloseTo(Math.PI / 2, 9);
    await drag(page, { x: 530, y: 290 }, { x: 510, y: 340 });
    expect((await byId(page, "a")).angle).toBeCloseTo((Math.PI * 3) / 4, 1);
    await undo(page);
    await page.keyboard.down("Shift");
    await drag(page, { x: 530, y: 290 }, { x: 515, y: 335 });
    await page.keyboard.up("Shift");
    const steps = (await byId(page, "a")).angle! / (Math.PI / 12);
    expect(steps).toBeCloseTo(Math.round(steps), 6);
    await undo(page);
    await undo(page);
    expect(await getElements(page)).toEqual([a]);
  });

  test("works for a whole selection, and arrows stay attached", async ({ page }) => {
    await setElements(page, [a, b]);
    await page.keyboard.press("a");
    await drag(page, { x: 524, y: 290 }, { x: 696, y: 460 });
    await page.keyboard.press("ControlOrMeta+a");
    // The whole selection is 420 by 250 with its middle at (610, 375).
    await drag(page, { x: 610, y: 220 }, { x: 765, y: 375 });
    const [first, second, arrow] = (await getElements(page)) as [DoodleElement, DoodleElement, LineElement];
    expect(first.angle).toBeCloseTo(Math.PI / 2, 2);
    expect(second.angle).toBeCloseTo(Math.PI / 2, 2);
    expect(arrow).toMatchObject({ startBinding: { id: "a" }, endBinding: { id: "b" } });
    const around = outerBounds(first);
    const [start] = endsOf(arrow);
    expect(start.x).toBeGreaterThan(around.x - 10);
    expect(start.x).toBeLessThan(around.x + around.width + 10);
  });

  test("turned text is edited right where it is drawn", async ({ page }) => {
    // Typed, so that it is measured with the fonts of this computer.
    await setElements(page, []);
    await page.keyboard.press("t");
    await page.mouse.click(400, 300);
    await page.keyboard.type("Noodle soup");
    await page.keyboard.press("Escape");
    const [level] = (await getElements(page)) as [TextElement];
    await setElements(page, [{ ...level, id: "t", angle: 0.5 }]);
    await page.keyboard.press("v");
    await pause(page);
    const before = await byId(page, "t");
    const middle = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    await page.mouse.dblclick(middle.x, middle.y);
    await expect(typed(page)).toBeFocused();
    const editor = (await typed(page).boundingBox())!;
    // Room for the caret, half a letter wide, makes the editor longer at its end.
    const extra = level.fontSize / 4;
    expect(Math.abs(editor.x + editor.width / 2 - middle.x - extra * Math.cos(0.5))).toBeLessThan(1);
    expect(Math.abs(editor.y + editor.height / 2 - middle.y - extra * Math.sin(0.5))).toBeLessThan(1);
    await page.keyboard.press("Escape");
    expect((await byId(page, "t")).angle).toBe(0.5);

    await setElements(page, [{ ...a, angle: 0.5 }]);
    await pause(page);
    await page.mouse.dblclick(460, 290);
    await page.keyboard.type("tilted");
    await page.keyboard.press("Escape");
    expect((await getElements(page))[1]).toMatchObject({ text: "tilted", angle: 0.5 });
  });
});

test.describe("bent arrows", () => {
  test("curve and bend by the handle, and follow shapes", async ({ page }) => {
    await setElements(page, [a, b]);
    await page.keyboard.press("a");
    await pick(page, "Curved line shape");
    await drag(page, { x: 524, y: 290 }, { x: 696, y: 460 });
    const arrow = (await getElements(page))[2] as LineElement;
    expect(arrow).toMatchObject({ route: "curved", startBinding: { id: "a" }, endBinding: { id: "b" } });
    await page.keyboard.press("v");
    await page.evaluate(async (id) => {
      const path = "/src/store/store.ts";
      const { useBoardStore } = await import(path);
      useBoardStore.getState().select([id]);
    }, arrow.id);
    const [start, end] = endsOf(arrow);
    const handle = {
      x: (start.x + end.x) / 2 - (end.y - start.y) * 0.2,
      y: (start.y + end.y) / 2 + (end.x - start.x) * 0.2,
    };
    await drag(page, handle, { x: handle.x - 60, y: handle.y + 60 });
    const bent = (await byId(page, arrow.id)) as LineElement;
    expect(bent.bend).toBeGreaterThan(0.4);
    expect(bent).toMatchObject({ startBinding: { id: "a" }, endBinding: { id: "b" } });

    await pick(page, "Elbow line shape");
    const elbow = (await byId(page, arrow.id)) as LineElement;
    expect(elbow).toMatchObject({ route: "elbow" });
    expect(elbow).not.toHaveProperty("bend");
    await pick(page, "Straight line shape");
    expect(await byId(page, arrow.id)).not.toHaveProperty("route");
  });

  test("elbows turn to face the shape as it moves", async ({ page }) => {
    await setElements(page, [a, b]);
    await page.keyboard.press("a");
    await pick(page, "Elbow line shape");
    await drag(page, { x: 524, y: 290 }, { x: 696, y: 460 });
    await page.keyboard.press("v");
    expect((await getElements(page))[2]).toMatchObject({ axis: "x" });
    await drag(page, { x: 700, y: 430 }, { x: 420, y: 530 });
    expect((await getElements(page))[2]).toMatchObject({ axis: "y" });
  });
});

test("locked things stay put until they are unlocked", async ({ page }) => {
  const sheet = { ...box("sheet", 300, 180, 600, 400), fillColor: "#8dbdf5" };
  await setElements(page, [sheet, a]);
  await page.mouse.click(310, 190);
  await page.keyboard.press("k");
  expect(await byId(page, "sheet")).toMatchObject({ locked: true });
  await page.keyboard.press("Delete");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("group", { name: "Style options" })).toBeHidden();

  // Dragging over it selects what is on top instead of moving it.
  await drag(page, { x: 380, y: 230 }, { x: 560, y: 360 });
  expect(await getSelectedIds(page)).toEqual(["a"]);
  await page.keyboard.press("ControlOrMeta+a");
  expect(await getSelectedIds(page)).toEqual(["a"]);
  await page.keyboard.press("e");
  await drag(page, { x: 310, y: 500 }, { x: 600, y: 500 });
  await page.keyboard.press("v");
  await page.mouse.dblclick(800, 500);
  expect(await getEditingText(page)).toBeNull();
  expect(await getElements(page)).toEqual([{ ...sheet, locked: true }, a]);

  await pause(page);
  await page.mouse.click(800, 500);
  expect(await getSelectedIds(page)).toEqual(["sheet"]);
  await pick(page, "Unlock");
  expect(await getElements(page)).toEqual([sheet, a]);
  await drag(page, { x: 800, y: 500 }, { x: 830, y: 540 });
  expect((await byId(page, "sheet")).x).not.toBe(300);
});

test("find jumps to text anywhere, and Escape closes it", async ({ page }) => {
  const text = (id: string, x: number, y: number, content: string): TextElement => ({
    ...createText(identity, { x, y }), id, text: content, width: 120, height: 39.2,
  });
  await setElements(page, [text("far", 9000, 7000, "Miso ramen"), text("near", 300, 300, "ramen shop"), a]);
  await setCamera(page, { x: 0, y: 0, zoom: 0.2 });
  await page.keyboard.press("ControlOrMeta+f");
  const input = page.getByRole("textbox", { name: "Find text on the board" });
  await expect(input).toBeFocused();
  await page.keyboard.type("RAMEN");
  await expect(page.getByRole("status")).toHaveText("1 of 2");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("2 of 2");
  const { x, y, zoom } = await getCamera(page);
  expect(zoom).toBeCloseTo(0.5);
  expect((9060 - x) * zoom).toBeCloseTo(640);
  expect((7000 - y) * zoom).toBeCloseTo(360);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("1 of 2");
  await page.keyboard.type("zzz");
  await expect(page.getByRole("status")).toHaveText("Not found");
  await page.keyboard.press("Escape");
  await expect(input).toBeHidden();
  expect(await getElements(page)).toHaveLength(3);

  // Also while typing, which saves the text first.
  await setCamera(page, { x: 0, y: 0, zoom: 1 });
  await page.keyboard.press("t");
  await page.mouse.click(700, 500);
  await page.keyboard.type("udon");
  await page.keyboard.press("ControlOrMeta+f");
  await expect(input).toBeFocused();
  expect(await getElements(page)).toHaveLength(4);
});

test("a sticky note is one click, and one undo with its text", async ({ page }) => {
  await setElements(page, []);
  await page.keyboard.press("n");
  await expect(page.getByRole("button", { name: "No fill" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Yellow fill" })).toHaveAttribute("aria-pressed", "true");
  await pick(page, "Green fill");
  await page.mouse.click(600, 350);
  await expect(typed(page)).toBeFocused();
  await page.keyboard.type("buy noodles and eggs and much more than that, really a whole lot");
  await page.keyboard.press("Escape");
  const [note, text] = (await getElements(page)) as [DoodleElement, TextElement];
  expect(note).toMatchObject({ type: "note", x: 510, y: 260, width: 180, fillColor: "#8fd694" });
  expect(note.height).toBeGreaterThan(180);
  expect(text.containerId).toBe(note.id);
  await page.keyboard.press("v");
  await pause(page);
  await page.mouse.dblclick(600, 300);
  await page.keyboard.type("!");
  await page.keyboard.press("Escape");
  await undo(page);
  expect((await getElements(page))[1]).toEqual(text);
  await undo(page);
  expect(await getElements(page)).toEqual([]);

  // Left empty, it is still a note.
  await page.keyboard.press("n");
  await page.mouse.click(600, 350);
  await page.keyboard.press("Escape");
  expect(await getElements(page)).toHaveLength(1);
});

test("things can be lined up and spaced out", async ({ page }) => {
  const c = box("c", 900, 300, 60, 60);
  await setElements(page, [a, b, c]);
  await page.keyboard.press("ControlOrMeta+a");
  await pick(page, "Line up");
  await pick(page, "Line up tops");
  expect((await getElements(page)).map(({ y }) => y)).toEqual([250, 250, 250]);
  await pick(page, "Space out sideways");
  expect((await getElements(page)).map(({ x }) => x)).toEqual([400, 650, 900]);
  await undo(page);
  await undo(page);
  expect(await getElements(page)).toEqual([a, b, c]);
  await page.keyboard.press("Escape");
  await page.mouse.click(400, 270);
  await expect(page.getByRole("button", { name: "Line up", exact: true })).toBeHidden();
});

test("text can be lined up and set in a plain font", async ({ page }) => {
  await setElements(page, []);
  await page.keyboard.press("t");
  await pick(page, "Right text");
  await pick(page, "Plain font");
  await page.mouse.click(700, 300);
  await page.keyboard.type("long first line\nshort");
  const editor = (await typed(page).boundingBox())!;
  await page.keyboard.press("Escape");
  const [text] = (await getElements(page)) as [TextElement];
  expect(text).toMatchObject({ font: "plain", textAlign: "right" });
  expect(text.x + text.width).toBeCloseTo(700, 3);
  expect(editor.x + editor.width).toBeCloseTo(700 + 14 + 14 * 0, -1);
  const row = [text.x - 4, text.y + 39.2, text.width + 8, 39] as const;
  const half = text.width / 2;
  expect(await countPixels(page, "dark", [row[0], row[1], half * 0.9, 39])).toBe(0);
  expect(await countPixels(page, "dark", [row[0] + half, row[1], half + 8, 39])).toBeGreaterThan(50);
  await page.keyboard.press("v");
  await page.mouse.click(text.x + text.width - 20, text.y + 20);
  await pick(page, "Handwritten font");
  const [plain] = (await getElements(page)) as [TextElement];
  expect(plain).not.toHaveProperty("font");
  expect(plain.x + plain.width).toBeCloseTo(700, 3);

  // Text in shapes starts centered, whatever was last used for other text.
  await setElements(page, [a]);
  await pause(page);
  await page.mouse.dblclick(460, 290);
  await page.keyboard.type("hi");
  await page.keyboard.press("Escape");
  expect((await getElements(page))[1]).not.toHaveProperty("textAlign");
});

test("the laser pointer glows, fades away, and changes nothing", async ({ page }) => {
  await setElements(page, [a]);
  await page.keyboard.press("b");
  await expect(page.getByRole("group", { name: "Style options" })).toBeHidden();
  const area = [600, 380, 220, 60];
  // Stops the clock, or the line could be gone before a slow computer has looked at it.
  await page.evaluate(() => {
    const now = performance.now();
    performance.now = () => now;
  });
  await drag(page, { x: 620, y: 400 }, { x: 800, y: 420 });
  expect(await countPixels(page, "red", area)).toBeGreaterThan(200);
  await page.evaluate(() => {
    Reflect.deleteProperty(performance, "now");
  });
  await expect.poll(() => countPixels(page, "red", area)).toBe(0);
  expect(await getElements(page)).toEqual([a]);
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("the background can be changed, and is remembered", async ({ page }) => {
  const area = [600, 300, 100, 100];
  const dots = await countPixels(page, "notPaper", area);
  await openMenu(page, "Background");
  const counts: number[] = [];
  for (const name of ["Grid", "Lines", "Plain"]) {
    await pick(page, name);
    counts.push(await countPixels(page, "notPaper", area));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(dots);
  expect(counts[2]).toBe(0);
  await page.reload();
  await openBoard(page);
  expect(await countPixels(page, "notPaper", area)).toBe(0);
});

test.describe("copying as a picture", () => {
  test("puts a picture of the selection on the clipboard", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chromium lets tests read the clipboard");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await setElements(page, [a, b]);
    await page.mouse.click(400, 270);
    await pick(page, "Copy as picture");
    await expect(page.getByRole("alert")).toContainText("Picture copied");
    const width = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      return (await createImageBitmap(await item!.getType("image/png"))).width;
    });
    expect(width).toBeGreaterThan(240);
    expect(width).toBeLessThan(400);
    await expect(page.getByRole("alert")).toBeEmpty({ timeout: 5000 });
  });

  test("says so when the browser won't allow it", async ({ page }) => {
    await page.evaluate(() => {
      navigator.clipboard.write = () => Promise.reject(new Error("No"));
    });
    await setElements(page, [a]);
    await openMenu(page, "Save a picture");
    await pick(page, "Copy picture");
    await expect(page.getByRole("alert")).toContainText("couldn't be copied");
  });
});
