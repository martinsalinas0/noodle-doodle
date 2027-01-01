import { tools } from "../tools";
import { Dialog } from "./Dialog";

const SHORTCUTS: readonly [keys: string, action: string][] = [
  ...tools.map(({ shortcut, label }): [string, string] => [shortcut, label]),
  ["Space + drag", "Pan"],
  ["Ctrl/Cmd + scroll", "Zoom"],
  ["Shift while drawing", "Square, circle, or 45° line"],
  ["Shift + click", "Add to the selection"],
  ["Ctrl/Cmd + Z", "Undo"],
  ["Ctrl/Cmd + Shift + Z", "Redo"],
  ["Ctrl/Cmd + D", "Duplicate"],
  ["Delete or Backspace", "Delete the selection"],
  ["Escape", "Cancel or deselect"],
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
