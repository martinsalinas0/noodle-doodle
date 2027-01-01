import { expect, type Page } from "@playwright/test";
import type { Camera, DoodleElement, Vec } from "../../src/core/types";

export async function openBoard(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByLabel("Drawing board")).toHaveAttribute("width", /\d{4}/);
}

/** Reads the running app's store through the dev server, so the app needs no test hooks. */
async function getBoard(page: Page) {
  return page.evaluate(async () => {
    const path = "/src/store/store.ts";
    const { useBoardStore } = await import(path);
    const { camera, elements, draft } = useBoardStore.getState();
    return { camera, elements, draft } as {
      camera: Camera;
      elements: DoodleElement[];
      draft: DoodleElement | null;
    };
  });
}

export const getCamera = async (page: Page) => (await getBoard(page)).camera;
export const getElements = async (page: Page) => (await getBoard(page)).elements;
export const getDraft = async (page: Page) => (await getBoard(page)).draft;

export function setCamera(page: Page, camera: Camera): Promise<void> {
  return page.evaluate(async (next) => {
    const path = "/src/store/store.ts";
    const { useBoardStore } = await import(path);
    useBoardStore.getState().updateCamera(() => next);
  }, camera);
}

export function expectClose(actual: Vec, expected: Vec): void {
  expect(actual.x).toBeCloseTo(expected.x, 3);
  expect(actual.y).toBeCloseTo(expected.y, 3);
}

/** Real multi-touch input, through the Chrome DevTools Protocol. Chromium only. */
export async function touchscreen(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: Vec[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
}
