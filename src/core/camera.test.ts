import { describe, expect, it } from "vitest";
import {
  clampZoom,
  fitCamera,
  MAX_ZOOM,
  MIN_ZOOM,
  panBy,
  pinch,
  screenToWorld,
  worldToScreen,
  zoomAt,
} from "./camera";
import type { Camera, Vec } from "./types";

const cameras: Camera[] = [
  { x: 0, y: 0, zoom: 1 },
  { x: -320.5, y: 871.25, zoom: MIN_ZOOM },
  { x: 12345.6, y: -9876.5, zoom: 1.37 },
  { x: 40, y: 60, zoom: MAX_ZOOM },
];
const points: Vec[] = [
  { x: 0, y: 0 },
  { x: 640, y: 360 },
  { x: -15.5, y: 2000.25 },
];
const cases = cameras.flatMap((camera) => points.map((point) => ({ camera, point })));

function expectClose(actual: Vec, expected: Vec) {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.y).toBeCloseTo(expected.y, 6);
}

describe("coordinate conversion", () => {
  it("matches the documented formulas", () => {
    const camera = { x: 100, y: 50, zoom: 2 };
    expect(screenToWorld({ x: 20, y: 40 }, camera)).toEqual({ x: 110, y: 70 });
    expect(worldToScreen({ x: 110, y: 70 }, camera)).toEqual({ x: 20, y: 40 });
  });

  it.each(cases)("round-trips $point at $camera", ({ camera, point }) => {
    expectClose(worldToScreen(screenToWorld(point, camera), camera), point);
    expectClose(screenToWorld(worldToScreen(point, camera), camera), point);
  });
});

describe("panBy", () => {
  it.each(cameras)("moves content by exactly the screen delta at $zoom", (camera) => {
    const world = { x: 7, y: -3 };
    const before = worldToScreen(world, camera);
    const after = worldToScreen(world, panBy(camera, { x: 30, y: -12 }));
    expectClose(after, { x: before.x + 30, y: before.y - 12 });
  });
});

describe("zoomAt", () => {
  it.each(cases)("keeps the world point under $point fixed from $camera", ({ camera, point }) => {
    for (const zoom of [0.001, 0.5, 2.2, 100]) {
      const next = zoomAt(camera, point, zoom);
      expectClose(screenToWorld(point, next), screenToWorld(point, camera));
    }
  });

  it("limits zoom to 10%-500%", () => {
    expect(clampZoom(0.01)).toBe(0.1);
    expect(clampZoom(50)).toBe(5);
    expect(clampZoom(1.5)).toBe(1.5);
    const camera = { x: 0, y: 0, zoom: 1 };
    expect(zoomAt(camera, { x: 9, y: 9 }, 0).zoom).toBe(0.1);
    expect(zoomAt(camera, { x: 9, y: 9 }, 99).zoom).toBe(5);
  });
});

describe("fitCamera", () => {
  const view = { width: 1000, height: 500 };

  it("centers small content at 100%", () => {
    const camera = fitCamera({ x: 200, y: -50, width: 100, height: 100 }, view);
    expect(camera.zoom).toBe(1);
    expectClose(worldToScreen({ x: 250, y: 0 }, camera), { x: 500, y: 250 });
  });

  it("leaves a margin free on every side", () => {
    const camera = fitCamera({ x: 0, y: 0, width: 1000, height: 1000 }, view, 50);
    expectClose(worldToScreen({ x: 500, y: 0 }, camera), { x: 500, y: 50 });
    expectClose(worldToScreen({ x: 500, y: 1000 }, camera), { x: 500, y: 450 });
  });

  it("zooms out to show large content", () => {
    const camera = fitCamera({ x: 0, y: 0, width: 1000, height: 2000 }, view);
    expect(camera.zoom).toBe(0.25);
    expectClose(worldToScreen({ x: 500, y: 0 }, camera), { x: 500, y: 0 });
    expectClose(worldToScreen({ x: 500, y: 2000 }, camera), { x: 500, y: 500 });
  });
});

describe("pinch", () => {
  const camera = { x: 10, y: 20, zoom: 1 };

  it("keeps the content under the fingers' midpoint while zooming and moving", () => {
    const next = pinch(
      camera,
      [{ x: 100, y: 100 }, { x: 200, y: 100 }],
      [{ x: 100, y: 150 }, { x: 300, y: 150 }],
    );
    expect(next.zoom).toBeCloseTo(2);
    expectClose(
      screenToWorld({ x: 200, y: 150 }, next),
      screenToWorld({ x: 150, y: 100 }, camera),
    );
  });

  it("only pans when the fingers coincide", () => {
    const next = pinch(
      camera,
      [{ x: 5, y: 5 }, { x: 5, y: 5 }],
      [{ x: 5, y: 5 }, { x: 15, y: 5 }],
    );
    expect(next).toEqual({ x: 5, y: 20, zoom: 1 });
  });
});
