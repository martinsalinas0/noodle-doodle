import { useEffect } from "react";
import { finishTyping } from "../store/finishTyping";
import { useBoardStore } from "../store/store";
import { tools } from "../tools";
import { ADD_IMAGE_SHORTCUT, chooseImage } from "./addImages";

const NUDGES = {
  ARROWLEFT: { x: -1, y: 0 },
  ARROWRIGHT: { x: 1, y: 0 },
  ARROWUP: { x: 0, y: -1 },
  ARROWDOWN: { x: 0, y: 1 },
};
const BIG_NUDGE = 10;
export const LOCK_SHORTCUT = "K";

/** True where letter keys should type instead of triggering shortcuts. */
export function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input:not([type=color], [type=checkbox]), textarea, select") !== null)
  );
}

/** True when a key press is already used, is being typed, or belongs to an open dialog. */
export function isShortcutBlocked(event: KeyboardEvent): boolean {
  return (
    event.defaultPrevented ||
    event.altKey ||
    isTextField(event.target) ||
    document.querySelector("dialog:modal") !== null
  );
}

export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isFind =
        event.key.toUpperCase() === "F" &&
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey;
      // Even while typing, since the browser's own search can't see the board.
      if (isFind && !event.defaultPrevented && !document.querySelector("dialog:modal")) {
        event.preventDefault();
        finishTyping();
        if (useBoardStore.getState().isFinding) {
          document.querySelector<HTMLInputElement>(".find-bar input")?.select();
        } else useBoardStore.getState().setFinding(true);
        return;
      }
      if (isShortcutBlocked(event)) return;
      const board = useBoardStore.getState();
      const key = event.key.toUpperCase();

      if (event.ctrlKey || event.metaKey) {
        if (key === "D" && !event.shiftKey) {
          // Even with nothing selected, so the browser never offers to bookmark the page.
          event.preventDefault();
          if (!event.repeat) board.duplicateSelected();
        } else if (key === "A") {
          event.preventDefault();
          board.selectAll();
        } else if (key === "G") {
          event.preventDefault();
          if (event.shiftKey) board.ungroupSelected();
          else board.groupSelected();
        } else if (key === "Z") {
          event.preventDefault();
          if (event.shiftKey) board.redo();
          else board.undo();
        }
        return;
      }
      if (key === "DELETE" || key === "BACKSPACE") {
        // Some browsers go back a page on Backspace, which would lose the board.
        event.preventDefault();
        board.deleteSelected();
      } else if (key === "ESCAPE") board.select([]);
      else if (key in NUDGES) {
        if (board.selectedIds.size === 0) return;
        event.preventDefault();
        const { x, y } = NUDGES[key as keyof typeof NUDGES];
        const distance = event.shiftKey ? BIG_NUDGE : 1;
        board.nudgeSelected({ x: x * distance, y: y * distance });
      } else if (key === LOCK_SHORTCUT) board.toggleLock();
      else if (key === ADD_IMAGE_SHORTCUT) chooseImage();
      else {
        const tool = tools.find(({ shortcut }) => shortcut === key);
        if (tool) board.setTool(tool.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
