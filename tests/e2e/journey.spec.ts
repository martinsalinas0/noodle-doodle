import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { DoodleFile } from "../../src/core/types";

// Uses only what a person can see and do, so it also works against the live site:
//   SITE_URL=https://martinsalinas0.github.io/noodle-doodle/ npx playwright test journey

async function download(page: Page, item: string) {
  await page.getByRole("button", { name: "Board menu" }).click();
  const section = page.getByRole("button", { name: "Save a picture" });
  if (/^Save/.test(item) && (await section.getAttribute("aria-expanded")) === "false") {
    await section.click();
  }
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: item }).click(),
  ]);
  return readFile(await file.path());
}

const exportBoard = async (page: Page) =>
  (JSON.parse((await download(page, "Export board file")).toString()) as DoodleFile).elements;

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 5 });
  await page.mouse.up();
}

test("draw, move, undo, refresh, and export", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  const ready = () =>
    expect(page.getByLabel("Drawing board")).toHaveAttribute("width", /\d{4}/);

  await page.goto("./");
  await ready();

  await page.getByRole("button", { name: "Rectangle" }).click();
  await drag(page, [400, 200], [600, 320]);
  await page.getByRole("button", { name: "Arrow" }).click();
  await drag(page, [620, 260], [800, 260]);
  await page.keyboard.press("t");
  await page.mouse.click(820, 260);
  await page.keyboard.type("Noodles");
  await page.keyboard.press("Escape");
  const drawn = await exportBoard(page);
  expect(drawn.map(({ type }) => type)).toEqual(["rectangle", "arrow", "text"]);
  expect(drawn[0]).toMatchObject({ x: 400, y: 200, width: 200, height: 120 });

  await page.keyboard.press("v");
  await drag(page, [500, 200], [540, 260]);
  const moved = await exportBoard(page);
  expect(moved[0]).toMatchObject({ x: 440, y: 260, width: 200, height: 120 });

  await page.keyboard.press("ControlOrMeta+z");
  expect(await exportBoard(page)).toEqual(drawn);
  await page.getByRole("button", { name: "Redo" }).click();

  await page.reload();
  await ready();
  expect(await exportBoard(page)).toEqual(moved);

  const picture = await download(page, "Save picture");
  expect(picture.subarray(1, 4).toString()).toBe("PNG");
  expect(picture.length).toBeGreaterThan(2000);
  expect(errors).toEqual([]);
});
