import { useEffect, type RefObject } from "react";
import { screenToWorld } from "../core/camera";
import type { Point, Vec } from "../core/types";
import { useBoardStore } from "../store/store";
import { getTool } from "../tools";
import type { Tool, ToolContext, ToolEvent } from "../tools/types";

type Gesture = { tool: Tool; pointerId: number; pointerType: string; last: ToolEvent };

/** Sends pointer input on the canvas to the active tool, in world coordinates. */
export function useTool(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const listeners = new AbortController();
    const { signal } = listeners;
    let gesture: Gesture | null = null;

    const getContext = (): ToolContext => {
      const { style, setDraft, commitElement } = useBoardStore.getState();
      return { style, setDraft, commit: commitElement };
    };

    const toToolEvent = (event: PointerEvent): ToolEvent => {
      const { camera } = useBoardStore.getState();
      const rect = canvas.getBoundingClientRect();
      const toWorld = ({ clientX, clientY }: PointerEvent): Vec =>
        screenToWorld({ x: clientX - rect.left, y: clientY - rect.top }, camera);
      const toPoint = (sample: PointerEvent): Point =>
        // Only a stylus reports real pressure. Others send a constant.
        sample.pointerType === "pen"
          ? { ...toWorld(sample), pressure: sample.pressure }
          : toWorld(sample);

      const batched = event.type === "pointermove" ? (event.getCoalescedEvents?.() ?? []) : [];
      // A stylus reports zero pressure as it lifts, which would pinch the end of the stroke.
      const samples = event.type === "pointerup" ? [] : batched.length > 0 ? batched : [event];
      return {
        world: toWorld(event),
        path: samples.map(toPoint),
        shift: event.shiftKey,
        zoom: camera.zoom,
      };
    };

    const cancel = () => {
      if (!gesture) return;
      const { tool } = gesture;
      gesture = null;
      tool.onCancel(getContext());
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.defaultPrevented) return;
      if (gesture) {
        // A second finger means the first one was the start of a pinch, not a stroke.
        // A palm resting on the screen must not interrupt a stylus, though.
        if (gesture.pointerType === "touch") cancel();
        return;
      }
      // Ctrl-click opens the context menu on a Mac.
      if (!event.isPrimary || event.button !== 0 || event.ctrlKey) return;
      canvas.setPointerCapture(event.pointerId);
      const tool = getTool(useBoardStore.getState().toolId);
      const last = toToolEvent(event);
      gesture = { tool, pointerId: event.pointerId, pointerType: event.pointerType, last };
      tool.onPointerDown(last, getContext());
    };

    const onPointerMove = (event: PointerEvent) => {
      if (gesture?.pointerId !== event.pointerId) return;
      gesture.last = toToolEvent(event);
      gesture.tool.onPointerMove(gesture.last, getContext());
    };

    const onPointerUp = (event: PointerEvent) => {
      if (gesture?.pointerId !== event.pointerId) return;
      const { tool } = gesture;
      gesture = null;
      tool.onPointerUp(toToolEvent(event), getContext());
    };

    const onPointerLost = (event: PointerEvent) => {
      if (gesture?.pointerId === event.pointerId) cancel();
    };

    const onKey = (event: KeyboardEvent) => {
      if (!gesture) return;
      if (event.key === "Escape") cancel();
      else if (event.key === "Shift") {
        // Apply or release the constraint right away, without waiting for movement.
        gesture.last = { ...gesture.last, path: [], shift: event.type === "keydown" };
        gesture.tool.onPointerMove(gesture.last, getContext());
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown, { signal });
    canvas.addEventListener("pointermove", onPointerMove, { signal });
    canvas.addEventListener("pointerup", onPointerUp, { signal });
    canvas.addEventListener("pointercancel", onPointerLost, { signal });
    canvas.addEventListener("lostpointercapture", onPointerLost, { signal });
    window.addEventListener("keydown", onKey, { signal });
    window.addEventListener("keyup", onKey, { signal });
    const unsubscribe = useBoardStore.subscribe((state) => {
      if (gesture && state.toolId !== gesture.tool.id) cancel();
    });

    return () => {
      cancel();
      unsubscribe();
      listeners.abort();
    };
  }, [canvasRef]);
}
