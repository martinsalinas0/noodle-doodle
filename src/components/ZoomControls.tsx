import { zoomAt } from "../core/camera";
import { useBoardStore } from "../store/store";
import { IconButton } from "./IconButton";
import { showWholeBoard } from "./showWholeBoard";
import { Tooltip } from "./Tooltip";

const ZOOM_STEP = 1.25;

/** Hidden on narrow screens, where pinching does the same. */
export function ZoomControls() {
  const zoom = useBoardStore((state) => state.camera.zoom);
  const isEmpty = useBoardStore((state) => state.elements.length === 0);
  const updateCamera = useBoardStore((state) => state.updateCamera);

  const zoomTo = (next: number) => {
    const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    updateCamera((camera) => zoomAt(camera, center, next));
  };
  const percent = `${Math.round(zoom * 100)}%`;

  return (
    <div className="zoom-controls" role="toolbar" aria-label="Zoom">
      <IconButton label="Zoom out" onClick={() => zoomTo(zoom / ZOOM_STEP)}>
        <path d="M6 12.1l12-.2" />
      </IconButton>
      <button
        type="button"
        className="text-button zoom-level"
        aria-label={`Zoom is ${percent}. Reset to 100%`}
        onClick={(event) => {
          zoomTo(1);
          if (event.detail > 0) event.currentTarget.blur();
        }}
      >
        <span>{percent}</span>
        <Tooltip label="Reset to 100%" />
      </button>
      <IconButton label="Zoom in" onClick={() => zoomTo(zoom * ZOOM_STEP)}>
        <path d="M6 12.1l12-.2M12 6l.1 12" />
      </IconButton>
      <IconButton label="Zoom to fit" disabled={isEmpty} onClick={showWholeBoard}>
        <path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15M9 9.5l6-.2v5.2l-6 .2z" />
      </IconButton>
    </div>
  );
}
