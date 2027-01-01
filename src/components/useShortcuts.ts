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
      if (event.ctrlKey || event.metaKey || event.altKey || isTextField(event.target)) return;
      const tool = tools.find(({ shortcut }) => shortcut === event.key.toUpperCase());
      if (tool) useBoardStore.getState().setTool(tool.id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
