import { expect, test, type Page } from "@playwright/test";
import { createBox, createIdentity, DEFAULT_STYLE } from "../../src/core/elements";
import { getElements, openBoard, setElements } from "./helpers";

const LIGHT = [253, 252, 249];
const DARK = [29, 28, 26];
const box = createBox(
  "rectangle",
  createIdentity({ ...DEFAULT_STYLE, strokeWidth: 7 }),
  { x: 400, y: 200 },
  { x: 600, y: 300 },
);

/** The color of the board in an empty spot, and the brightest or darkest part of an outline. */
async function readColors(page: Page) {
  return page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const ctx = document.querySelector("canvas")!.getContext("2d")!;
    const board = [...ctx.getImageData(1010, 1010, 1, 1).data.slice(0, 3)];
    const outline = [...ctx.getImageData(1001, 400, 1, 1).data.slice(0, 3)];
    return { board, outline };
  });
}

async function choose(page: Page, theme: string) {
  await page.getByRole("button", { name: "Board menu" }).click();
  const section = page.getByRole("button", { name: "Theme" });
  if ((await section.getAttribute("aria-expanded")) === "false") await section.click();
  await page.getByRole("button", { name: theme, exact: true }).click();
  await page.keyboard.press("Escape");
}

test("follows the device until a theme is chosen, and remembers the choice", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openBoard(page);
  await setElements(page, [box]);
  const toolbar = page.getByRole("toolbar", { name: "Drawing tools" });

  expect(await readColors(page)).toEqual({ board: DARK, outline: [236, 231, 221] });
  await expect(toolbar).toHaveCSS("background-color", "rgb(42, 40, 37)");

  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(async () => (await readColors(page)).board).toEqual(LIGHT);

  await choose(page, "Dark");
  await expect.poll(async () => (await readColors(page)).board).toEqual(DARK);
  await expect(toolbar).toHaveCSS("background-color", "rgb(42, 40, 37)");
  // Only how it is drawn changes, not the board itself.
  expect(await getElements(page)).toEqual([box]);

  await page.reload();
  await openBoard(page);
  expect((await readColors(page)).board).toEqual(DARK);

  await choose(page, "Auto");
  await expect.poll(async () => (await readColors(page)).board).toEqual(LIGHT);
});

test("help lists the shortcuts, and zoom buttons work", async ({ page }) => {
  await openBoard(page);
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help.getByRole("row")).toHaveCount(34);
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();

  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByText("125%")).toBeVisible();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.getByRole("button", { name: "Zoom is 80%" }).click();
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
});
