import { parseBackdrop } from "../core/backdrop";
import { useBoardStore } from "./store";

const BACKDROP_KEY = "noodle-doodle:backdrop";
const STYLE_PANEL_KEY = "noodle-doodle:style-panel";

/** Remembers choices about how the app looks, apart from any board. Call before rendering. */
export function startPreferences(): void {
  try {
    useBoardStore.setState({
      backdrop: parseBackdrop(localStorage.getItem(BACKDROP_KEY)),
      isStyleFolded: localStorage.getItem(STYLE_PANEL_KEY) === "folded",
    });
  } catch {
    // Storage is blocked, so start with the usual ones.
  }
  useBoardStore.subscribe((state, previous) => {
    try {
      if (state.backdrop !== previous.backdrop) localStorage.setItem(BACKDROP_KEY, state.backdrop);
      if (state.isStyleFolded !== previous.isStyleFolded) {
        localStorage.setItem(STYLE_PANEL_KEY, state.isStyleFolded ? "folded" : "open");
      }
    } catch {
      // Still applies until the page is closed.
    }
  });
}
