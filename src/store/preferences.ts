import { parseBackdrop } from "../core/backdrop";
import { parseEraserMode } from "../core/erase";
import { useBoardStore } from "./store";

const BACKDROP_KEY = "noodle-doodle:backdrop";
const ERASER_KEY = "noodle-doodle:eraser";
const STYLE_PANEL_KEY = "noodle-doodle:style-panel";

/** Remembers choices about how the app looks, apart from any board. Call before rendering. */
export function startPreferences(): void {
  try {
    useBoardStore.setState({
      backdrop: parseBackdrop(localStorage.getItem(BACKDROP_KEY)),
      eraserMode: parseEraserMode(localStorage.getItem(ERASER_KEY)),
      isStyleFolded: localStorage.getItem(STYLE_PANEL_KEY) === "folded",
    });
  } catch {
    // Storage is blocked, so start with the usual ones.
  }
  useBoardStore.subscribe((state, previous) => {
    try {
      if (state.backdrop !== previous.backdrop) localStorage.setItem(BACKDROP_KEY, state.backdrop);
      if (state.eraserMode !== previous.eraserMode) {
        localStorage.setItem(ERASER_KEY, state.eraserMode);
      }
      if (state.isStyleFolded !== previous.isStyleFolded) {
        localStorage.setItem(STYLE_PANEL_KEY, state.isStyleFolded ? "folded" : "open");
      }
    } catch {
      // Still applies until the page is closed.
    }
  });
}
