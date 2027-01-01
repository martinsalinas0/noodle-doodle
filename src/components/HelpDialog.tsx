import { tools } from "../tools";
import { ADD_IMAGE_SHORTCUT } from "./addImages";
import { Dialog } from "./Dialog";
import { LOCK_SHORTCUT } from "./useShortcuts";

const SHORTCUTS: readonly [keys: string, action: string][] = [
  ...tools.map(({ shortcut, label }): [string, string] => [shortcut, label]),
  [ADD_IMAGE_SHORTCUT, "Add picture"],
  ["Double-click a shape", "Type inside it"],
  ["Space + drag", "Pan"],
  ["Ctrl/Cmd + scroll", "Zoom"],
  ["Shift while drawing", "Square, circle, or 45° line"],
  ["Ctrl/Cmd while dragging", "Don’t snap or attach"],
  ["Shift while turning", "15° steps"],
  ["Shift + click", "Add to the selection"],
  ["Ctrl/Cmd + A", "Select all"],
  ["Arrow keys", "Nudge (Shift for further)"],
  ["Ctrl/Cmd + C, X, V", "Copy, cut, paste"],
  ["Ctrl/Cmd + Z", "Undo"],
  ["Ctrl/Cmd + Shift + Z", "Redo"],
  ["Ctrl/Cmd + D", "Duplicate"],
  ["Ctrl/Cmd + G", "Group"],
  ["Ctrl/Cmd + Shift + G", "Ungroup"],
  [LOCK_SHORTCUT, "Lock or unlock"],
  ["Ctrl/Cmd + F", "Find text"],
  ["Delete or Backspace", "Delete the selection"],
  ["Escape", "Cancel or deselect"],
  ["Ctrl/Cmd + O", "Import board file"],
  ["Ctrl/Cmd + S", "Export board file"],
  ["?", "Keyboard shortcuts"],
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose}>
      <p>On a touchscreen, draw with one finger, and pan or zoom with two.</p>
      <table>
        <tbody>
          {SHORTCUTS.map(([keys, action]) => (
            <tr key={keys}>
              <th scope="row">{action}</th>
              <td>
                <kbd>{keys}</kbd>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="dialog-buttons">
        <button type="button" className="text-button" autoFocus onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
