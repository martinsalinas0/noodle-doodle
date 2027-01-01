import { MAX_ZOOM, MIN_ZOOM } from "../core/camera";
import { parseBoard, parseCamera, serializeBoard } from "../core/serialize";
import { useBoardStore } from "./store";

const BOARD_KEY = "noodle-doodle:board";
const CAMERA_KEY = "noodle-doodle:camera";
/** Where a board goes if it can't be read, so that autosave doesn't overwrite it. */
const UNREADABLE_KEY = "noodle-doodle:unreadable-board";
const SAVE_DELAY = 400;

/** Brings back the board from the last visit. Call before the first render. */
export function loadSavedBoard(): void {
  try {
    const camera = parseCamera(localStorage.getItem(CAMERA_KEY) ?? "", MIN_ZOOM, MAX_ZOOM);
    if (camera) useBoardStore.setState({ camera });

    const saved = localStorage.getItem(BOARD_KEY);
    if (saved === null) return;
    const board = parseBoard(saved);
    if (board.ok) {
      useBoardStore.setState({ elements: board.elements });
      return;
    }
    localStorage.setItem(UNREADABLE_KEY, saved);
    useBoardStore.setState({
      notice:
        "Your saved board couldn't be read, so this is a new one. " +
        "The old data is still stored in this browser.",
    });
  } catch {
    // Storage is blocked. The first save will fail too, and show the warning.
  }
}

/** Saves shortly after each change, and right away when the page is closing. */
export function startAutosave(): void {
  let { elements: savedElements, camera: savedCamera } = useBoardStore.getState();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    const { elements, camera, saveFailed } = useBoardStore.getState();
    try {
      // Writes only what changed here, so an idle tab never overwrites a busy one.
      if (elements !== savedElements) {
        localStorage.setItem(BOARD_KEY, serializeBoard(elements));
        savedElements = elements;
      }
      if (camera !== savedCamera) {
        localStorage.setItem(CAMERA_KEY, JSON.stringify(camera));
        savedCamera = camera;
      }
      if (saveFailed) useBoardStore.setState({ saveFailed: false });
    } catch {
      if (!saveFailed) useBoardStore.setState({ saveFailed: true });
    }
  };

  useBoardStore.subscribe((state, previous) => {
    if (state.elements === previous.elements && state.camera === previous.camera) return;
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY);
  });

  window.addEventListener("pagehide", () => {
    // Finishes any text that is still being typed.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    save();
  });
  // Phones may close a hidden page without any further warning.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") save();
  });
}
