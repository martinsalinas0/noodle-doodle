import { expect, test } from "@playwright/test";
import { worldToScreen } from "../../src/core/camera";
import { createBox, createIdentity, createLine, DEFAULT_STYLE } from "../../src/core/elements";
import {
  drag,
  getCamera,
  getElements,
  openBoard,
  pick,
  setCamera,
  setElements,
} from "./helpers";

const identity = createIdentity(DEFAULT_STYLE);
const box = {
  ...createBox("rectangle", identity, { x: 400, y: 200 }, { x: 600, y: 320 }),
  id: "box",
};
const line = {
  ...createLine("line", identity, { x: 400, y: 400 }, { x: 600, y: 500 }),
  id: "line",
};

test.beforeEach(({ page }) => openBoard(page));

test("styles restyle the selection and become the default", async ({ page }) => {
  await setElements(page, [box, line]);
  await page.keyboard.press("v");
  await page.mouse.click(500, 202);
  const style = {
    strokeColor: "#2b6cd4",
    fillColor: "#ffd24a",
    fillStyle: "solid",
    strokeWidth: 7,
    opacity: 0.5,
  };
  for (const option of ["Blue stroke", "Yellow fill", "Solid fill", "Thick stroke", "50% opacity"]) {
    await pick(page, option);
    await expect(page.getByRole("button", { name: option, exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
  expect(await getElements(page)).toEqual([{ ...box, ...style }, line]);

  await page.keyboard.press("o");
  await drag(page, { x: 700, y: 200 }, { x: 900, y: 300 });
  expect((await getElements(page)).at(-1)).toMatchObject(style);
});

test("the panel offers only what applies, and marks nothing for mixed styles", async ({
  page,
}) => {
  const panel = page.getByRole("group", { name: "Style options" });
  const section = (name: string) => panel.getByRole("group", { name, exact: true });
  const pressed = (name: string) => section(name).locator("[aria-pressed=true]");

  await setElements(page, [{ ...box, strokeColor: "#d13f36" }, line]);
  await page.keyboard.press("v");
  await expect(panel).toBeHidden();
  await page.keyboard.press("l");
  await expect(section("Width")).toBeVisible();
  await expect(section("Fill")).toBeHidden();
  await page.keyboard.press("t");
  await expect(section("Width")).toBeHidden();
  await expect(pressed("Font size")).toHaveText("28");

  await page.keyboard.press("v");
  await drag(page, { x: 380, y: 150 }, { x: 650, y: 550 });
  await expect(section("Fill")).toBeVisible();
  await expect(pressed("Stroke")).toHaveCount(0);
  await expect(pressed("Width")).toHaveCount(1);
});

test("solid fills cover the inside, and sketchy ones leave gaps", async ({ page }) => {
  const plain = { ...box, fillColor: "#ffd24a" };
  const gaps = (fillStyle: "solid" | "sketchy") =>
    setElements(page, [{ ...plain, fillStyle }]).then(() =>
      page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const ctx = document.querySelector("canvas")!.getContext("2d")!;
        // The middle of the rectangle, where only the fill is.
        const { data } = ctx.getImageData(840, 440, 320, 160);
        return data.filter((value, i) => i % 4 === 2 && value > 200).length;
      }),
    );
  expect(await gaps("solid")).toBe(0);
  expect(await gaps("sketchy")).toBeGreaterThan(1000);
});

test("zoom to fit brings back a lost drawing", async ({ page }) => {
  const fit = page.getByRole("button", { name: "Zoom to fit" });
  await expect(fit).toBeDisabled();
  await setElements(page, [box, { ...line, x: 9000, y: -4000 }]);
  await setCamera(page, { x: 50_000, y: 50_000, zoom: 3 });
  await fit.click();
  const camera = await getCamera(page);
  for (const corner of [{ x: 400, y: 320 }, { x: 9200, y: -4000 }]) {
    const { x, y } = worldToScreen(corner, camera);
    expect(x).toBeGreaterThan(72);
    expect(x).toBeLessThan(1280 - 72);
    expect(y).toBeGreaterThan(72);
    expect(y).toBeLessThan(720 - 72);
  }
});

test.describe("with a mouse", () => {
  // Tooltips stay hidden on touchscreens, which the Chromium tests otherwise imitate.
  test.use({ hasTouch: false });

  test("hovering a button shows its name and shortcut, fully on screen", async ({ page }) => {
    await setElements(page, [box]);
    await page.keyboard.press("v");
    await page.mouse.click(500, 202);
    const tips: [button: string | RegExp, tip: string][] = [
      ["Select", "SelectV"],
      ["Rectangle", "RectangleR"],
      ["Ellipse", "EllipseO"],
      ["Line", "LineL"],
      ["Arrow", "ArrowA"],
      ["Pen", "PenP"],
      ["Text", "TextT"],
      ["Diamond", "DiamondD"],
      ["Sticky note", "Sticky noteN"],
      ["Eraser", "EraserE"],
      ["Laser pointer", "Laser pointerB"],
      ["Add picture", "Add pictureI"],
      ["Copy as picture", "Copy as picture"],
      ["Lock", "LockK"],
      ["Undo", "UndoCtrl/Cmd+Z"],
      ["Redo", "RedoCtrl/Cmd+Shift+Z"],
      ["Duplicate", "DuplicateCtrl/Cmd+D"],
      ["Board menu", "Board menu"],
      [/^Zoom is/, "Reset to 100%"],
      ["Zoom to fit", "Zoom to fit"],
    ];
    const visible = page.locator(".tooltip:visible");
    for (const [name, tip] of tips) {
      await page.getByRole("button", { name, exact: true }).hover();
      await expect(visible).toHaveText([tip]);
      const { x, y, width, height } = (await visible.boundingBox())!;
      expect(Math.min(x, y), tip).toBeGreaterThanOrEqual(0);
      expect(x + width, tip).toBeLessThanOrEqual(1280);
      expect(y + height, tip).toBeLessThanOrEqual(720);
    }
    await page.mouse.move(640, 400);
    await expect(visible).toHaveCount(0);
  });
});

test("nothing overlaps or runs off screen on small phones", async ({ page }) => {
  await setElements(page, [{ ...box, x: 60 }]);
  await page.keyboard.press("v");
  await page.mouse.click(160, 202);
  for (const width of [320, 360, 414, 559, 560, 699, 700, 740, 759, 760, 800, 899, 900, 1000, 1139, 1140]) {
    await page.setViewportSize({ width, height: 568 });
    const bars = page.locator(
      ".toolbar, .selection-actions, .history-controls, .style-toggle, .menu-toggle, .zoom-controls",
    );
    const boxes = (await bars.filter({ visible: true }).all()).map((bar) => bar.boundingBox());
    const rects = (await Promise.all(boxes)).map((rect) => rect!);
    expect(rects.length).toBeGreaterThanOrEqual(4);
    for (const [i, a] of rects.entries()) {
      expect(a.x, `${width}px`).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width, `${width}px`).toBeLessThanOrEqual(width);
      for (const b of rects.slice(i + 1)) {
        const apart =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        expect(apart, `overlap at ${width}px`).toBe(true);
      }
    }
  }
});

test("on a phone the panel opens from a button and stays on screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const panel = page.getByRole("group", { name: "Style options" });
  await expect(panel).toBeHidden();
  await pick(page, "Rectangle");
  await pick(page, "Style");
  await expect(panel).toBeInViewport({ ratio: 1 });
  await pick(page, "Green fill");
  await pick(page, "Style");
  await expect(panel).toBeHidden();
  await drag(page, { x: 80, y: 150 }, { x: 250, y: 300 });
  expect(await getElements(page)).toMatchObject([{ fillColor: "#8fd694" }]);
});

test("the menu fits on a phone held sideways", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 340 });
  await page.getByRole("button", { name: "Board menu" }).click();
  const menu = page.getByRole("group", { name: "Board menu options" });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await menu.getByRole("button", { name: "Keyboard shortcuts" }).click();
  await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
});
