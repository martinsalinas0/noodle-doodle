import { useEffect, type RefObject } from "react";
import { panBy, pinch, zoomAt } from "../core/camera";
import type { Vec } from "../core/types";
import { useBoardStore } from "../store/store";
import { isFingerForMoving } from "./useTool";
import { isTextField } from "./useShortcuts";

const LINE_HEIGHT = 16;
const ZOOM_SPEED = 0.01;
/** Mouse wheels report about 100 per notch and trackpads 1-10, so cap the big jumps. */
const MAX_ZOOM_DELTA = 25;

/** Safari reports trackpad pinches with its own non-standard event. */
type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number };

/**
 * Camera input: space-drag, middle-drag, and wheel to pan; ctrl/cmd-wheel and pinch to zoom.
 * One-finger touches are left alone for the drawing tools, unless a stylus does the drawing.
 */
export function usePanZoom(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    // Includes the text editor, so scrolling over it still moves the board.
    const area = canvas?.parentElement;
    if (!canvas || !area) return;

    const { updateCamera } = useBoardStore.getState();
    const listeners = new AbortController();
    const { signal } = listeners;
    const touches = new Map<number, Vec>();
    let drag: { pointerId: number; last: Vec } | null = null;
    /** The stylus that is drawing. Touches are from the palm meanwhile. */
    let stylusId: number | null = null;
    let spaceHeld = false;
    let gestureStartZoom = 1;

    const toScreen = (event: { clientX: number; clientY: number }): Vec => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const updateCursor = () => {
      canvas.dataset.pan = drag ? "active" : spaceHeld ? "ready" : "off";
    };

    const firstTwoTouches = (): [Vec, Vec] | null => {
      const [a, b] = touches.values();
      return a && b ? [a, b] : null;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "pen") {
        stylusId = event.pointerId;
        touches.clear();
      }
      if (event.pointerType === "touch") {
        if (stylusId !== null) return;
        touches.set(event.pointerId, toScreen(event));
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      const wantsPan = event.button === 1 || (event.button === 0 && spaceHeld);
      if (!wantsPan || drag) return;
      // Also tells the active tool to ignore this press.
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      drag = { pointerId: event.pointerId, last: toScreen(event) };
      updateCursor();
    };

    const onPointerMove = (event: PointerEvent) => {
      const point = toScreen(event);
      if (touches.has(event.pointerId)) {
        const last = touches.get(event.pointerId);
        const before = firstTwoTouches();
        touches.set(event.pointerId, point);
        const after = firstTwoTouches();
        if (before && after) updateCamera((camera) => pinch(camera, before, after));
        else if (last && isFingerForMoving()) {
          updateCamera((camera) => panBy(camera, { x: point.x - last.x, y: point.y - last.y }));
        }
      } else if (drag?.pointerId === event.pointerId) {
        const delta = { x: point.x - drag.last.x, y: point.y - drag.last.y };
        drag.last = point;
        updateCamera((camera) => panBy(camera, delta));
      }
    };

    const onPointerEnd = (event: PointerEvent) => {
      touches.delete(event.pointerId);
      if (stylusId === event.pointerId) stylusId = null;
      if (drag?.pointerId === event.pointerId) {
        drag = null;
        updateCursor();
      }
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? LINE_HEIGHT
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? canvas.clientHeight
            : 1;
      let dx = event.deltaX * unit;
      let dy = event.deltaY * unit;

      if (event.ctrlKey || event.metaKey) {
        const delta = Math.max(-MAX_ZOOM_DELTA, Math.min(MAX_ZOOM_DELTA, dy));
        const factor = Math.exp(-delta * ZOOM_SPEED);
        updateCamera((camera) => zoomAt(camera, toScreen(event), camera.zoom * factor));
        return;
      }
      // Some browsers don't turn shift-wheel into horizontal scrolling themselves.
      if (event.shiftKey && dx === 0) [dx, dy] = [dy, 0];
      updateCamera((camera) => panBy(camera, { x: -dx, y: -dy }));
    };

    const onGestureStart = (event: Event) => {
      event.preventDefault();
      gestureStartZoom = useBoardStore.getState().camera.zoom;
    };

    const onGestureChange = (event: Event) => {
      event.preventDefault();
      // On iOS the same pinch also arrives as pointer events, which already handle it.
      if (touches.size > 0) return;
      const gesture = event as GestureEvent;
      updateCamera((camera) =>
        zoomAt(camera, toScreen(gesture), gestureStartZoom * gesture.scale),
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || usesSpaceKey(event.target)) return;
      event.preventDefault();
      spaceHeld = true;
      updateCursor();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      spaceHeld = false;
      updateCursor();
    };

    const onBlur = () => {
      spaceHeld = false;
      updateCursor();
    };

    canvas.addEventListener("pointerdown", onPointerDown, { signal });
    canvas.addEventListener("pointermove", onPointerMove, { signal });
    canvas.addEventListener("pointerup", onPointerEnd, { signal });
    canvas.addEventListener("pointercancel", onPointerEnd, { signal });
    canvas.addEventListener("lostpointercapture", onPointerEnd, { signal });
    // Not passive, so we can stop the browser from scrolling or zooming the page.
    area.addEventListener("wheel", onWheel, { signal, passive: false });
    area.addEventListener("gesturestart", onGestureStart, { signal, passive: false });
    area.addEventListener("gesturechange", onGestureChange, { signal, passive: false });
    window.addEventListener("keydown", onKeyDown, { signal });
    window.addEventListener("keyup", onKeyUp, { signal });
    window.addEventListener("blur", onBlur, { signal });

    return () => listeners.abort();
  }, [canvasRef]);
}

/** Space types in text fields and presses buttons, so leave it alone there. */
function usesSpaceKey(target: EventTarget | null): boolean {
  return isTextField(target) || (target instanceof Element && target.closest("button") !== null);
}
