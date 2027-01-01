import { createLabel } from "../core/attachments";
import { createIdentity, createNote } from "../core/elements";
import type { Tool, ToolEvent } from "./types";

let pressed: ToolEvent | null = null;

/** Click to put down a sticky note and start writing on it. */
export const noteTool: Tool = {
  id: "note",
  label: "Sticky note",
  shortcut: "N",
  onPointerDown(event) {
    pressed = event;
  },
  onPointerMove() {},
  // Waits for the release, so that the start of a pinch doesn't leave a note.
  onPointerUp(_event, { style, elements, commitElements, editText }) {
    if (!pressed) return;
    const { world } = pressed;
    pressed = null;
    const note = createNote(createIdentity(style), world);
    // Undone together with what is written on it first.
    commitElements([...elements, note], `note ${note.id}`);
    editText(createLabel(createIdentity(style), note, style));
  },
  onCancel() {
    pressed = null;
  },
};
