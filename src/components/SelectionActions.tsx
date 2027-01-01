import { useBoardStore } from "../store/store";
import { IconButton } from "./IconButton";

/** Buttons for the selected elements, so everything also works without a keyboard. */
export function SelectionActions() {
  const hasSelection = useBoardStore((state) => state.selectedIds.size > 0);
  const duplicateSelected = useBoardStore((state) => state.duplicateSelected);
  const reorderSelected = useBoardStore((state) => state.reorderSelected);
  const deleteSelected = useBoardStore((state) => state.deleteSelected);
  if (!hasSelection) return null;

  return (
    <div className="selection-actions" role="toolbar" aria-label="Selection actions">
      <IconButton label="Duplicate" shortcut="Ctrl/Cmd+D" onClick={duplicateSelected}>
        <path d="M4.5 4.5h10v10h-10zM17.5 9.5h2v10h-10v-2" />
      </IconButton>
      <IconButton label="Bring to front" onClick={() => reorderSelected("front")}>
        <path d="M5 4.5h14M12 20V9M7.5 13 12 8.5l4.5 4.5" />
      </IconButton>
      <IconButton label="Send to back" onClick={() => reorderSelected("back")}>
        <path d="M5 19.5h14M12 4v11M7.5 11l4.5 4.5 4.5-4.5" />
      </IconButton>
      <IconButton label="Delete" shortcut="Delete" onClick={deleteSelected}>
        <path d="M4.5 7h15M9 6.5l.5-2.5h5l.5 2.5M6.5 7.5l1 12h9l1-12M10.3 11l.2 5M13.7 11l-.2 5" />
      </IconButton>
    </div>
  );
}
