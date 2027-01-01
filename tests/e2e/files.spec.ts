import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  createBox,
  createIdentity,
  createLine,
  createPen,
  createText,
  DEFAULT_STYLE,
} from "../../src/core/elements";
import { exportBounds } from "../../src/core/export";
import type { DoodleElement } from "../../src/core/types";
import {
  drag,
  getCamera,
  getElements,
  openBoard,
  setCamera,
  setElements,
} from "./helpers";

const create = (fillColor: string | null = null) =>
  createIdentity({ ...DEFAULT_STYLE, fillColor });
const board: DoodleElement[] = [
  createBox("rectangle", create("#ffd24a"), { x: 300, y: 200 }, { x: 500.5, y: 320.25 }),
  createLine("arrow", create(), { x: 700, y: 400 }, { x: 550, y: 300 }),
  createPen(create(), [{ x: 300, y: 400, pressure: 0.4 }, { x: 350, y: 450 }]),
  { ...createText(create(), { x: 600, y: 500 }), text: "two\nlines", width: 60, height: 78.4 },
  // Far off screen.
  createBox("ellipse", create(), { x: -2400, y: -1300 }, { x: -2200, y: -1200 }),
];

const menu = async (page: Page, item: string) => {
  await page.getByRole("button", { name: "Board menu" }).click();
  const section = page.getByRole("button", { name: "Save a picture" });
  if (/^Save/.test(item) && (await section.getAttribute("aria-expanded")) === "false") {
    await section.click();
  }
  await page.getByRole("button", { name: item }).click();
};

async function download(page: Page, item: string) {
  const [file] = await Promise.all([page.waitForEvent("download"), menu(page, item)]);
  return { name: file.suggestedFilename(), content: await readFile(await file.path()) };
}

const importFile = (page: Page, name: string, content: string | Buffer) =>
  page.getByLabel("Board file to import").setInputFiles({
    name,
    mimeType: "application/json",
    buffer: Buffer.from(content),
  });

/** Size, corner color, and the color at a point of a PNG. */
async function inspectPng(page: Page, png: Buffer, points: { x: number; y: number }[]) {
  return page.evaluate(
    async ({ data, points }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      /** Whether anything dark is drawn within 12 pixels of a point. */
      const hasInk = points.map(({ x, y }) => {
        const pixels = ctx.getImageData(x - 12, y - 12, 24, 24).data;
        return pixels.some((_, i) => i % 4 === 0 && pixels[i]! < 120 && pixels[i + 3]! > 200);
      });
      const corner = [...ctx.getImageData(0, 0, 1, 1).data];
      return { width: image.width, height: image.height, corner, hasInk };
    },
    { data: png.toString("base64"), points },
  );
}

test.beforeEach(({ page }) => openBoard(page));

test("refreshing restores the board and the view, even right after a change", async ({ page }) => {
  await setElements(page, board);
  await setCamera(page, { x: -50.5, y: 20, zoom: 1.5 });
  await page.keyboard.press("r");
  await drag(page, { x: 800, y: 200 }, { x: 900, y: 300 });
  const before = await getElements(page);
  await page.reload();
  await openBoard(page);
  expect(await getElements(page)).toEqual(before);
  expect(before).toHaveLength(board.length + 1);
  expect(await getCamera(page)).toEqual({ x: -50.5, y: 20, zoom: 1.5 });
});

test("saves by itself shortly after a change", async ({ page }) => {
  await page.keyboard.press("r");
  await drag(page, { x: 400, y: 200 }, { x: 500, y: 300 });
  const saved = () => page.evaluate(() => localStorage.getItem("noodle-doodle:board"));
  await expect.poll(saved, { timeout: 2000 }).toContain('"rectangle"');
});

test("text that is still being typed survives a refresh", async ({ page }) => {
  await page.keyboard.press("t");
  await page.mouse.click(400, 300);
  await page.keyboard.type("unfinished");
  await page.reload();
  await openBoard(page);
  expect(await getElements(page)).toMatchObject([{ text: "unfinished" }]);
});

test("warns while saving fails, and stops once it works again", async ({ page }) => {
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
    Object.assign(window, { repairStorage: () => (Storage.prototype.setItem = original) });
  });
  const warning = page.getByText("aren't being saved");
  await page.keyboard.press("r");
  await drag(page, { x: 400, y: 200 }, { x: 500, y: 300 });
  await expect(warning).toBeVisible();

  await page.evaluate(() => (window as unknown as { repairStorage(): void }).repairStorage());
  await drag(page, { x: 600, y: 200 }, { x: 700, y: 300 });
  await expect(warning).toBeHidden();
  await page.reload();
  await openBoard(page);
  expect(await getElements(page)).toHaveLength(2);
});

test("an unreadable saved board is kept aside, not overwritten", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("noodle-doodle:board", "{broken"));
  await page.reload();
  await openBoard(page);
  await expect(page.getByText("couldn't be read")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("noodle-doodle:unreadable-board")),
  ).toBe("{broken");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText("couldn't be read")).toBeHidden();
});

test("exporting and importing gives an identical board, and can be undone", async ({ page }) => {
  await setElements(page, board);
  const file = await download(page, "Export board file");
  expect(file.name).toBe("noodle-doodle.json");

  const other = [createBox("ellipse", create(), { x: 0, y: 0 }, { x: 50, y: 50 })];
  await setElements(page, other);
  await importFile(page, file.name, file.content);
  await expect.poll(() => getElements(page)).toEqual(board);
  await page.keyboard.press("ControlOrMeta+z");
  expect(await getElements(page)).toEqual(other);

  // The same file can be chosen again.
  await importFile(page, file.name, file.content);
  await expect.poll(() => getElements(page)).toEqual(board);
});

