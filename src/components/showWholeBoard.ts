import { fitCamera } from "../core/camera";
import { exportBounds } from "../core/export";
import { useBoardStore } from "../store/store";

/** Keeps the drawing clear of the toolbars. */
const MARGIN = 72;

/** Moves the view so that everything on the board can be seen. */
export function showWholeBoard(): void {
  const { elements, updateCamera } = useBoardStore.getState();
  if (elements.length === 0) return;
  const view = { width: window.innerWidth, height: window.innerHeight };
  updateCamera(() => fitCamera(exportBounds(elements), view, MARGIN));
}
