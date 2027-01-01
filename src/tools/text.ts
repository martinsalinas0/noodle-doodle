import { createIdentity, createText, restyleElement } from "../core/elements";
import { findElementAt } from "../core/hitTest";
import type { ToolEvent, Tool, ToolContext } from "./types";

let pressed: ToolEvent | null = null;

function findText({ world }: ToolEvent, { elements }: ToolContext) {
  const element = findElementAt(
    elements.filter(({ type, locked }) => type === "text" && !locked),
    world,
    0,
  );
  return element?.type === "text" ? element : undefined;
}

/** Click to start typing, or click existing text to change it. */
export const textTool: Tool = {
  id: "text",
  label: "Text",
  shortcut: "T",
  onPointerDown(event) {
    pressed = event;
  },
  onPointerMove() {},
  // Waits for the release, so that the start of a pinch doesn't open the editor.
  onPointerUp(_event, context) {
    if (!pressed) return;
    const start = pressed;
    pressed = null;
    const existing = findText(start, context);
    if (existing) context.editText(existing);
    else {
      const { style } = context;
      const text = createText(createIdentity(style), start.world, style.fontSize);
      const { font, textAlign } = style;
      context.editText(restyleElement(text, { font, textAlign }));
    }
  },
  onCancel() {
    pressed = null;
  },
  getCursor: () => "text",
};
