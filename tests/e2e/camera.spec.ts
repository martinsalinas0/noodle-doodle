import { expect, test, type Page } from "@playwright/test";
import { screenToWorld } from "../../src/core/camera";
import type { Camera, Vec } from "../../src/core/types";

/** Reads the running app's store through the dev server, so the app needs no test hooks. */
function getCamera(page: Page): Promise<Camera> {
  return page.evaluate(async () => {
    const path = "/src/store/store.ts";
    const { useBoardStore } = await import(path);
    return useBoardStore.getState().camera;
  });
}

function expectClose(actual: Vec, expected: Vec) {
  expect(actual.x).toBeCloseTo(expected.x, 3);
  expect(actual.y).toBeCloseTo(expected.y, 3);
}

async function drag(page: Page, button: "left" | "middle") {
  await page.mouse.move(300, 300);
  await page.mouse.down({ button });
  await page.mouse.move(350, 280, { steps: 5 });
  await page.mouse.up({ button });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Drawing board")).toHaveAttribute("width", /\d{4}/);
});

test("the canvas fills the window at full pixel density, including after a resize", async ({
  page,
}) => {
  for (const viewport of [
    { width: 1000, height: 600 },
    { width: 700, height: 500 },
  ]) {
    await page.setViewportSize(viewport);
    const canvas = page.getByLabel("Drawing board");
    await expect(canvas).toHaveAttribute("width", String(viewport.width * 2));
    await expect(canvas).toHaveAttribute("height", String(viewport.height * 2));
    expect(await canvas.boundingBox()).toEqual({ x: 0, y: 0, ...viewport });
  }
});

test("dots have hard edges on a 2x screen", async ({ page }) => {
  await page.mouse.move(400, 300);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -13);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await getCamera(page)).zoom).toBeGreaterThan(1);

  const colors = await page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const canvas = document.querySelector("canvas")!;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    return new Set(new Uint32Array(data.buffer)).size;
  });
  // Only the background and the dot color: no blurred in-between pixels.
  expect(colors).toBe(2);
});

test("space-drag and middle-drag pan, and a plain drag does not", async ({ page }) => {
  await drag(page, "left");
  expect(await getCamera(page)).toEqual({ x: 0, y: 0, zoom: 1 });

  await page.keyboard.down("Space");
  await drag(page, "left");
  await page.keyboard.up("Space");
  expectClose(await getCamera(page), { x: -50, y: 20 });

  await drag(page, "middle");
  expectClose(await getCamera(page), { x: -100, y: 40 });
});

test("the wheel pans", async ({ page }) => {
  // Chromium divides synthetic wheel deltas by the emulated pixel ratio, so compare with
  // what the page actually received rather than what we sent.
  const received = page.evaluate(
    () =>
      new Promise<Vec>((resolve) =>
        window.addEventListener("wheel", (e) => resolve({ x: e.deltaX, y: e.deltaY }), {
          once: true,
        }),
      ),
  );
  await page.mouse.move(300, 300);
  await page.mouse.wheel(30, 80);
  const delta = await received;
  expect(delta.x).toBeGreaterThan(0);
  expect(delta.y).toBeGreaterThan(0);
  await expect.poll(() => getCamera(page)).toEqual({ ...delta, zoom: 1 });
});

for (const key of ["Control", "Meta"]) {
  test(`${key}-wheel zooms around the cursor and stops at the limits`, async ({ page }) => {
    const cursor = { x: 410, y: 230 };
    const anchor = screenToWorld(cursor, await getCamera(page));
    await page.mouse.move(cursor.x, cursor.y);
    await page.keyboard.down(key);

    for (const [delta, limit] of [
      [-100, 5],
      [100, 0.1],
    ] as const) {
      for (let i = 0; i < 20; i++) await page.mouse.wheel(0, delta);
      await expect.poll(async () => (await getCamera(page)).zoom).toBe(limit);
      expectClose(screenToWorld(cursor, await getCamera(page)), anchor);
    }
  });
}

test("a touch pinch zooms around its center, and one finger does nothing", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Multi-touch input needs the Chrome DevTools Protocol");
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: Vec[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints });

  await touch("touchStart", [{ x: 250, y: 300 }]);
  await touch("touchMove", [{ x: 280, y: 330 }]);
  await touch("touchEnd", []);
  expect(await getCamera(page)).toEqual({ x: 0, y: 0, zoom: 1 });

  await touch("touchStart", [{ x: 250, y: 300 }, { x: 350, y: 300 }]);
  for (let i = 1; i <= 5; i++) {
    await touch("touchMove", [{ x: 250 - i * 10, y: 300 }, { x: 350 + i * 10, y: 300 }]);
  }
  await touch("touchEnd", []);
  await expect.poll(async () => (await getCamera(page)).zoom).toBeCloseTo(2, 3);
  expectClose(screenToWorld({ x: 300, y: 300 }, await getCamera(page)), { x: 300, y: 300 });
});

test("a Safari trackpad pinch zooms around the cursor", async ({ page }) => {
  await page.evaluate(() => {
    const canvas = document.querySelector("canvas")!;
    const send = (type: string, scale: number) =>
      canvas.dispatchEvent(
        Object.assign(new Event(type, { cancelable: true }), {
          scale,
          clientX: 200,
          clientY: 100,
        }),
      );
    send("gesturestart", 1);
    send("gesturechange", 1.5);
    send("gesturechange", 2);
  });
  const camera = await getCamera(page);
  expect(camera.zoom).toBeCloseTo(2);
  expectClose(screenToWorld({ x: 200, y: 100 }, camera), { x: 200, y: 100 });
});
