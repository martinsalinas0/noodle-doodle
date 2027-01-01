import { expect, test } from "@playwright/test";
import {
  createBox,
  createIdentity,
  createLine,
  createPen,
  DEFAULT_STYLE,
} from "../../src/core/elements";
import type { DoodleElement } from "../../src/core/types";
import { openBoard, setCamera, setElements } from "./helpers";

/** A grid of 1,000 assorted elements, about 6,200 by 3,600 units in all. */
const elements = Array.from({ length: 1000 }, (_, i): DoodleElement => {
  const fillColor = i % 2 ? "#ffd24a" : null;
  const identity = createIdentity({ ...DEFAULT_STYLE, fillColor });
  const start = { x: (i % 40) * 155, y: Math.floor(i / 40) * 145 };
  const end = { x: start.x + 120, y: start.y + 90 };
  if (i % 5 === 4) {
    const wave = Array.from({ length: 60 }, (_, step) => ({
      x: start.x + step * 2,
      y: start.y + 45 + 30 * Math.sin(step / 6),
    }));
    return createPen(identity, wave);
  }
  if (i % 5 === 3) return createLine("arrow", identity, start, end);
  return createBox(i % 5 ? "rectangle" : "ellipse", identity, start, end);
});

for (const [view, zoom] of [
  ["a typical view", 1],
  ["everything visible", 0.2],
] as const) {
  test(`panning stays smooth with 1,000 elements and ${view}`, async ({ page }) => {
    await openBoard(page);
    await setElements(page, elements);
    await setCamera(page, { x: 0, y: 0, zoom });

    const frameTimes = await page.evaluate(async (zoom) => {
      const path = "/src/store/store.ts";
      const { useBoardStore } = await import(path);
      const nextFrame = () => new Promise<number>(requestAnimationFrame);
      for (let i = 0; i < 10; i++) await nextFrame();

      const times: number[] = [];
      let last = await nextFrame();
      for (let i = 0; i < 120; i++) {
        useBoardStore.getState().updateCamera((camera: { x: number; y: number }) => ({
          ...camera,
          x: camera.x + 5 / zoom,
          y: camera.y + 2 / zoom,
        }));
        const now = await nextFrame();
        times.push(now - last);
        last = now;
      }
      return times.sort((a, b) => a - b);
    }, zoom);

    const median = frameTimes[60]!;
    const slowest5Percent = frameTimes[114]!;
    test.info().annotations.push({
      type: "frame times",
      description: `median ${median.toFixed(1)} ms, 95% within ${slowest5Percent.toFixed(1)} ms`,
    });
    // 60 frames a second leaves 16.7 ms for each.
    expect(median).toBeLessThan(18);
    expect(slowest5Percent).toBeLessThan(35);
  });
}
