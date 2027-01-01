import { useEffect, useRef, type RefObject } from "react";
import { panBy } from "../core/camera";
import type { Camera } from "../core/types";
import { useBoardStore } from "../store/store";
import { heightAboveKeyboard } from "./device";

const MARGIN = 16;

/**
 * Moves the board up when an on-screen keyboard would cover the text being typed, and back again
 * afterward. `bottom` changes whenever the text grows.
 */
export function useRoomForKeyboard(
  ref: RefObject<HTMLTextAreaElement | null>,
  bottom: number,
): void {
  /** The view from before, and the one it was moved to. */
  const moved = useRef<{ from: Camera; to: Camera } | null>(null);

  useEffect(() => {
    const makeRoom = () => {
      const height = heightAboveKeyboard();
      if (height === null || !ref.current) return;
      // Safari may already have pushed the whole page up, along with the toolbar.
      window.scrollTo(0, 0);
      const hidden = ref.current.getBoundingClientRect().bottom + MARGIN - height;
      if (hidden <= 0) return;
      const { camera, updateCamera } = useBoardStore.getState();
      const from = moved.current?.to === camera ? moved.current.from : camera;
      updateCamera((current) => panBy(current, { x: 0, y: -hidden }));
      moved.current = { from, to: useBoardStore.getState().camera };
    };
    makeRoom();
    window.visualViewport?.addEventListener("resize", makeRoom);
    return () => window.visualViewport?.removeEventListener("resize", makeRoom);
  }, [ref, bottom]);

  useEffect(
    () => () => {
      if (!moved.current) return;
      const { from, to } = moved.current;
      moved.current = null;
      window.scrollTo(0, 0);
      // Unless the board was moved by hand in the meantime.
      useBoardStore.getState().updateCamera((camera) => (camera === to ? from : camera));
    },
    [],
  );
}
