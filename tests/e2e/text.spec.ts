import { expect, test, type Page } from "@playwright/test";
import {
  createIdentity,
  createText,
  DEFAULT_STYLE,
  TEXT_LINE_HEIGHT,
} from "../../src/core/elements";
import type { TextElement } from "../../src/core/types";
import {
  expectClose,
  getCamera,
  getEditingText,
  getElements,
  getSelectedIds,
  openBoard,
  setCamera,
  setElements,
  touchscreen,
} from "./helpers";

const SPOT = { x: 400, y: 300 };
const editor = (page: Page) => page.getByRole("textbox", { name: "Text" });
const texts = async (page: Page) => (await getElements(page)) as TextElement[];

const saved: TextElement = {
  ...createText(createIdentity(DEFAULT_STYLE), { x: 380, y: 300 }),
  text: "hello",
  width: 60,
};

/** Dark pixels in a screenshot of the area the text is in, in screen pixels. */
async function readInk(page: Page) {
  const clip = { x: 340, y: 200, width: 900, height: 420 };
  const image = (await page.screenshot({ clip, scale: "device" })).toString("base64");
  return page.evaluate(async (data) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${data}`;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(picture, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const ink = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity, count: 0 };
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i]! > 110) continue;
      const x = ((i / 4) % canvas.width) / 2;
      const y = Math.floor(i / 4 / canvas.width) / 2;
      ink.left = Math.min(ink.left, x);
      ink.right = Math.max(ink.right, x);
      ink.top = Math.min(ink.top, y);
      ink.bottom = Math.max(ink.bottom, y);
      ink.count++;
    }
    return ink;
  }, image);
}

test.beforeEach(async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press("t");
});

for (const zoom of [0.5, 1, 1.7, 3, 5]) {
  test(`text doesn't move or change size when saved at ${zoom * 100}% zoom`, async ({ page }) => {
    await setCamera(page, { x: -123.4, y: 56.7, zoom });
    await page.mouse.click(SPOT.x, SPOT.y);
    await page.keyboard.type("Ag jy\nfox");
    const editing = await readInk(page);
    await page.keyboard.press("Escape");
    await expect(editor(page)).toBeHidden();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
    const rendered = await readInk(page);

    expect(editing.count).toBeGreaterThan(50);
    for (const side of ["left", "top", "right", "bottom"] as const) {
      expect(Math.abs(editing[side] - rendered[side]), side).toBeLessThanOrEqual(1);
    }

    // And the same again when it is reopened.
    await page.mouse.click(SPOT.x + 5 * zoom, SPOT.y);
    await expect(editor(page)).toHaveValue("Ag jy\nfox");
    const reopened = await readInk(page);
    expect(Math.abs(reopened.top - editing.top)).toBeLessThanOrEqual(0.5);
  });
}

test("typing never triggers shortcuts", async ({ page }) => {
  await page.mouse.click(SPOT.x, SPOT.y);
  await page.keyboard.type("vrolapt VROLAPT  ");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Delete");
  await expect(editor(page)).toHaveValue("vrolapt VROLAPT ");
  await expect(page.getByRole("button", { name: "Text", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("ControlOrMeta+z");
  expect(await getEditingText(page)).not.toBeNull();
});

test("clicking away saves without starting more text, and empty text is dropped", async ({
  page,
}) => {
  await page.mouse.click(SPOT.x, SPOT.y);
  await page.keyboard.type("note");
  await page.mouse.click(900, 500);
  await expect(editor(page)).toBeHidden();
  const [note] = await texts(page);
  expect(note).toMatchObject({ type: "text", text: "note", x: 400 });
  expect(note!.height).toBeCloseTo(28 * TEXT_LINE_HEIGHT);
  expect(note!.width).toBeGreaterThan(30);

  await page.mouse.click(900, 500);
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("   ");
  await page.keyboard.press("Escape");
  expect(await texts(page)).toEqual([note]);
});

test("double-click edits text with the select tool, and Escape keeps it selected", async ({
  page,
}) => {
  await setElements(page, [saved]);
  await page.keyboard.press("v");
  await page.mouse.dblclick(SPOT.x, SPOT.y);
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("!");
  await page.keyboard.press("Escape");
  const [element] = await texts(page);
  expect(element).toMatchObject({ id: saved.id, text: "hello!", x: saved.x, y: saved.y });
  expect(await getSelectedIds(page)).toEqual([saved.id]);
});

test("opening and closing text without changes is not an action", async ({ page }) => {
  await setElements(page, [saved]);
  await page.mouse.click(SPOT.x, SPOT.y);
  await expect(editor(page)).toBeFocused();
  await page.keyboard.press("Escape");
  expect(await texts(page)).toEqual([saved]);
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("text can be restyled while typing", async ({ page }) => {
  await page.mouse.click(SPOT.x, SPOT.y);
  await page.keyboard.type("re");
  await page.getByRole("button", { name: "Red stroke" }).click();
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("d");
  await expect(editor(page)).toHaveCSS("color", "rgb(209, 63, 54)");
  await page.keyboard.press("Escape");
  expect(await texts(page)).toMatchObject([{ text: "red", strokeColor: "#d13f36" }]);
});

test("the board still pans and zooms with the pointer over the editor", async ({ page }) => {
  await page.mouse.click(SPOT.x, SPOT.y);
  await page.keyboard.type("moving");
  await page.mouse.move(SPOT.x + 10, SPOT.y);
  await page.mouse.wheel(0, 60);
  await expect.poll(async () => (await getCamera(page)).y).toBeGreaterThan(0);
  const { y } = await getCamera(page);
  const box = (await editor(page).boundingBox())!;
  expect(box.y + box.height / 2).toBeCloseTo(SPOT.y - y, 0);
});

test("typing past the edge of the window doesn't shift the page", async ({ page }) => {
  await page.mouse.click(1200, 620);
  await page.keyboard.type("a fairly long line of text\nand\nsome\nmore");
  const canvas = (await page.getByLabel("Drawing board").boundingBox())!;
  expectClose(canvas, { x: 0, y: 0 });
  await page.keyboard.press("Escape");
  expect((await texts(page))[0]!.x).toBe(1200);
});

test("tapping opens the editor and tapping away saves", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Needs the Chrome DevTools Protocol");
  const touch = await touchscreen(page);
  const tap = async (x: number, y: number) => {
    await touch("touchStart", [{ x, y }]);
    await touch("touchEnd", []);
  };
  await tap(SPOT.x, SPOT.y);
  await expect(editor(page)).toBeFocused();
  await page.waitForTimeout(400); // Long enough for a tap's delayed mouse events.
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("tap");
  await tap(900, 500);
  await expect(editor(page)).toBeHidden();

  await page.keyboard.press("v");
  await tap(SPOT.x + 5, SPOT.y);
  await tap(SPOT.x + 5, SPOT.y);
  await expect(editor(page)).toHaveValue("tap");
});
