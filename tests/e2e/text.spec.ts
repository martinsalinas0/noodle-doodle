import { expect, test, type Page } from "@playwright/test";
import {
  createIdentity,
  createText,
  DEFAULT_STYLE,
  TEXT_LINE_HEIGHT,
} from "../../src/core/elements";
import type { TextElement } from "../../src/core/types";
import {
  drag,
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

/**
 * Dark pixels in a screenshot of the area the text is in, in screen pixels. `lineEnds` is how far
 * each line reaches, for lines of `lineHeight` starting 20 pixels into the area.
 */
async function readInk(page: Page, lineHeight = Infinity) {
  const clip = { x: 340, y: 200, width: 900, height: 420 };
  const image = (await page.screenshot({ clip, scale: "device" })).toString("base64");
  return page.evaluate(async ({ data, lineHeight }) => {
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
    const lineEnds: number[] = [];
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i]! > 110) continue;
      const x = ((i / 4) % canvas.width) / 2;
      const y = Math.floor(i / 4 / canvas.width) / 2;
      ink.left = Math.min(ink.left, x);
      ink.right = Math.max(ink.right, x);
      ink.top = Math.min(ink.top, y);
      ink.bottom = Math.max(ink.bottom, y);
      ink.count++;
      const line = Math.max(0, Math.floor((y - 20) / lineHeight));
      lineEnds[line] = Math.max(lineEnds[line] ?? 0, x);
    }
    return { ...ink, lineEnds: Array.from(lineEnds, (end) => end ?? 0) };
  }, { data: image, lineHeight });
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

for (const zoom of [0.5, 1, 1.7, 3]) {
  test(`wrapped text breaks in the same places when saved at ${zoom * 100}% zoom`, async ({
    page,
  }) => {
    const origin = { x: 360 / zoom, y: 220 / zoom };
    await setCamera(page, { x: 0, y: 0, zoom });
    const boxed: TextElement = {
      ...saved,
      ...origin,
      // Ordinary words, a hyphen, double spaces, an overlong word, an empty line, and an emoji.
      text: "a well-known  fox\njumpsoverthelazydog\n\nok 🍜 yes",
      wrapWidth: 97.3,
      width: 97.3,
      height: 10 * 39.2,
    };
    await setElements(page, [boxed]);
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    const lineHeight = 28 * TEXT_LINE_HEIGHT * zoom;
    const rendered = await readInk(page, lineHeight);
    await page.mouse.click(360 + 10 * zoom, 220 + 10 * zoom);
    await expect(editor(page)).toBeFocused();
    const editing = await readInk(page, lineHeight);
    expect(rendered.count).toBeGreaterThan(50);
    for (const side of ["left", "top", "right", "bottom"] as const) {
      expect(Math.abs(editing[side] - rendered[side]), side).toBeLessThanOrEqual(1);
    }
    expect(rendered.lineEnds.length).toBeGreaterThan(3);
    expect(editing.lineEnds.length).toBe(rendered.lineEnds.length);
    rendered.lineEnds.forEach((end, line) =>
      expect(Math.abs(editing.lineEnds[line]! - end), `line ${line}`).toBeLessThanOrEqual(1),
    );
  });
}

test("dragging a text box changes its size, never the letters", async ({ page }) => {
  await page.mouse.click(SPOT.x, SPOT.y);
  await page.keyboard.type("some words that wrap");
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.mouse.click(SPOT.x + 10, SPOT.y);
  const [before] = await texts(page);
  const line = 28 * TEXT_LINE_HEIGHT;
  const right = () => texts(page).then(([t]) => ({ x: t!.x + t!.width + 8, y: t!.y + t!.height / 2 }));

  // Narrower: wraps and gets taller.
  const from = await right();
  await drag(page, from, { x: from.x - before!.width / 2, y: from.y });
  const [narrow] = await texts(page);
  expect(narrow!.width).toBeCloseTo(before!.width / 2, -1);
  expect(narrow!.height).toBeGreaterThanOrEqual(line * 2 - 0.1);
  expect(narrow!.fontSize).toBe(28);

  // Wider than the text: back to one line, in a wide box.
  const again = await right();
  await drag(page, again, { x: again.x + 400, y: again.y });
  const [wide] = await texts(page);
  expect(wide!.width).toBeGreaterThan(before!.width);
  expect(wide!.height).toBeCloseTo(line, 1);

  // Taller, then back up as far as the text allows.
  const middle = wide!.x + wide!.width / 2;
  const bottom = wide!.y + wide!.height + 8;
  await drag(page, { x: middle, y: bottom }, { x: middle, y: bottom + 100 });
  expect((await texts(page))[0]!.height).toBeCloseTo(line + 100, 1);
  await drag(page, { x: middle, y: bottom + 100 }, { x: middle, y: bottom - 300 });
  const [short] = await texts(page);
  expect(short).toMatchObject({ y: wide!.y, fontSize: 28 });
  expect(short!.height).toBeCloseTo(line, 1);
});

test("double-clicking a text box handle opens the text", async ({ page }) => {
  await setElements(page, [{ ...saved, height: 39.2 }]);
  await page.keyboard.press("v");
  await page.mouse.dblclick(saved.x + 1, saved.y + 20);
  await expect(editor(page)).toHaveValue("hello");
});

test("the font size can be chosen before, during, and after typing", async ({ page }) => {
  const size = (value: number) => page.getByRole("button", { name: `Font size ${value}` }).click();
  await size(40);
  await page.mouse.click(SPOT.x, SPOT.y);
  await page.keyboard.type("big");
  await expect(editor(page)).toHaveCSS("font-size", "40px");
  await size(56);
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("ger");
  await page.keyboard.press("Escape");
  const [typed] = await texts(page);
  expect(typed).toMatchObject({ text: "bigger", fontSize: 56 });

  await page.keyboard.press("v");
  await page.mouse.click(SPOT.x + 20, SPOT.y + 10);
  await size(28);
  const [after] = await texts(page);
  expect(after!.fontSize).toBe(28);
  // Linux rounds the width of each letter to a whole pixel.
  const rounding = typed!.text.length / 2;
  expect(Math.abs(after!.width - typed!.width / 2)).toBeLessThanOrEqual(rounding);
  expect(after!.height).toBeCloseTo(typed!.height / 2, 1);
});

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
