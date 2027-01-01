import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { createBox, createIdentity, createText, DEFAULT_STYLE } from "../../src/core/elements";
import type { DoodleElement, Vec } from "../../src/core/types";
import { expectClose, getCamera, getElements, openBoard, pick, setElements, touchscreen } from "./helpers";

const identity = createIdentity(DEFAULT_STYLE);
const boxAt = (id: string, x: number, y: number): DoodleElement => ({
  ...createBox("rectangle", identity, { x, y }, { x: x + 60, y: y + 40 }), id,
});
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const press = (page: Page, id: string[]) =>
  page.evaluate(async (ids) => {
    const path = "/src/store/store.ts";
    const { useBoardStore } = await import(path);
    useBoardStore.getState().setTool("select");
    useBoardStore.getState().select(ids);
  }, id);

const list = [
  ["iPhone SE", devices["iPhone SE (3rd gen)"]], ["iPhone", devices["iPhone 15"]],
  ["iPhone sideways", devices["iPhone 15 landscape"]], ["iPad Mini", devices["iPad Mini"]],
  ["iPad sideways", devices["iPad Pro 11 landscape"]],
] as const;

for (const [name, device] of list) {
  test.describe(name, () => {
    const { viewport, hasTouch, isMobile, userAgent } = device!;
    test.use({ viewport, hasTouch, isMobile, userAgent });

    test("every button is big enough, on screen, and clear of the others", async ({ page }) => {
      await openBoard(page);
      const board = [boxAt("a", 30, 200), boxAt("b", 130, 200), boxAt("c", 230, 200)];
      await setElements(page, board);
      await press(page, ["a", "b", "c"]);
      const size = viewport!;
      const check = async (buttons: Locator, smallest: number) => {
        const all = await buttons.filter({ visible: true }).all();
        expect(all.length).toBeGreaterThan(0);
        const rects = await Promise.all(all.map(async (one) => (await one.boundingBox())!));
        rects.forEach((a, index) => {
          const label = `${name}: button ${index} of ${rects.length}`;
          expect(Math.min(a.width, a.height), label).toBeGreaterThanOrEqual(smallest);
          expect(Math.min(a.x, a.y), label).toBeGreaterThanOrEqual(0);
          expect(a.x + a.width, label).toBeLessThanOrEqual(size.width);
          expect(a.y + a.height, label).toBeLessThanOrEqual(size.height);
          for (const b of rects.slice(index + 1)) {
            const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
            expect(apart, `${label} overlaps another`).toBe(true);
          }
        });
      };
      await check(page.locator(".icon-button"), 40);
      await button(page, "Line up").tap();
      await expect(button(page, "Space out up and down")).toBeInViewport({ ratio: 1 });
      await check(page.locator(".arrange-panel .icon-button"), 43);
      await button(page, "Line up").tap();

      const panel = page.getByRole("group", { name: "Style options" });
      if (!(await panel.isVisible())) await button(page, "Style").tap();
      await expect(panel).toBeInViewport({ ratio: 1 });
      await button(page, "Green fill").tap();
      expect((await getElements(page)).map(({ fillColor }) => fillColor)).toEqual(Array(3).fill("#8fd694"));

      await button(page, "Board menu").tap();
      await expect(page.getByRole("group", { name: "Board menu options" })).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => [window.scrollX, window.scrollY, document.documentElement.scrollWidth])).toEqual([0, 0, size.width]);
    });
  });
}

