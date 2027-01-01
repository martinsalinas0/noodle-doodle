import { expect, test, type Page } from "@playwright/test";
import { worldToScreen } from "../../src/core/camera";
import {
  createBox,
  createIdentity,
  createLine,
  createPen,
  DEFAULT_STYLE,
} from "../../src/core/elements";
import type { DoodleElement } from "../../src/core/types";
import {
  drag,
  expectClose,
  getElements,
  getPreview,
  getSelectedIds,
  openBoard,
  pick,
  setCamera,
  setElements,
  touchscreen,
} from "./helpers";

const named = (id: string, element: DoodleElement): DoodleElement => ({ ...element, id });
const identity = createIdentity(DEFAULT_STYLE);
const filled = { ...identity, fillColor: "#ffd966" };

const hollow = named("hollow", createBox("rectangle", identity, { x: 200, y: 200 }, { x: 400, y: 320 }));
const under = named("under", createBox("rectangle", filled, { x: 500, y: 200 }, { x: 700, y: 320 }));
const over = named("over", createBox("ellipse", filled, { x: 600, y: 240 }, { x: 800, y: 400 }));
const arrow = named("arrow", createLine("arrow", identity, { x: 200, y: 450 }, { x: 400, y: 550 }));
const squiggle = named(
  "squiggle",
  createPen(identity, [{ x: 500, y: 500 }, { x: 550, y: 600 }, { x: 600, y: 500 }, { x: 700, y: 580 }]),
);
const all = [hollow, under, over, arrow, squiggle];

const byId = async (page: Page, id: string) =>
  (await getElements(page)).find((element) => element.id === id)!;
const order = async (page: Page) => (await getElements(page)).map(({ id }) => id).join(" ");

function expectBounds(element: DoodleElement, x: number, y: number, width: number, height: number) {
  expectClose(element, { x, y });
  expectClose({ x: element.width, y: element.height }, { x: width, y: height });
}

test.beforeEach(async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("v");
  await setElements(page, all);
});

test("click selects the topmost element, and empty space deselects", async ({ page }) => {
  await page.mouse.click(650, 300);
  expect(await getSelectedIds(page)).toEqual(["over"]);
  await page.mouse.click(520, 300);
  expect(await getSelectedIds(page)).toEqual(["under"]);
  await page.mouse.click(300, 260); // the middle of the hollow rectangle
  expect(await getSelectedIds(page)).toEqual([]);
  await page.mouse.click(300, 202);
  expect(await getSelectedIds(page)).toEqual(["hollow"]);
  await page.keyboard.press("Escape");
  expect(await getSelectedIds(page)).toEqual([]);
});

test("the click tolerance is the same number of pixels at any zoom", async ({ page }) => {
  for (const zoom of [0.25, 1, 4]) {
    const camera = { x: 300 - 640 / zoom, y: 200 - 300 / zoom, zoom };
    await setCamera(page, camera);
    const edge = worldToScreen({ x: 300, y: 200 }, camera);
    await page.mouse.click(edge.x, edge.y - 5 - zoom);
    expect(await getSelectedIds(page)).toEqual(["hollow"]);
    await page.keyboard.press("Escape");
    await page.mouse.click(edge.x, edge.y - 8 - zoom);
    expect(await getSelectedIds(page)).toEqual([]);
  }
});

test("shift-click adds and removes", async ({ page }) => {
  await page.mouse.click(520, 300);
  await page.keyboard.down("Shift");
  await page.mouse.click(300, 500);
  expect((await getSelectedIds(page)).sort()).toEqual(["arrow", "under"]);
  await page.mouse.click(520, 300);
  expect(await getSelectedIds(page)).toEqual(["arrow"]);
  await page.keyboard.up("Shift");
});

test("a selection box picks what it fully encloses, in any direction", async ({ page }) => {
  await drag(page, { x: 180, y: 180 }, { x: 650, y: 340 });
  expect(await getSelectedIds(page)).toEqual(["hollow"]);
  await page.keyboard.down("Shift");
  await drag(page, { x: 720, y: 620 }, { x: 180, y: 430 });
  await page.keyboard.up("Shift");
  expect((await getSelectedIds(page)).sort()).toEqual(["arrow", "hollow", "squiggle"]);
  expect(await getElements(page)).toEqual(all);
});

test("dragging moves the whole selection, at any zoom", async ({ page }) => {
  await page.mouse.click(520, 300);
  await page.keyboard.down("Shift");
  await page.mouse.click(300, 500);
  await page.keyboard.up("Shift");
  await drag(page, { x: 520, y: 300 }, { x: 560, y: 270 });
  expectBounds(await byId(page, "under"), 540, 170, 200, 120);
  expectBounds(await byId(page, "arrow"), 240, 420, 200, 100);
  expect(await byId(page, "over")).toEqual(over);

  // An unselected element can be dragged in one go. Alone, so it has nothing to snap to.
  await setElements(page, [over]);
  await setCamera(page, { x: 0, y: 0, zoom: 0.5 });
  await drag(page, { x: 375, y: 160 }, { x: 395, y: 180 });
  expect(await getSelectedIds(page)).toEqual(["over"]);
  expectBounds(await byId(page, "over"), 640, 280, 200, 160);
});

test("a hollow shape can be dragged by its middle once selected", async ({ page }) => {
  await page.mouse.click(300, 202);
  await drag(page, { x: 300, y: 260 }, { x: 330, y: 270 });
  expectBounds(await byId(page, "hollow"), 230, 210, 200, 120);
});

