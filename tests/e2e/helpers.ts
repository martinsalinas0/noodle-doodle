import { expect, type FileChooser, type Page } from "@playwright/test";
import type { Camera, DoodleElement, Vec } from "../../src/core/types";

export async function openBoard(page: Page): Promise<void> {
  await page.goto("./");
  // 300 is what a canvas has before it is fitted to the window.
  await expect(page.getByLabel("Drawing board")).toHaveAttribute("width", /^(?!300$)\d{3,}$/);
}

/** Reads the running app's store through the dev server, so the app needs no test hooks. */
async function getBoard(page: Page) {
  return page.evaluate(async () => {
    const path = "/src/store/store.ts";
    const { useBoardStore } = await import(path);
    const { camera, elements, draft, preview, selectedIds, editingText } = useBoardStore.getState();
    return { camera, elements, draft, preview, selectedIds: [...selectedIds], editingText } as {
      camera: Camera;
      elements: DoodleElement[];
      draft: DoodleElement | null;
      preview: DoodleElement[] | null;
      selectedIds: string[];
      editingText: DoodleElement | null;
    };
  });
}

export const getCamera = async (page: Page) => (await getBoard(page)).camera;
export const getElements = async (page: Page) => (await getBoard(page)).elements;
export const getPreview = async (page: Page) => (await getBoard(page)).preview;
export const getSelectedIds = async (page: Page) => (await getBoard(page)).selectedIds;
export const getEditingText = async (page: Page) => (await getBoard(page)).editingText;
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

export const pick = (page: Page, tool: string) =>
  page.getByRole("button", { name: tool, exact: true }).click();

export async function drag(page: Page, from: Vec, to: Vec) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

/** Starts the test from these elements, with nothing to undo. */
export function setElements(page: Page, elements: DoodleElement[]): Promise<void> {
  return page.evaluate(async (next) => {
    const path = "/src/store/store.ts";
    const { useBoardStore } = await import(path);
    useBoardStore.setState({ elements: next, history: { past: [], future: [] } });
  }, elements);
}

/** Does something that opens the file picker, and returns the picker. */
export async function openFilePicker(page: Page, open: () => Promise<void>): Promise<FileChooser> {
  // Listening takes a moment to start. Without waiting, a slow computer can miss the picker.
  page.on("filechooser", () => {});
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), open()]);
  return chooser;
}
