import type { Tool } from "./types";

let isPointing = false;

/** Draws a glowing line that fades away and never becomes part of the board. */
export const laserTool: Tool = {
  id: "laser",
  label: "Laser pointer",
  shortcut: "B",
  onPointerDown(event, { addLaser }) {
    isPointing = true;
    addLaser([event.world], true);
  },
  onPointerMove(event, { addLaser }) {
    if (isPointing && event.path.length > 0) addLaser(event.path, false);
  },
  onPointerUp() {
    isPointing = false;
  },
  onCancel() {
    isPointing = false;
  },
};