test("resizing follows the handle and flips past the opposite edge", async ({ page }) => {
  await page.mouse.click(300, 202);
  await drag(page, { x: 408, y: 328 }, { x: 458, y: 358 });
  expectBounds(await byId(page, "hollow"), 200, 200, 250, 150);
  await drag(page, { x: 458, y: 358 }, { x: 108, y: 108 });
  expectBounds(await byId(page, "hollow"), 100, 100, 100, 100);

  await page.mouse.click(500, 500);
  await drag(page, { x: 708, y: 550 }, { x: 308, y: 550 });
  const flipped = await byId(page, "squiggle");
  expectBounds(flipped, 300, 500, 200, 100);
  expect("points" in flipped && flipped.points[0]!.x).toBeCloseTo(200, 3);
});

test("several elements resize together", async ({ page }) => {
  await setElements(page, [hollow, arrow, under]);
  await page.mouse.click(300, 202);
  await page.keyboard.down("Shift");
  await page.mouse.click(300, 500);
  await page.keyboard.up("Shift");
  await drag(page, { x: 408, y: 558 }, { x: 508, y: 708 });
  expectBounds(await byId(page, "hollow"), 200, 200, 300, 120 * (500 / 350));
  expectBounds(await byId(page, "arrow"), 200, 200 + 250 * (500 / 350), 300, 100 * (500 / 350));
  expect(await byId(page, "under")).toEqual(under);
});

test("lines have endpoint handles that can cross over", async ({ page }) => {
  await page.mouse.click(300, 500);
  await drag(page, { x: 400, y: 550 }, { x: 150, y: 400 });
  const moved = await byId(page, "arrow");
  expectBounds(moved, 150, 400, 50, 50);
  expect("points" in moved && moved.points[0]).toEqual({ x: 50, y: 50 });
});

test("Escape cancels a move but keeps the selection", async ({ page }) => {
  await page.mouse.move(520, 300);
  await page.mouse.down();
  await page.mouse.move(600, 350);
  await page.mouse.up();
  const before = await getElements(page);
  await page.mouse.down();
  await page.mouse.move(700, 450);
  expect(await getPreview(page)).not.toBeNull();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await getPreview(page)).toBeNull();
  expect(await getElements(page)).toEqual(before);
  expect(await getSelectedIds(page)).toEqual(["under"]);
});

test("deleting during a drag does not bring the element back", async ({ page }) => {
  await page.mouse.move(520, 300);
  await page.mouse.down();
  await page.mouse.move(600, 350);
  await page.keyboard.press("Delete");
  await page.mouse.move(620, 360);
  await page.mouse.up();
  expect(await order(page)).toBe("hollow over arrow squiggle");
  expect(await getSelectedIds(page)).toEqual([]);
});

test("duplicate, reorder, and delete work from buttons and keys", async ({ page }) => {
  const actions = page.getByRole("toolbar", { name: "Selection actions" });
  await expect(actions).toBeHidden();
  await page.mouse.click(520, 300);

  await pick(page, "Bring to front");
  expect(await order(page)).toBe("hollow over arrow squiggle under");
  await pick(page, "Send to back");
  expect(await order(page)).toBe("under hollow over arrow squiggle");

  await page.keyboard.press("ControlOrMeta+d");
  const copy = (await getElements(page)).at(-1)!;
  expect(copy).toEqual({ ...under, id: copy.id, x: 516, y: 216 });
  expect(await getSelectedIds(page)).toEqual([copy.id]);
  await page.keyboard.press("Backspace");
  expect(await order(page)).toBe("under hollow over arrow squiggle");

  // With nothing selected, Backspace must not make the browser leave the page.
  await page.keyboard.press("Backspace");
  expect(await getElements(page)).toHaveLength(5);

  await page.mouse.click(520, 300);
  await pick(page, "Duplicate");
  await pick(page, "Delete");
  expect(await getElements(page)).toHaveLength(5);
  await expect(actions).toBeHidden();
});

test("the cursor shows what a drag would do", async ({ page }) => {
  const board = page.getByLabel("Drawing board");
  await page.mouse.click(300, 202);
  for (const [x, y, cursor] of [
    [408, 328, "nwse-resize"],
    [300, 192, "ns-resize"],
    [520, 300, "move"],
    [1000, 600, "default"],
  ] as const) {
    await page.mouse.move(x, y);
    await expect(board).toHaveCSS("cursor", cursor);
  }
  await page.keyboard.press("r");
  await expect(board).toHaveCSS("cursor", "crosshair");
  expect(await getSelectedIds(page)).toEqual([]);
});

test("touch can select, move, and resize", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Needs the Chrome DevTools Protocol");
  const touch = await touchscreen(page);
  const swipe = async (x: number, y: number, dx: number, dy: number) => {
    await touch("touchStart", [{ x, y }]);
    await touch("touchMove", [{ x: x + dx / 2, y: y + dy / 2 }]);
    await touch("touchMove", [{ x: x + dx, y: y + dy }]);
    await touch("touchEnd", []);
  };
  await swipe(520, 300, 40, 20);
  expect(await getSelectedIds(page)).toEqual(["under"]);
  expectBounds(await byId(page, "under"), 540, 220, 200, 120);
  await swipe(530, 210, -50, -40);
  expectBounds(await byId(page, "under"), 490, 180, 250, 160);
});
