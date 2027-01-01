import { zoomAt } from "../core/camera";
import { useBoardStore } from "../store/store";
import { IconButton } from "./IconButton";

const ZOOM_STEP = 1.25;

/** Hidden on narrow screens, where pinching does the same. */
export function ZoomControls() {
  const zoom = useBoardStore((state) => state.camera.zoom);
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
        title="Reset to 100%"
        onClick={(event) => {
          zoomTo(1);
          if (event.detail > 0) event.currentTarget.blur();
        }}
      >
        {percent}
      </button>
      <IconButton label="Zoom in" onClick={() => zoomTo(zoom * ZOOM_STEP)}>
        <path d="M6 12.1l12-.2M12 6l.1 12" />
      </IconButton>
    </div>
  );
}