test("bad files are refused and leave the board alone", async ({ page }) => {
  await setElements(page, board);
  const damaged = JSON.stringify({ version: 1, elements: [board[0], { ...board[1], x: null }] });
  const gigantic = JSON.stringify({
    version: 1,
    elements: ["a", "b"].map((id) => ({ ...board[0], id, width: 1e6, height: 1e6 })),
  });
  for (const [name, content, reason] of [
    ["notes.json", "not json", "isn't a JSON file"],
    ["package.json", '{"name":"x"}', "isn't a Noodle Doodle board"],
    ["future.json", '{"version":9,"elements":[]}', "different version"],
    ["damaged.json", damaged, "item 2 is damaged"],
    ["gigantic.json", gigantic, "too big to draw"],
    ["long.json", " ".repeat(40_000_001), "file is too large"],
  ] as const) {
    await importFile(page, name, content);
    const notice = page.getByRole("alert");
    await expect(notice).toContainText(name);
    await expect(notice).toContainText(reason);
    expect(await getElements(page)).toEqual(board);
  }
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("the picture is 2x, cropped to the content, and includes what is off screen", async ({
  page,
}) => {
  await setElements(page, board);
  const bounds = exportBounds(board);
  const at = (x: number, y: number) => ({
    x: Math.round((x - bounds.x) * 2),
    y: Math.round((y - bounds.y) * 2),
  });
  // On the off-screen ellipse, the rectangle, and the arrow, then somewhere empty.
  const points = [at(-2400, -1250), at(400, 200), at(625, 350), at(-1000, -600)];

  const solid = await download(page, "Save picture");
  expect(solid.name).toBe("noodle-doodle.png");
  expect(await inspectPng(page, solid.content, points)).toEqual({
    width: Math.floor(bounds.width * 2),
    height: Math.floor(bounds.height * 2),
    corner: [253, 252, 249, 255],
    hasInk: [true, true, true, false],
  });

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByLabel("Transparent background").check();
  await page.getByRole("button", { name: "Board menu" }).click();
  const clear = await download(page, "Save picture");
  expect(await inspectPng(page, clear.content, points)).toMatchObject({
    corner: [0, 0, 0, 0],
    hasInk: [true, true, true, false],
  });
});

test("clearing asks first, ignores shortcuts while asking, and can be undone", async ({ page }) => {
  await setElements(page, board);
  const dialog = page.getByRole("dialog", { name: "Clear the board?" });

  await menu(page, "Clear board");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("r");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Rectangle" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(await getElements(page)).toEqual(board);

  await menu(page, "Clear board");
  await dialog.getByRole("button", { name: "Clear board" }).click();
  await expect(dialog).toBeHidden();
  expect(await getElements(page)).toEqual([]);
  await page.keyboard.press("ControlOrMeta+z");
  expect(await getElements(page)).toEqual(board);
});

test("the menu closes with Escape or a click elsewhere, and hides what can't be done", async ({
  page,
}) => {
  const toggle = page.getByRole("button", { name: "Board menu" });
  const options = page.getByRole("group", { name: "Board menu options" });
  await toggle.click();
  await expect(options.getByRole("button", { name: "Export" })).toBeDisabled();
  await expect(options.getByRole("button", { name: "Import" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();
  await toggle.click();
  await expect(options).toBeVisible();
  await page.mouse.click(500, 400);
  await expect(options).toBeHidden();
});

test("menu sections fold away and stay how they were left", async ({ page }) => {
  await setElements(page, board);
  const toggle = page.getByRole("button", { name: "Board menu" });
  const options = page.getByRole("group", { name: "Board menu options" });
  const section = options.getByRole("button", { name: "Save a picture" });
  const png = options.getByRole("button", { name: "Save picture" });
  await toggle.click();
  const { width, height } = (await options.boundingBox())!;
  await expect(png).toBeHidden();
  await section.click();
  await expect(png).toBeEnabled();
  await expect(section).toHaveAttribute("aria-expanded", "true");
  const unfolded = (await options.boundingBox())!;
  expect(unfolded.width).toBe(width);
  expect(unfolded.height).toBeGreaterThan(height);

  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();
  await toggle.click();
  await expect(png).toBeVisible();
  await section.press("Enter");
  await expect(png).toBeHidden();
});

test("files and help have shortcuts, except while typing or in a dialog", async ({ page }) => {
  let downloads = 0;
  page.on("download", () => downloads++);
  await page.keyboard.press("ControlOrMeta+s");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await page.keyboard.press("?");
  await expect(help).toBeVisible();
  await setElements(page, board);
  await page.keyboard.press("ControlOrMeta+s");
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();

  await page.keyboard.press("t");
  await page.mouse.click(900, 200);
  await page.keyboard.type("why?");
  await expect(page.getByRole("textbox", { name: "Text" })).toHaveValue("why?");
  await expect(help).toBeHidden();
  await page.keyboard.press("Escape");
  expect(downloads).toBe(0);

  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.keyboard.press("ControlOrMeta+s"),
  ]);
  expect(file.suggestedFilename()).toBe("noodle-doodle.json");
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.keyboard.press("ControlOrMeta+o"),
  ]);
  await chooser.setFiles(await file.path());
  await expect.poll(async () => (await getElements(page)).length).toBe(board.length + 1);
});
