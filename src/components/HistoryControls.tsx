import { useBoardStore } from "../store/store";
import { IconButton } from "./IconButton";

export function HistoryControls() {
  const canUndo = useBoardStore((state) => state.history.past.length > 0);
  const canRedo = useBoardStore((state) => state.history.future.length > 0);
  const undo = useBoardStore((state) => state.undo);
  const redo = useBoardStore((state) => state.redo);

  return (
    <div className="history-controls" role="toolbar" aria-label="History">
      <IconButton label="Undo" shortcut="Ctrl/Cmd+Z" disabled={!canUndo} onClick={undo}>
        <path d="M8.5 5 4.5 9l4.2 4M5 9h9.5c6.5.3 6.3 9.3 0 9.5H10" />
      </IconButton>
      <IconButton label="Redo" shortcut="Ctrl/Cmd+Shift+Z" disabled={!canRedo} onClick={redo}>
        <path d="M15.5 5l4 4-4.2 4M19 9H9.5C3 9.3 3.2 18.3 9.5 18.5H14" />
      </IconButton>
    </div>
  );
}