test.describe("on an iPhone", () => {
  const { viewport, hasTouch, isMobile, userAgent } = devices["iPhone 15"]!;
  test.use({ viewport, hasTouch, isMobile, userAgent });

  /** Makes the page believe that a keyboard covers the bottom. */
  const setKeyboard = (page: Page, height: number) =>
    page.evaluate((height) => {
      const view = window.visualViewport!;
      Object.defineProperty(view, "height", { configurable: true, value: window.innerHeight - height });
      view.dispatchEvent(new Event("resize"));
    }, height);

  test("the keyboard never covers the text, and the view comes back afterward", async ({ page }) => {
    await openBoard(page);
    await pick(page, "Text");
    await page.touchscreen.tap(120, 520);
    const editor = page.getByRole("textbox", { name: "Text", exact: true });
    await expect(editor).toBeFocused();
    const before = await getCamera(page);
    await setKeyboard(page, 300);
    const limit = viewport.height - 300;
    const bottom = async () => {
      const { y, height } = (await editor.boundingBox())!;
      return y + height;
    };
    await expect.poll(bottom).toBeLessThan(limit);
    await page.keyboard.type("one\ntwo\nthree\nfour");
    await expect.poll(bottom).toBeLessThan(limit);
    await page.keyboard.press("Escape");
    await setKeyboard(page, 0);
    expect(await getCamera(page)).toEqual(before);
    expect(await getElements(page)).toMatchObject([{ text: "one\ntwo\nthree\nfour" }]);
  });

  test("found text is shown above the keyboard, and the search isn't zoomed in on", async ({ page }) => {
    await openBoard(page);
    await setElements(page, [{ ...createText(identity, { x: 2000, y: 2000 }), text: "hidden gem", width: 120 }]);
    await button(page, "Board menu").tap();
    await page.getByRole("button", { name: "Find text" }).tap();
    const field = page.getByRole("textbox", { name: "Find text on the board" });
    await expect(field).toBeFocused();
    expect(await field.evaluate((one) => parseFloat(getComputedStyle(one).fontSize))).toBeGreaterThanOrEqual(16);
    await setKeyboard(page, 300);
    await page.keyboard.type("gem");
    const camera = await getCamera(page);
    expect((2000 - camera.y) * camera.zoom).toBeCloseTo((viewport.height - 300) / 2, 0);
  });

  test("files go through the share sheet, and closing it is fine", async ({ page }) => {
    await openBoard(page);
    await setElements(page, [boxAt("a", 100, 250)]);
    let downloads = 0;
    page.on("download", () => downloads++);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 5 });
      Object.assign(window, { shared: [] });
      navigator.canShare = () => true;
      navigator.share = async (data) => {
        (window as unknown as { shared: string[] }).shared.push(data!.files![0]!.name);
        throw new DOMException("Closed", "AbortError");
      };
    });
    await button(page, "Board menu").tap();
    await page.getByRole("button", { name: "Export board file" }).tap();
    await button(page, "Board menu").tap();
    await page.getByRole("button", { name: "Save a picture" }).tap();
    await button(page, "Save picture (PNG)").tap();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { shared: string[] }).shared))
      .toEqual(["noodle-doodle.json", "noodle-doodle.png"]);
    expect(downloads).toBe(0);
    await expect(page.locator(".notices p")).toHaveCount(0);
  });

  test("the style panel gets out of the way of drawing", async ({ page }) => {
    await openBoard(page);
    await button(page, "Style").tap();
    const panel = page.getByRole("group", { name: "Style options" });
    await expect(panel).toBeVisible();
    await page.touchscreen.tap(40, 250);
    await expect(panel).toBeHidden();
  });

  test("the menu can show everything", async ({ page }) => {
    await openBoard(page);
    await setElements(page, [boxAt("a", 5000, 5000)]);
    await button(page, "Board menu").tap();
    await button(page, "Show everything").tap();
    const camera = await getCamera(page);
    expectClose({ x: (5030 - camera.x) * camera.zoom, y: (5020 - camera.y) * camera.zoom }, { x: viewport.width / 2, y: viewport.height / 2 });
  });
});

test.describe("with a stylus", () => {
  test.use({ hasTouch: true });
  test.skip(({ browserName }) => browserName !== "chromium", "A stylus needs the Chrome DevTools Protocol");

  const stylus = async (page: Page) => {
    const cdp = await page.context().newCDPSession(page);
    return (type: "mousePressed" | "mouseMoved" | "mouseReleased", { x, y }: Vec) =>
      cdp.send("Input.dispatchMouseEvent", {
        type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: "pen", force: 0.5,
      });
  };

  test("the palm never draws or moves the board, and one finger moves it", async ({ page }) => {
    await openBoard(page);
    await pick(page, "Pen");
    const pen = await stylus(page);
    const touch = await touchscreen(page);
    const before = await getCamera(page);
    // The palm lands first, and shifts while drawing.
    await touch("touchStart", [{ x: 700, y: 500 }]);
    await pen("mousePressed", { x: 500, y: 300 });
    await touch("touchMove", [{ x: 720, y: 520 }]);
    await pen("mouseMoved", { x: 560, y: 320 });
    await pen("mouseMoved", { x: 600, y: 300 });
    await touch("touchMove", [{ x: 740, y: 540 }]);
    await pen("mouseReleased", { x: 600, y: 300 });
    await touch("touchEnd", []);
    const drawn = await getElements(page);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toMatchObject({ type: "pen", x: 500, width: 100 });
    expect(await getCamera(page)).toEqual(before);
    await expect(page.getByRole("alert")).toContainText("one finger moves the board");

    const swipe = async () => {
      await touch("touchStart", [{ x: 700, y: 400 }]);
      await touch("touchMove", [{ x: 740, y: 430 }]);
      await touch("touchEnd", []);
    };
    await swipe();
    expect(await getElements(page)).toHaveLength(1);
    expectClose(await getCamera(page), { x: before.x - 40, y: before.y - 30 });

    await button(page, "Board menu").click();
    await page.getByLabel("Draw with a finger").check();
    await page.keyboard.press("Escape");
    await swipe();
    expect(await getElements(page)).toHaveLength(2);
  });
});
