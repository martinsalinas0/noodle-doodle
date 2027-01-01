import { expect, test, type Page } from "@playwright/test";
import {
  createBox,
  createIdentity,
  createLine,
  createPen,
  createText,
  DEFAULT_STYLE,
} from "../../src/core/elements";
import {
  drag,
  getCamera,
  getDraft,
  getElements,
  getSelectedIds,
  openBoard,
  pick,
  setElements,
} from "./helpers";

const identity = createIdentity({ ...DEFAULT_STYLE, fillColor: "#ffd966" });
const box = {
  ...createBox("rectangle", identity, { x: 200, y: 200 }, { x: 400, y: 320 }),
  id: "box",
};
const line = {
  ...createLine("line", identity, { x: 500, y: 200 }, { x: 700, y: 320 }),
  id: "line",
};
const pen = {
  ...createPen(identity, [{ x: 200, y: 450 }, { x: 300, y: 550 }, { x: 400, y: 450 }]),
  id: "pen",
};
const text = {
  ...createText(identity, { x: 600, y: 500 }),
  id: "text",
  text: "hi",
  width: 120,
  height: 35,
};
const all = [box, line, pen, text];

const undo = (page: Page) => page.keyboard.press("ControlOrMeta+z");
const redo = (page: Page) => page.keyboard.press("ControlOrMeta+Shift+z");
const undoButton = (page: Page) => page.getByRole("button", { name: "Undo" });
const redoButton = (page: Page) => page.getByRole("button", { name: "Redo" });

test.beforeEach(async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("v");
  await setElements(page, all);
});

const actions: [string, (page: Page) => Promise<void>][] = [
  ...["Rectangle", "Ellipse", "Line", "Arrow", "Pen"].map(
    (tool): [string, (page: Page) => Promise<void>] => [
      `drawing with ${tool}`,
      async (page) => {
        await pick(page, tool);
        await drag(page, { x: 800, y: 300 }, { x: 950, y: 420 });
      },
    ],
  ),
  ["moving", (page) => drag(page, { x: 300, y: 260 }, { x: 350, y: 300 })],
  [
    "moving several",
    async (page) => {
      await drag(page, { x: 150, y: 150 }, { x: 750, y: 600 });
      await drag(page, { x: 300, y: 260 }, { x: 350, y: 300 });
    },
  ],
  [
    "resizing a shape",
    async (page) => {
      await page.mouse.click(300, 260);
      await drag(page, { x: 408, y: 328 }, { x: 100, y: 100 });
    },
  ],
  [
    "resizing a pen stroke",
    async (page) => {
      await page.mouse.click(300, 550);
      await drag(page, { x: 408, y: 558 }, { x: 470, y: 600 });
    },
  ],
  [
    "moving an endpoint",
    async (page) => {
      await page.mouse.click(600, 260);
      await drag(page, { x: 700, y: 320 }, { x: 800, y: 250 });
    },
  ],
  [
    "resizing text",
    async (page) => {
      await page.mouse.click(620, 500);
      await drag(page, { x: 728, y: 525 }, { x: 800, y: 560 });
    },
  ],
  [
    "adding text",
    async (page) => {
      await page.keyboard.press("t");
      await page.mouse.click(900, 300);
      await page.keyboard.type("several letters");
      await page.keyboard.press("Escape");
    },
  ],
  [
    "editing text",
    async (page) => {
      await page.mouse.dblclick(620, 500);
      await page.keyboard.type(" there");
      await page.keyboard.press("Escape");
    },
  ],
  [
    "emptying text",
    async (page) => {
      await page.mouse.dblclick(620, 500);
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.press("Backspace");
      await page.keyboard.press("Escape");
    },
  ],
  [
    "resizing several",
    async (page) => {
      await drag(page, { x: 150, y: 150 }, { x: 780, y: 600 });
      await drag(page, { x: 728, y: 558 }, { x: 900, y: 650 });
    },
  ],
  ...["Red stroke", "No fill", "Solid fill", "Thick stroke", "Font size 56", "50% opacity"].map(
    (option): [string, (page: Page) => Promise<void>] => [
      `restyling with ${option}`,
      async (page) => {
        await drag(page, { x: 150, y: 150 }, { x: 780, y: 600 });
        await pick(page, option);
      },
    ],
  ),
  [
    "deleting",
    async (page) => {
      await page.mouse.click(300, 260);
      await page.keyboard.press("Delete");
    },
  ],
  [
    "duplicating",
    async (page) => {
      await page.mouse.click(300, 260);
      await page.keyboard.press("ControlOrMeta+d");
    },
  ],
  [
    "bringing to front",
    async (page) => {
      await page.mouse.click(300, 260);
      await pick(page, "Bring to front");
    },
  ],
  [
    "sending to back",
    async (page) => {
      await page.mouse.click(300, 550);
      await pick(page, "Send to back");
    },
  ],
];

