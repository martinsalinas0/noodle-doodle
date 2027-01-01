import { useEffect, useRef } from "react";
import { createFrameLoop } from "../render/frameLoop";
import { renderScene } from "../render/renderScene";
import { useBoardStore } from "../store/store";
import { usePanZoom } from "./usePanZoom";

export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  usePanZoom(canvasRef);

  // Drawing subscribes to the store directly, so a camera move never re-renders React.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const loop = createFrameLoop(() => {
      renderScene(ctx, {
        camera: useBoardStore.getState().camera,
        size: { width: canvas.clientWidth, height: canvas.clientHeight },
        dpr: window.devicePixelRatio || 1,
      });
    });

    const listeners = new AbortController();
    const resizeObserver = new ResizeObserver(loop.request);
    resizeObserver.observe(canvas);
    watchPixelRatio(loop.request, listeners.signal);
    const unsubscribe = useBoardStore.subscribe(loop.request);
    loop.request();

    return () => {
      listeners.abort();
      resizeObserver.disconnect();
      unsubscribe();
      loop.stop();
    };
  }, []);

  return <canvas ref={canvasRef} className="board" aria-label="Drawing board" />;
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
