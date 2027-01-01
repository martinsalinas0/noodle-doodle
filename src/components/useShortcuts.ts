import { useEffect } from "react";
import { useBoardStore } from "../store/store";
import { tools } from "../tools";

/** True where letter keys should type instead of triggering shortcuts. */
export function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input, textarea, select") !== null)
  );
}

export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || isTextField(event.target)) return;
      if (document.querySelector("dialog:modal")) return;
      const board = useBoardStore.getState();
      const key = event.key.toUpperCase();

      if (event.ctrlKey || event.metaKey) {
        if (key === "D" && !event.shiftKey) {
          // Even with nothing selected, so the browser never offers to bookmark the page.
          event.preventDefault();
          if (!event.repeat) board.duplicateSelected();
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
      else {
        const tool = tools.find(({ shortcut }) => shortcut === key);
        if (tool) board.setTool(tool.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