for (const [name, act] of actions) {
  test(`${name} is one undo and one redo`, async ({ page }) => {
    await act(page);
    const after = await getElements(page);
    expect(after).not.toEqual(all);

    await undo(page);
    expect(await getElements(page)).toEqual(all);
    await expect(undoButton(page)).toBeDisabled();

    await redo(page);
    expect(await getElements(page)).toEqual(after);
    await expect(redoButton(page)).toBeDisabled();
  });
}

test("the buttons step through several actions, and a new action clears redo", async ({
  page,
}) => {
  await expect(undoButton(page)).toBeDisabled();
  await page.keyboard.press("r");
  const counts = async () => (await getElements(page)).length;
  for (const y of [350, 450, 550]) await drag(page, { x: 800, y }, { x: 900, y: y + 50 });

  await undoButton(page).click();
  await undoButton(page).click();
  expect(await counts()).toBe(5);
  await redoButton(page).click();
  expect(await counts()).toBe(6);

  await drag(page, { x: 1000, y: 350 }, { x: 1100, y: 400 });
  await expect(redoButton(page)).toBeDisabled();
  const latest = await getElements(page);
  await redo(page);
  expect(await getElements(page)).toEqual(latest);
});

test("camera moves, selections, and edits that change nothing are not recorded", async ({
  page,
}) => {
  await page.mouse.move(600, 400);
  await page.mouse.wheel(40, 60);
  await expect.poll(async () => (await getCamera(page)).y).toBeGreaterThan(0);
  const { x, y } = await getCamera(page);
  const at = (worldX: number, worldY: number) => ({ x: worldX - x, y: worldY - y });

  const middle = at(300, 260);
  await page.mouse.click(middle.x, middle.y);
  expect(await getSelectedIds(page)).toEqual(["box"]);

  // Drag away and back again: first the whole box, then a handle.
  for (const from of [middle, at(408, 328)]) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 30);
    await page.mouse.move(from.x, from.y);
    await page.mouse.up();
  }
  await pick(page, "Send to back"); // It is already at the back.
  await page.keyboard.press("Escape");

  expect(await getElements(page)).toEqual(all);
  await expect(undoButton(page)).toBeDisabled();
});

test("undo keeps the camera and drops vanished elements from the selection", async ({ page }) => {
  await page.mouse.click(300, 260);
  await page.keyboard.press("ControlOrMeta+d");
  await page.mouse.wheel(0, 50);
  await expect.poll(async () => (await getCamera(page)).y).toBeGreaterThan(0);
  const camera = await getCamera(page);
  await undo(page);
  expect(await getCamera(page)).toEqual(camera);
  expect(await getSelectedIds(page)).toEqual([]);
});

test("undo is ignored in the middle of drawing", async ({ page }) => {
  await page.keyboard.press("r");
  await drag(page, { x: 800, y: 200 }, { x: 900, y: 300 });
  await page.mouse.move(800, 400);
  await page.mouse.down();
  await page.mouse.move(900, 500);
  await undo(page);
  expect(await getDraft(page)).not.toBeNull();
  await page.mouse.up();
  expect(await getElements(page)).toHaveLength(6);
});
