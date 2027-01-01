import { useEffect, type RefObject } from "react";
import { screenToWorld } from "../core/camera";
import type { Point, Vec } from "../core/types";
import { fitText } from "../render/textLayout";
import { finishTyping } from "../store/finishTyping";
import { useBoardStore } from "../store/store";
import { getTool } from "../tools";
import type { Tool, ToolContext, ToolEvent } from "../tools/types";

type Gesture = { tool: Tool; pointerId: number; pointerType: string; last: ToolEvent };

const DOUBLE_CLICK_TIME = 400;
const DOUBLE_CLICK_DISTANCE = { mouse: 6, touch: 24 };

const STYLUS_NOTICE =
  "Now that you're using a stylus, one finger moves the board. You can change that in the menu.";

/** Whether one finger moves the board instead of using the active tool. */
export function isFingerForMoving(): boolean {
  const { fingers, toolId } = useBoardStore.getState();
  return fingers === "move" && !["select", "text", "note"].includes(toolId);
}

/** Sends pointer input on the canvas to the active tool, in world coordinates. */
export function useTool(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const listeners = new AbortController();
    const { signal } = listeners;
    let gesture: Gesture | null = null;
    let lastPress: PointerEvent | null = null;
    let isDoubleClick = false;
    let elementsAtStart = useBoardStore.getState().elements;
    let cursorToolId = useBoardStore.getState().toolId;

    const getContext = (): ToolContext => {
      const state = useBoardStore.getState();
      const getView = () => ({
        ...screenToWorld({ x: 0, y: 0 }, state.camera),
        width: canvas.clientWidth / state.camera.zoom,
        height: canvas.clientHeight / state.camera.zoom,
      });
      return { ...state, commit: state.commitElement, fitText, getView };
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
        free: event.ctrlKey || event.metaKey,
        zoom: camera.zoom,
        coarse: event.pointerType === "touch",
        isDoubleClick,
      };
    };

    /** Counted here because browsers don't agree on when touches make a dblclick event. */
    const countPress = (event: PointerEvent) => {
      const reach = DOUBLE_CLICK_DISTANCE[event.pointerType === "touch" ? "touch" : "mouse"];
      isDoubleClick =
        lastPress !== null &&
        event.timeStamp - lastPress.timeStamp < DOUBLE_CLICK_TIME &&
        Math.hypot(event.clientX - lastPress.clientX, event.clientY - lastPress.clientY) < reach;
      // A third press starts over.
      lastPress = isDoubleClick ? null : event;
    };

    const updateCursor = (event?: PointerEvent) => {
      const tool = getTool(useBoardStore.getState().toolId);
      const cursor = event && tool.getCursor?.(toToolEvent(event), getContext());
      canvas.style.setProperty("--tool-cursor", cursor ?? (tool.getCursor ? "default" : "crosshair"));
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
        const isPalm = gesture.pointerType === "touch" && event.pointerType === "pen";
        if (gesture.pointerType === "touch") cancel();
        // The palm often lands before the stylus, which should still draw.
        if (!isPalm) return;
      }
      // Ctrl-click opens the context menu on a Mac.
      if (!event.isPrimary || event.button !== 0 || event.ctrlKey) return;
      if (useBoardStore.getState().editingText) {
        // Clicking away only saves the text. It doesn't also draw or start more text.
        finishTyping();
        return;
      }
      if (event.pointerType === "touch" && isFingerForMoving()) return;
      if (event.pointerType === "pen" && navigator.maxTouchPoints > 0) {
        const { fingers, setFingers, setNotice } = useBoardStore.getState();
        if (fingers === null) {
          setFingers("move");
          setNotice(STYLUS_NOTICE);
        }
      }
      countPress(event);
      canvas.setPointerCapture(event.pointerId);
      const tool = getTool(useBoardStore.getState().toolId);
      const last = toToolEvent(event);
      gesture = { tool, pointerId: event.pointerId, pointerType: event.pointerType, last };
      elementsAtStart = useBoardStore.getState().elements;
      tool.onPointerDown(last, getContext());
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!gesture) updateCursor(event);
      if (gesture?.pointerId !== event.pointerId) return;
      gesture.last = toToolEvent(event);
      gesture.tool.onPointerMove(gesture.last, getContext());
    };

    const onPointerUp = (event: PointerEvent) => {
      if (gesture?.pointerId !== event.pointerId) return;
      const { tool } = gesture;
      gesture = null;
      tool.onPointerUp(toToolEvent(event), getContext());
      updateCursor(event);
    };

    const onPointerLost = (event: PointerEvent) => {
      if (gesture?.pointerId === event.pointerId) cancel();
    };

    const onKey = (event: KeyboardEvent) => {
      if (!gesture) return;
      if (event.key === "Escape") {
        cancel();
        // Already used up, so it should not also clear the selection.
        event.preventDefault();
      } else if (["Shift", "Control", "Meta"].includes(event.key)) {
        // Apply or release the constraint right away, without waiting for movement.
        const { shiftKey: shift, ctrlKey, metaKey } = event;
        gesture.last = { ...gesture.last, path: [], shift, free: ctrlKey || metaKey };
        gesture.tool.onPointerMove(gesture.last, getContext());
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown, { signal });
    // After a tap, browsers send a mousedown that would take focus from a just-opened editor.
    canvas.addEventListener("mousedown", (event) => event.preventDefault(), { signal });
    // iPhones only bring up the keyboard for a click, which comes after the editor has opened.
    const onClick = () =>
      document.querySelector<HTMLElement>(".text-editor")?.focus({ preventScroll: true });
    canvas.addEventListener("click", onClick, { signal });
    // Otherwise iPads may take quick strokes of a Pencil for handwriting.
    canvas.addEventListener("touchmove", (event) => event.preventDefault(), {
      signal,
      passive: false,
    });
    canvas.addEventListener("pointermove", onPointerMove, { signal });
    canvas.addEventListener("pointerup", onPointerUp, { signal });
    canvas.addEventListener("pointercancel", onPointerLost, { signal });
    canvas.addEventListener("lostpointercapture", onPointerLost, { signal });
    window.addEventListener("keydown", onKey, { signal });
    window.addEventListener("keyup", onKey, { signal });
    const unsubscribe = useBoardStore.subscribe((state) => {
      // Edits from elsewhere, such as a Delete key press, would be overwritten by the gesture.
      if (gesture && (state.toolId !== gesture.tool.id || state.elements !== elementsAtStart)) {
        cancel();
      }
      if (state.toolId !== cursorToolId) {
        cursorToolId = state.toolId;
        updateCursor();
      }
    });

    return () => {
      cancel();
      unsubscribe();
      listeners.abort();
    };
  }, [canvasRef]);
}
