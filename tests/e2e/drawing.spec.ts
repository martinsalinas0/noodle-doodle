import { expect, test, type Page } from "@playwright/test";
import { screenToWorld } from "../../src/core/camera";
import type { Vec } from "../../src/core/types";
import {
  expectClose,
  getCamera,
  getDraft,
  getElements,
  openBoard,
  setCamera,
  touchscreen,
} from "./helpers";

const TOOLS = ["Rectangle", "Ellipse", "Line", "Arrow", "Pen"];
const START = { x: 600, y: 400 };

const pick = (page: Page, tool: string) =>
  page.getByRole("button", { name: tool, exact: true }).click();

async function drag(page: Page, from: Vec, to: Vec) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

/** Waits for a frame, then finds the dark pixels on the canvas, in screen coordinates. */
function readInk(page: Page) {
  return page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const canvas = document.querySelector("canvas")!;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    let [left, top, right, bottom, hash] = [Infinity, Infinity, -Infinity, -Infinity, 0];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i]! > 120) continue;
      const x = ((i / 4) % canvas.width) / 2;
      const y = Math.floor(i / 4 / canvas.width) / 2;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      hash = (hash * 31 + i + data[i]!) | 0;
    }
    return { left, top, right, bottom, hash };
  });
}

test.beforeEach(({ page }) => openBoard(page));

for (const tool of TOOLS) {
  for (const camera of [
    { x: 0, y: 0, zoom: 1 },
    { x: -731.5, y: 412.25, zoom: 0.5 },
    { x: 2040, y: -999, zoom: 3 },
  ]) {
    test(`${tool} draws in every direction at ${camera.zoom * 100}% zoom`, async ({ page }) => {
      await pick(page, tool);
      for (const [dx, dy] of [
        [160, 120],
        [-160, 120],
        [160, -120],
        [-160, -120],
      ] as const) {
        const end = { x: START.x + dx, y: START.y + dy };
        await setCamera(page, camera);
        await drag(page, START, end);

        const element = (await getElements(page)).at(-1)!;
        const topLeft = { x: Math.min(START.x, end.x), y: Math.min(START.y, end.y) };
        expect(element.type).toBe(tool.toLowerCase());
        expectClose(element, screenToWorld(topLeft, camera));
        expect(element.width).toBeCloseTo(160 / camera.zoom, 3);
        expect(element.height).toBeCloseTo(120 / camera.zoom, 3);
        if ("points" in element) {
          const toWorld = (p: Vec) => ({ x: p.x + element.x, y: p.y + element.y });
          expectClose(toWorld(element.points[0]!), screenToWorld(START, camera));
          expectClose(toWorld(element.points.at(-1)!), screenToWorld(end, camera));
        }

        // The ink on the canvas is where the pointer went, give or take the sketchiness.
        const slack = 4 + 4 * camera.zoom;
        const ink = await readInk(page);
        expect(Math.abs(ink.left - topLeft.x)).toBeLessThan(slack);
        expect(Math.abs(ink.top - topLeft.y)).toBeLessThan(slack);
        expect(Math.abs(ink.right - topLeft.x - 160)).toBeLessThan(slack);
        expect(Math.abs(ink.bottom - topLeft.y - 120)).toBeLessThan(slack);

        await page.reload();
        await openBoard(page);
        await pick(page, tool);
      }
    });
  }
}

test("shapes look identical after redraws, panning, and adding more shapes", async ({ page }) => {
  for (const [i, tool] of TOOLS.entries()) {
    await pick(page, tool);
    await drag(page, { x: 100 + i * 200, y: 200 }, { x: 240 + i * 200, y: 320 });
  }
  const home = await getCamera(page);
  const before = await readInk(page);
  await setCamera(page, { x: 333, y: -77, zoom: 2.5 });
  expect((await readInk(page)).hash).not.toBe(before.hash);
  await setCamera(page, home);
  expect(await readInk(page)).toEqual(before);
});

