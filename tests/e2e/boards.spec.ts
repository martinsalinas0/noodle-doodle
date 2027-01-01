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
import type { DoodleElement } from "../../src/core/types";
import { getCamera, getElements, getSelectedIds, openBoard, setCamera, setElements } from "./helpers";

const identity = createIdentity(DEFAULT_STYLE);
const box: DoodleElement = {
  ...createBox("rectangle", { ...identity, fillColor: "#ffd24a" }, { x: 400, y: 200 }, { x: 600, y: 320 }),
  id: "box",
};
const small: DoodleElement = {
  ...createBox("ellipse", identity, { x: 700, y: 400 }, { x: 760, y: 440 }),
  id: "small",
};

const menu = async (page: Page, item: string) => {
  await page.getByRole("button", { name: "Board menu" }).click();
  const section = page.getByRole("button", { name: "Save a picture" });
  if (/^Save/.test(item) && (await section.getAttribute("aria-expanded")) === "false") {
    await section.click();
  }
  await page.getByRole("button", { name: item }).click();
};
const dialog = (page: Page) => page.getByRole("dialog", { name: "Your boards" });
const names = (page: Page) => dialog(page).locator(".board-name").allTextContents();
async function download(page: Page, item: string): Promise<Buffer> {
  const [file] = await Promise.all([page.waitForEvent("download"), menu(page, item)]);
  return readFile(await file.path());
}

/** A PNG with a red left half and a transparent right half. */
const makePng = async (page: Page, width = 200, height = 100): Promise<Buffer> => {
  const data = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ff0000";
      ctx.fillRect(0, 0, w / 2, h);
      return canvas.toDataURL("image/png").split(",")[1]!;
    },
    [width, height] as const,
  );
  return Buffer.from(data, "base64");
};
const addPicture = async (page: Page, buffer: Buffer, name = "a.png", mimeType = "image/png") => {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Add picture" }).click(),
  ]);
  await chooser.setFiles({ name, mimeType, buffer });
};
const pixel = (page: Page, x: number, y: number) =>
  page.evaluate(
    async ([px, py]) => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const ctx = document.querySelector("canvas")!.getContext("2d")!;
      return [...ctx.getImageData(px * 2, py * 2, 1, 1).data];
    },
    [x, y] as const,
  );

/** Saving a picture may shift its colors very slightly. */
const expectRed = (page: Page) =>
  expect
    .poll(async () => {
      const [red = 0, green = 255, blue = 255] = await pixel(page, 590, 360);
      return red > 245 && green < 10 && blue < 10;
    })
    .toBe(true);

test.beforeEach(({ page }) => openBoard(page));

