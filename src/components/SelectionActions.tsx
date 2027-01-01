import { canGroup, useBoardStore } from "../store/store";
import { IconButton } from "./IconButton";

/** Buttons for the selected elements, so everything also works without a keyboard. */
export function SelectionActions() {
  const hasSelection = useBoardStore((state) => state.selectedIds.size > 0);
  const duplicateSelected = useBoardStore((state) => state.duplicateSelected);
  const reorderSelected = useBoardStore((state) => state.reorderSelected);
  const deleteSelected = useBoardStore((state) => state.deleteSelected);
  const isGroupable = useBoardStore((state) => canGroup(state.elements, state.selectedIds));
  const isGrouped = useBoardStore((state) =>
    state.elements.some(({ id, groupId }) => state.selectedIds.has(id) && groupId !== undefined),
  );
  const groupSelected = useBoardStore((state) => state.groupSelected);
  const ungroupSelected = useBoardStore((state) => state.ungroupSelected);
  if (!hasSelection) return null;

  return (
    <div className="selection-actions" role="toolbar" aria-label="Selection actions">
      <IconButton label="Duplicate" shortcut="Ctrl/Cmd+D" onClick={duplicateSelected}>
        <path d="M4.5 4.5h10v10h-10zM17.5 9.5h2v10h-10v-2" />
      </IconButton>
      {isGroupable ? (
        <IconButton label="Group" shortcut="Ctrl/Cmd+G" onClick={groupSelected}>
          <path d="M3.8 4.2 20 4l.2 16-16.2.1zM7.3 7.4h5v4.8h-5z" />
          <circle cx="15.2" cy="15.2" r="2.4" />
        </IconButton>
      ) : (
        isGrouped && (
          <IconButton label="Ungroup" shortcut="Ctrl/Cmd+Shift+G" onClick={ungroupSelected}>
            <path d="M4.5 4.5h6.5V11H4.5zM13 13.1l6.5-.1v6.5H13zM14.5 9.5l4-4M5.5 18.5l4-4" />
          </IconButton>
        )
      )}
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