test("shows a live preview that Shift constrains right away", async ({ page }) => {
  await pick(page, "Rectangle");
  await page.mouse.move(START.x, START.y);
  await page.mouse.down();
  await page.mouse.move(START.x - 100, START.y + 40, { steps: 3 });
  const preview = await getDraft(page);
  expect(preview).toMatchObject({ width: 100, height: 40 });
  expect((await readInk(page)).left).toBeLessThan(START.x - 90);

  await page.keyboard.down("Shift");
  expect(await getDraft(page)).toMatchObject({ x: 500, y: 400, width: 100, height: 100 });
  await page.keyboard.up("Shift");
  expect(await getDraft(page)).toEqual(preview);

  await page.keyboard.down("Shift");
  await page.mouse.up();
  await page.keyboard.up("Shift");
  // The finished shape is the previewed one, with the same sketch.
  expect(await getElements(page)).toEqual([{ ...preview, height: 100 }]);
  expect(await getDraft(page)).toBeNull();
});

test("Shift snaps lines to 45 degrees", async ({ page }) => {
  await pick(page, "Line");
  await page.keyboard.down("Shift");
  await drag(page, START, { x: 700, y: 409 });
  await drag(page, START, { x: 700, y: 490 });
  const [flat, diagonal] = await getElements(page);
  expect(flat!.height).toBe(0);
  expect(diagonal!.width).toBeCloseTo(diagonal!.height, 6);
});

test("clicks leave no shape behind, except a pen dot", async ({ page }) => {
  for (const tool of TOOLS.slice(0, 4)) {
    await pick(page, tool);
    await page.mouse.click(START.x, START.y);
  }
  expect(await getElements(page)).toEqual([]);
  await pick(page, "Pen");
  await page.mouse.click(START.x, START.y);
  expect(await getElements(page)).toHaveLength(1);
  expect((await readInk(page)).left).toBeGreaterThan(START.x - 6);
});

test("Escape and switching tools cancel the drawing in progress", async ({ page }) => {
  for (const key of ["Escape", "o"]) {
    await pick(page, "Arrow");
    await page.mouse.move(START.x, START.y);
    await page.mouse.down();
    await page.mouse.move(START.x + 90, START.y + 90);
    expect(await getDraft(page)).not.toBeNull();
    await page.keyboard.press(key);
    expect(await getDraft(page)).toBeNull();
    await page.mouse.move(START.x + 120, START.y + 90);
    await page.mouse.up();
    expect(await getElements(page)).toEqual([]);
  }
});

test("letter keys switch tools, and Space still pans after clicking a button", async ({
  page,
}) => {
  for (const [key, tool] of [
    ["r", "Rectangle"],
    ["o", "Ellipse"],
    ["l", "Line"],
    ["a", "Arrow"],
    ["p", "Pen"],
  ] as const) {
    await page.keyboard.press(key);
    await expect(page.getByRole("button", { name: tool, exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }

  await pick(page, "Rectangle");
  await page.keyboard.down("Space");
  await drag(page, START, { x: 650, y: 420 });
  await page.keyboard.up("Space");
  expectClose(await getCamera(page), { x: -50, y: -20 });
  expect(await getElements(page)).toEqual([]);
});

test.describe("touch", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Needs the Chrome DevTools Protocol");

  test("one finger draws with every tool", async ({ page }) => {
    const touch = await touchscreen(page);
    for (const [i, tool] of TOOLS.entries()) {
      await pick(page, tool);
      await touch("touchStart", [START]);
      await touch("touchMove", [{ x: 560, y: 430 }]);
      await touch("touchMove", [{ x: 500, y: 480 }]);
      await touch("touchEnd", []);
      await expect.poll(async () => (await getElements(page)).length).toBe(i + 1);
      const element = (await getElements(page)).at(-1)!;
      expect(element).toMatchObject({ x: 500, y: 400, width: 100, height: 80 });
    }
    expect(await getCamera(page)).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  test("a second finger turns a stroke into a pinch", async ({ page }) => {
    const touch = await touchscreen(page);
    await touch("touchStart", [{ x: 400, y: 300 }]);
    await touch("touchMove", [{ x: 420, y: 300 }]);
    expect(await getDraft(page)).not.toBeNull();
    await touch("touchStart", [{ x: 420, y: 300 }, { x: 520, y: 300 }]);
    expect(await getDraft(page)).toBeNull();
    await touch("touchMove", [{ x: 370, y: 300 }, { x: 570, y: 300 }]);
    await touch("touchEnd", []);
    expect((await getCamera(page)).zoom).toBeCloseTo(2, 3);
    expect(await getElements(page)).toEqual([]);
  });
});
