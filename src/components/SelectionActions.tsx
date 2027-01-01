import { useState } from "react";
import { getUnits, type Alignment } from "../core/arrange";
import { canGroup, isSelectionLocked, useBoardStore } from "../store/store";
import { copyChosen } from "./BoardMenu";
import { IconButton } from "./IconButton";
import { LOCK_SHORTCUT } from "./useShortcuts";

/** Icons are drawn on a 24 by 24 grid. */
const ALIGNMENTS: readonly { value: Alignment; label: string; icon: string }[] = [
  { value: "left", label: "Line up left sides", icon: "M4.5 4v16M8 7h11v3.5H8zM8 14h7v3.5H8z" },
  {
    value: "center",
    label: "Line up middles, one above the other",
    icon: "M12 4v2.5M12 10.5V14M12 17.5V20M6 6.8h12v3.5H6zM8.5 14h7v3.5h-7z",
  },
  { value: "right", label: "Line up right sides", icon: "M19.5 4v16M5 7h11v3.5H5zM9 14h7v3.5H9z" },
  { value: "top", label: "Line up tops", icon: "M4 4.5h16M7 8h3.5v11H7zM14 8h3.5v7H14z" },
  {
    value: "middle",
    label: "Line up middles, side by side",
    icon: "M4 12h2.5M10.5 12H14M17.5 12H20M6.8 6h3.5v12H6.8zM14 8.5h3.5v7H14z",
  },
  { value: "bottom", label: "Line up bottoms", icon: "M4 19.5h16M7 5h3.5v11H7zM14 9h3.5v7H14z" },
];

/** Buttons for the selected elements, so everything also works without a keyboard. */
export function SelectionActions() {
  const elements = useBoardStore((state) => state.elements);
  const selectedIds = useBoardStore((state) => state.selectedIds);
  const duplicateSelected = useBoardStore((state) => state.duplicateSelected);
  const reorderSelected = useBoardStore((state) => state.reorderSelected);
  const deleteSelected = useBoardStore((state) => state.deleteSelected);
  const groupSelected = useBoardStore((state) => state.groupSelected);
  const ungroupSelected = useBoardStore((state) => state.ungroupSelected);
  const alignSelected = useBoardStore((state) => state.alignSelected);
  const spaceOutSelected = useBoardStore((state) => state.spaceOutSelected);
  const toggleLock = useBoardStore((state) => state.toggleLock);
  const [isArranging, setIsArranging] = useState(false);
  if (selectedIds.size === 0) return null;

  if (isSelectionLocked(elements, selectedIds)) {
    return (
      <div className="selection-actions" role="toolbar" aria-label="Selection actions">
        <IconButton label="Unlock" shortcut={LOCK_SHORTCUT} onClick={toggleLock}>
          <path d="M5.5 11.2 18.6 11l.1 8.8-13 .1zM8.3 11V7.9c.1-4.6 6.5-5 7.4-.9M12.1 14.4v2" />
        </IconButton>
      </div>
    );
  }

  const isGroupable = canGroup(elements, selectedIds);
  const isGrouped = elements.some(({ id, groupId }) => selectedIds.has(id) && groupId !== undefined);
  const unitCount = getUnits(elements, selectedIds).length;
  return (
    <div className="selection-actions" role="toolbar" aria-label="Selection actions">
      <IconButton label="Duplicate" shortcut="Ctrl/Cmd+D" onClick={duplicateSelected}>
        <path d="M4.5 4.5h10v10h-10zM17.5 9.5h2v10h-10v-2" />
      </IconButton>
      <IconButton
        label="Copy as picture"
        onClick={() => void copyChosen({ transparent: false, onlySelected: true })}
      >
        <path d="M8.5 5 9.6 3.6h4.9L15.6 5M8.5 5H4.9l.1 15.2 14.1-.2L19 5h-3.4M7.8 16.5l3-3.4 2.4 2.4 1.4-1.3 2 2.2" />
        <circle cx="14.3" cy="10.3" r="1" />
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
      {unitCount > 1 && (
        <IconButton
          label="Line up"
          expanded={isArranging}
          onClick={() => setIsArranging(!isArranging)}
        >
          <path d="M4.5 4v16M8 6.5h11.5V10H8zM8 14h7.5v3.5H8z" />
        </IconButton>
      )}
      <IconButton label="Bring to front" onClick={() => reorderSelected("front")}>
        <path d="M5 4.5h14M12 20V9M7.5 13 12 8.5l4.5 4.5" />
      </IconButton>
      <IconButton label="Send to back" onClick={() => reorderSelected("back")}>
        <path d="M5 19.5h14M12 4v11M7.5 11l4.5 4.5 4.5-4.5" />
      </IconButton>
      <IconButton label="Lock" shortcut={LOCK_SHORTCUT} onClick={toggleLock}>
        <path d="M5.5 11.2 18.6 11l.1 8.8-13 .1zM8.3 11V8c.1-5 7.3-5 7.4 0v3M12.1 14.4v2" />
      </IconButton>
      <IconButton label="Delete" shortcut="Delete" onClick={deleteSelected}>
        <path d="M4.5 7h15M9 6.5l.5-2.5h5l.5 2.5M6.5 7.5l1 12h9l1-12M10.3 11l.2 5M13.7 11l-.2 5" />
      </IconButton>
      {isArranging && unitCount > 1 && (
        <div className="arrange-panel" role="group" aria-label="Line up options">
          {ALIGNMENTS.map(({ value, label, icon }) => (
            <IconButton key={value} label={label} onClick={() => alignSelected(value)}>
              <path d={icon} />
            </IconButton>
          ))}
          <IconButton
            label="Space out sideways"
            disabled={unitCount < 3}
            onClick={() => spaceOutSelected("x")}
          >
            <path d="M4 4.5v15M20 4.5v15M10 7.5h4v9h-4z" />
          </IconButton>
          <IconButton
            label="Space out up and down"
            disabled={unitCount < 3}
            onClick={() => spaceOutSelected("y")}
          >
            <path d="M4.5 4h15M4.5 20h15M7.5 10h9v4h-9z" />
          </IconButton>
        </div>
      )}
    </div>
  );
}