test.describe("several boards", () => {
  test("keep their own drawing and view, also after a refresh", async ({ page }) => {
    await setElements(page, [box]);
    await setCamera(page, { x: 11, y: 22, zoom: 1.5 });
    await menu(page, "Boards…");
    expect(await names(page)).toEqual(["My board"]);
    await dialog(page).getByRole("button", { name: "New board" }).click();
    expect(await getElements(page)).toEqual([]);
    expect(await getCamera(page)).toEqual({ x: 0, y: 0, zoom: 1 });
    await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();

    await setElements(page, [small]);
    await page.reload();
    await openBoard(page);
    expect(await getElements(page)).toEqual([small]);

    await menu(page, "Boards…");
    expect(await names(page)).toEqual(["My board", "Board 2"]);
    await dialog(page).getByRole("button", { name: "My board", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await getElements(page)).toEqual([box]);
    expect(await getCamera(page)).toEqual({ x: 11, y: 22, zoom: 1.5 });
    await page.keyboard.press("ControlOrMeta+z");
    expect(await getElements(page)).toEqual([box]);
  });

  test("can be renamed and deleted, but not down to none", async ({ page }) => {
    await setElements(page, [box]);
    await menu(page, "Boards…");
    await expect(dialog(page).getByRole("button", { name: "Delete My board" })).toBeDisabled();
    await dialog(page).getByRole("button", { name: "New board" }).click();
    await setElements(page, [small]);

    await menu(page, "Boards…");
    await dialog(page).getByRole("button", { name: "Rename Board 2" }).click();
    await page.keyboard.type("Recipes");
    await page.keyboard.press("Enter");
    expect(await names(page)).toEqual(["My board", "Recipes"]);

    // Keeping it is the default, and deleting the open board opens another.
    await dialog(page).getByRole("button", { name: "Delete Recipes" }).click();
    await expect(dialog(page).getByRole("button", { name: "Keep" })).toBeFocused();
    await page.keyboard.press("Enter");
    expect(await names(page)).toEqual(["My board", "Recipes"]);
    await dialog(page).getByRole("button", { name: "Delete Recipes" }).dblclick();
    expect(await names(page)).toEqual(["My board", "Recipes"]);
    await dialog(page).getByRole("button", { name: "Delete Recipes" }).click();
    await dialog(page).getByRole("button", { name: "Delete", exact: true }).click();
    expect(await names(page)).toEqual(["My board"]);
    expect(await getElements(page)).toEqual([box]);
    await page.reload();
    await openBoard(page);
    expect(await getElements(page)).toEqual([box]);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    expect(keys.filter((key) => key.startsWith("noodle-doodle:board:"))).toEqual([]);
  });

  test("deleting the very first board keeps the others", async ({ page }) => {
    await setElements(page, [box]);
    await menu(page, "Boards…");
    await dialog(page).getByRole("button", { name: "New board" }).click();
    await setElements(page, [small]);
    await menu(page, "Boards…");
    await dialog(page).getByRole("button", { name: "Delete My board" }).click();
    await dialog(page).getByRole("button", { name: "Delete", exact: true }).click();
    expect(await names(page)).toEqual(["Board 2"]);
    await page.reload();
    await openBoard(page);
    expect(await getElements(page)).toEqual([small]);
    await menu(page, "Boards…");
    expect(await names(page)).toEqual(["Board 2"]);
  });

  test("are found again if the list of names is lost", async ({ page }) => {
    await menu(page, "Boards…");
    await dialog(page).getByRole("button", { name: "New board" }).click();
    await page.evaluate(() => localStorage.setItem("noodle-doodle:boards", "{broken"));
    await page.reload();
    await openBoard(page);
    await menu(page, "Boards…");
    expect(await names(page)).toEqual(["My board", "Untitled board"]);
  });

  test("a board that can't be saved stays open", async ({ page }) => {
    await menu(page, "Boards…");
    await dialog(page).getByRole("button", { name: "New board" }).click();
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error("Full");
      };
    });
    await setElements(page, [box]);
    await menu(page, "Boards…");
    await dialog(page).getByRole("button", { name: "My board", exact: true }).click();
    await expect(page.getByText("has to stay open")).toBeVisible();
    expect(await getElements(page)).toEqual([box]);
  });

  test("each tab keeps its own board", async ({ page, context }) => {
    await setElements(page, [box]);
    await page.waitForTimeout(500);
    const other = await context.newPage();
    await openBoard(other);
    expect(await getElements(other)).toEqual([box]);
    await menu(other, "Boards…");
    await dialog(other).getByRole("button", { name: "New board" }).click();
    await setElements(other, [small]);
    await page.reload();
    await openBoard(page);
    expect(await getElements(page)).toEqual([box]);
    await menu(page, "Boards…");
    expect(await names(page)).toEqual(["My board", "Board 2"]);
  });
});

test.describe("pictures", () => {
  test("can be added, survive a refresh, and travel in board files", async ({ page }) => {
    await addPicture(page, await makePng(page));
    await expect.poll(() => getElements(page)).toHaveLength(1);
    const [picture] = await getElements(page);
    expect(picture).toMatchObject({ type: "image", x: 540, y: 310, width: 200, height: 100 });
    expect(await getSelectedIds(page)).toEqual([picture!.id]);
    await page.keyboard.press("Escape");
    await expectRed(page);
    // Still see-through where it was.
    expect((await pixel(page, 691, 363))[2]).toBeGreaterThan(180);

    await page.reload();
    await openBoard(page);
    await expectRed(page);

    const file = await download(page, "Export board file");
    const { images } = JSON.parse(file.toString()) as { images: Record<string, string> };
    expect(Object.keys(images)).toHaveLength(1);
    // As if in another browser.
    await page.evaluate(async () => {
      localStorage.clear();
      sessionStorage.clear();
      await new Promise((done) => {
        const request = indexedDB.deleteDatabase("noodle-doodle");
        request.onsuccess = request.onerror = request.onblocked = done;
      });
    });
    await setElements(page, []);
    await page.reload();
    await openBoard(page);
    await page.getByLabel("Board file to import").setInputFiles({
      name: "board.json",
      mimeType: "application/json",
      buffer: file,
    });
    await expect.poll(() => getElements(page)).toHaveLength(1);
    await setCamera(page, { x: 0, y: 0, zoom: 1 });
    await expectRed(page);
  });

  test("keep their proportions from a corner, and only offer opacity", async ({ page }) => {
    await addPicture(page, await makePng(page));
    await expect.poll(() => getElements(page)).toHaveLength(1);
    await page.mouse.move(748, 418);
    await page.mouse.down();
    await page.mouse.move(848, 430, { steps: 4 });
    await page.mouse.up();
    const [picture] = await getElements(page);
    expect(picture!.width / picture!.height).toBeCloseTo(2, 5);
    expect(picture!.width).toBeCloseTo(300, 3);
    const panel = page.getByRole("group", { name: "Style options" });
    await expect(panel.getByRole("group")).toHaveCount(1);
  });

  test("big ones are made smaller, and other files are refused", async ({ page }) => {
    await addPicture(page, await makePng(page, 5000, 1000));
    await expect.poll(() => getElements(page)).toHaveLength(1);
    const size = await page.evaluate(async () => {
      const path = "/src/render/pictures.ts";
      const { getPicture } = await import(path);
      const store = "/src/store/store.ts";
      const { useBoardStore } = await import(store);
      const { naturalWidth, naturalHeight } = getPicture(
        useBoardStore.getState().elements[0].imageId,
      );
      return [naturalWidth, naturalHeight];
    });
    expect(size).toEqual([2000, 400]);

    await addPicture(page, Buffer.from("not a picture"), "fake.png");
    await expect(page.getByRole("alert")).toContainText("fake.png");
    expect(await getElements(page)).toHaveLength(1);
  });

  test("can be dropped onto the board, where they land", async ({ page }) => {
    const data = (await makePng(page)).toString("base64");
    await page.evaluate(async (base64) => {
      const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([blob], "dropped.png", { type: "image/png" }));
      document
        .querySelector("canvas")!
        .dispatchEvent(
          new DragEvent("drop", { dataTransfer, clientX: 400, clientY: 500, bubbles: true, cancelable: true }),
        );
    }, data);
    await expect.poll(() => getElements(page)).toHaveLength(1);
    expect((await getElements(page))[0]).toMatchObject({ x: 300, y: 450 });
  });

  test("a picture in the clipboard can be pasted", async ({ page }) => {
    const data = (await makePng(page)).toString("base64");
    await page.evaluate(async (base64) => {
      const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([blob], "image.png", { type: "image/png" }));
      document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true }));
    }, data);
    await expect.poll(() => getElements(page)).toHaveLength(1);
  });
});

