import type { Rect } from "./geometry";
import type { Camera, Size, Vec } from "./types";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 5;
export const INITIAL_CAMERA: Camera = { x: 0, y: 0, zoom: 1 };

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export function screenToWorld(screen: Vec, camera: Camera): Vec {
  return {
    x: screen.x / camera.zoom + camera.x,
    y: screen.y / camera.zoom + camera.y,
  };
}

export function worldToScreen(world: Vec, camera: Camera): Vec {
  return {
    x: (world.x - camera.x) * camera.zoom,
    y: (world.y - camera.y) * camera.zoom,
  };
}

/** Moves the board's content by `delta` screen pixels, as if dragging the paper. */
export function panBy(camera: Camera, delta: Vec): Camera {
  return {
    ...camera,
    x: camera.x - delta.x / camera.zoom,
    y: camera.y - delta.y / camera.zoom,
  };
}

/** Sets the zoom (within limits) while keeping the world point under `anchor` in place. */
export function zoomAt(camera: Camera, anchor: Vec, zoom: number): Camera {
  const nextZoom = clampZoom(zoom);
  const world = screenToWorld(anchor, camera);
  return {
    x: world.x - anchor.x / nextZoom,
    y: world.y - anchor.y / nextZoom,
    zoom: nextZoom,
  };
}

/**
 * Centers `content` in the view, zoomed out if needed to show all of it, but never in.
 * `margin` is kept free on every side, in screen pixels.
 */
export function fitCamera(content: Rect, view: Size, margin = 0): Camera {
  const room = {
    width: Math.max(1, view.width - margin * 2),
    height: Math.max(1, view.height - margin * 2),
  };
  const zoom = clampZoom(
    Math.min(1, room.width / content.width, room.height / content.height),
  );
  return {
    x: content.x + content.width / 2 - view.width / zoom / 2,
    y: content.y + content.height / 2 - view.height / zoom / 2,
    zoom,
  };
}

/** Applies a two-finger move: pans with the midpoint and zooms with the finger distance. */
export function pinch(camera: Camera, before: [Vec, Vec], after: [Vec, Vec]): Camera {
  const from = midpoint(before);
  const to = midpoint(after);
  const moved = panBy(camera, { x: to.x - from.x, y: to.y - from.y });
  const startDistance = distance(before);
  const endDistance = distance(after);
  if (startDistance === 0 || endDistance === 0) return moved;
  return zoomAt(moved, to, camera.zoom * (endDistance / startDistance));
}

function midpoint([a, b]: [Vec, Vec]): Vec {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function distance([a, b]: [Vec, Vec]): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
