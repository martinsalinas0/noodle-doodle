export type FrameLoop = { request: () => void; stop: () => void };

/** Runs `draw` on the next animation frame, at most once however often it's requested. */
export function createFrameLoop(draw: () => void): FrameLoop {
  let frame: number | null = null;
  return {
    request() {
      frame ??= requestAnimationFrame(() => {
        frame = null;
        draw();
      });
    },
    stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    },
  };
}