test.describe("exporting", () => {
  const board: DoodleElement[] = [
    box,
    small,
    { ...createBox("diamond", identity, { x: 200, y: 400 }, { x: 320, y: 480 }), strokeStyle: "dashed" },
    createLine("arrow", identity, { x: 400, y: 450 }, { x: 600, y: 520 }),
    createPen(identity, [{ x: 800, y: 200 }, { x: 850, y: 260 }, { x: 900, y: 210 }]),
    { ...createText(identity, { x: 420, y: 260 }), text: "Ag & <b>\nnoodles", width: 120, height: 78.4 },
    { ...createBox("note", identity, { x: 950, y: 150 }, { x: 1100, y: 300 }), fillColor: "#8fd694", angle: 0.3 },
    { ...createLine("arrow", identity, { x: 650, y: 150 }, { x: 780, y: 320 }), route: "curved", bend: 0.5 },
    { ...createLine("arrow", identity, { x: 850, y: 350 }, { x: 1000, y: 500 }), route: "elbow" },
    { ...createText(identity, { x: 950, y: 400 }), text: "right\nto the side", width: 130, height: 78.4, textAlign: "right", angle: -0.4 },
  ];
  /** The colors of a picture drawn at 2x, and its size. */
  const rasterize = (page: Page, file: Buffer, type: string) =>
    page.evaluate(
      async ({ data, mime }) => {
        const image = new Image();
        image.src = `data:${mime};base64,${data}`;
        await image.decode();
        // Fonts inside an SVG may be ready only a moment later.
        await new Promise((done) => setTimeout(done, 200));
        const scale = mime.includes("svg") ? 2 : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(image.width * scale);
        canvas.height = Math.floor(image.height * scale);
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const { data: pixels } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return {
          width: canvas.width,
          height: canvas.height,
          red: Array.from({ length: pixels.length / 4 }, (_, i) => pixels[i * 4]!),
        };
      },
      { data: file.toString("base64"), mime: type },
    );

  test("the SVG looks the same as the PNG", async ({ page, browserName }) => {
    await page.evaluate(() => document.fonts.load("28px 'Patrick Hand'"));
    await setElements(page, board);
    const svg = await download(page, "Save sharp picture");
    const text = svg.toString();
    expect(text).toContain("Ag &amp; &lt;b&gt;");
    expect(text).toContain("data:font/woff2;base64,");
    expect(text).not.toContain("http://localhost");
    const a = await rasterize(page, await download(page, "Save picture"), "image/png");
    const b = await rasterize(page, svg, "image/svg+xml");
    expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(2);
    if (a.width === b.width) {
      const different = a.red.filter((value, i) => Math.abs(value - (b.red[i] ?? 0)) > 100).length;
      expect(different / a.red.length, browserName).toBeLessThan(0.01);
    }
  });

  test("only what's selected can be exported", async ({ page }) => {
    await setElements(page, board);
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("button", { name: "Save a picture" }).click();
    await expect(page.getByLabel("Only what’s selected")).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.keyboard.press("v");
    await page.mouse.click(730, 400);
    expect(await getSelectedIds(page)).toEqual(["small"]);
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByLabel("Only what’s selected").check();
    await page.keyboard.press("Escape");
    const { width, height } = await rasterize(page, await download(page, "Save picture"), "image/png");
    expect(width).toBeLessThan(250);
    expect(height).toBeLessThan(200);
  });
});
