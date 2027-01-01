import { useEffect, useRef } from "react";
import { createFrameLoop } from "../render/frameLoop";
import { LASER_TIME } from "../render/drawLaser";
import { onPictureReady } from "../render/pictures";
import { renderScene } from "../render/renderScene";
import { useBoardStore } from "../store/store";
import { TextEditor } from "./TextEditor";
import { useClipboard } from "./useClipboard";
import { usePanZoom } from "./usePanZoom";
import { useTool } from "./useTool";

export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Order matters: panning claims its pointer events before the tool sees them.
  usePanZoom(canvasRef);
  useTool(canvasRef);
  useClipboard(canvasRef);

  // Drawing subscribes to the store directly, so camera moves and strokes never re-render React.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const loop = createFrameLoop(() => {
      const state = useBoardStore.getState();
      const { camera, draft, marquee, selectedIds, editingText, theme, hints, backdrop, foundId } = state;
      const now = performance.now();
      const laser = state.laser.filter(({ time }) => now - time < LASER_TIME);
      // The editor shows this text instead.
      const elements = (state.preview ?? state.elements).filter(({ id }) => id !== editingText?.id);
      renderScene(ctx, {
        camera,
        theme,
        backdrop,
        laser,
        now,
        elements,
        draft,
        selected: elements.filter(({ id }) => selectedIds.has(id)),
        marquee,
        targets: elements.filter(({ id }) => hints.targetIds.includes(id)),
        guides: hints.guides,
        found: elements.find(({ id }) => id === foundId),
        size: { width: canvas.clientWidth, height: canvas.clientHeight },
        dpr: window.devicePixelRatio || 1,
      });
      // Keeps drawing until the whole line has faded.
      if (laser.length > 0) loop.request();
    });

    const listeners = new AbortController();
    const resizeObserver = new ResizeObserver(loop.request);
    resizeObserver.observe(canvas);
    watchPixelRatio(loop.request, listeners.signal);
    // Text drawn before the font arrived needs drawing again.
    document.fonts.addEventListener("loadingdone", loop.request, { signal: listeners.signal });
    const unsubscribe = useBoardStore.subscribe(loop.request);
    const stopWaiting = onPictureReady(loop.request);
    loop.request();

    return () => {
      listeners.abort();
      resizeObserver.disconnect();
      unsubscribe();
      stopWaiting();
      loop.stop();
    };
  }, []);

  return (
    <div className="board-area">
      <canvas ref={canvasRef} className="board" aria-label="Drawing board" />
      <TextEditor />
    </div>
  );
}

/** Fires when the window moves to a screen with a different density. */
function watchPixelRatio(onChange: () => void, signal: AbortSignal): void {
  // The query only matches the current ratio, so it has to be rebuilt after each change.
  const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  query.addEventListener(
    "change",
    () => {
      onChange();
      watchPixelRatio(onChange, signal);
    },
    { once: true, signal },
  );
}
