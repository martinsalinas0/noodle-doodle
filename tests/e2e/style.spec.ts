import { expect, test } from "@playwright/test";
import { createBox, createIdentity, createLine, DEFAULT_STYLE } from "../../src/core/elements";
import { drag, getElements, openBoard, pick, setElements } from "./helpers";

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
    strokeWidth: 7,
    opacity: 0.5,
  };
  for (const option of ["Blue stroke", "Yellow fill", "Thick stroke", "50% opacity"]) {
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

  await page.keyboard.press("v");
  await drag(page, { x: 380, y: 150 }, { x: 650, y: 550 });
  await expect(section("Fill")).toBeVisible();
  await expect(pressed("Stroke")).toHaveCount(0);
  await expect(pressed("Width")).toHaveCount(1);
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
