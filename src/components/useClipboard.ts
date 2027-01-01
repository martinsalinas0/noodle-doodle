import { useEffect, type RefObject } from "react";
import { withLabels } from "../core/attachments";
import { screenToWorld } from "../core/camera";
import { createIdentity, createText, restyleElement } from "../core/elements";
import { parseImportedBoard, serializeBoard } from "../core/serialize";
import type { TextElement, Vec } from "../core/types";
import { fitText } from "../render/textLayout";
import { useBoardStore } from "../store/store";
import { addImages } from "./addImages";
import { isTextField } from "./useShortcuts";

/** Our own format, so that copied drawings don't show up as code in other apps. */
const BOARD_TYPE = "application/x-noodle-doodle";
const MAX_PASTED_TEXT = 20_000;
/** Longer lines of pasted text are wrapped. */
const MAX_PASTED_WIDTH = 600;

/** Copy, cut, and paste, plus dropping pictures onto the board. */
export function useClipboard(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    /** Where the mouse is over the board, if it is. */
    let pointer: Vec | null = null;

    const toScreen = (event: { clientX: number; clientY: number }): Vec => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const getPlace = (): Vec =>
      pointer ?? { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };

    const isElsewhere = (event: Event) =>
      isTextField(event.target) ||
      useBoardStore.getState().editingText !== null ||
      document.querySelector("dialog:modal") !== null;

    const copy = (event: ClipboardEvent): boolean => {
      const { elements, selectedIds } = useBoardStore.getState();
      if (isElsewhere(event) || selectedIds.size === 0 || !event.clipboardData) return false;
      const ids = withLabels(elements, selectedIds);
      const chosen = elements.filter(({ id }) => ids.has(id));
      const text = chosen.flatMap((element) => (element.type === "text" ? [element.text] : []));
      event.preventDefault();
      event.clipboardData.setData(BOARD_TYPE, serializeBoard(chosen));
      // For other apps.
      if (text.length > 0) event.clipboardData.setData("text/plain", text.join("\n"));
      return true;
    };

    const onCut = (event: ClipboardEvent) => {
      if (copy(event)) useBoardStore.getState().deleteSelected();
    };

    /** Without this, some browsers don't send copy events when no text is selected. */
    const allowCopy = (event: Event) => {
      if (!isElsewhere(event) && useBoardStore.getState().selectedIds.size > 0) {
        event.preventDefault();
      }
    };

    const onPaste = (event: ClipboardEvent) => {
      const data = event.clipboardData;
      if (isElsewhere(event) || !data) return;
      const { addCopies, setNotice, camera } = useBoardStore.getState();
      const center = screenToWorld(getPlace(), camera);

      const copied = data.getData(BOARD_TYPE);
      if (copied) {
        event.preventDefault();
        const board = parseImportedBoard(copied);
        if (board.ok) addCopies(board.elements, center);
        else setNotice(`That couldn't be pasted because ${board.error}.`);
        return;
      }
      const images = [...data.files].filter(({ type }) => type.startsWith("image/"));
      if (images.length > 0) {
        event.preventDefault();
        void addImages(images, getPlace());
        return;
      }
      const text = data.getData("text/plain");
      if (text.trim() === "") return;
      event.preventDefault();
      if (text.length > MAX_PASTED_TEXT) setNotice("That text is too long to paste.");
      else addCopies([createPastedText(text)], center);
    };

    const onDrop = (event: DragEvent) => {
      // Otherwise the browser would leave the board and open the file.
      event.preventDefault();
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length > 0 && !document.querySelector("dialog:modal")) {
        void addImages(files, toScreen(event));
      }
    };

    const trackPointer = (event: PointerEvent) => {
      pointer = event.pointerType === "touch" ? null : toScreen(event);
    };

    canvas.addEventListener("pointermove", trackPointer, { signal });
    canvas.addEventListener("pointerdown", trackPointer, { signal });
    canvas.addEventListener("pointerleave", () => (pointer = null), { signal });
    document.addEventListener("copy", copy, { signal });
    document.addEventListener("cut", onCut, { signal });
    document.addEventListener("beforecopy", allowCopy, { signal });
    document.addEventListener("beforecut", allowCopy, { signal });
    document.addEventListener("paste", onPaste, { signal });
    window.addEventListener("dragover", (event) => event.preventDefault(), { signal });
    window.addEventListener("drop", onDrop, { signal });
    return () => listeners.abort();
  }, [canvasRef]);
}

function createPastedText(pasted: string): TextElement {
  const { style } = useBoardStore.getState();
  const text = pasted.replace(/\r\n?/g, "\n").replaceAll("\t", "    ").replace(/\n+$/, "");
  const { font, textAlign } = style;
  const element = restyleElement(
    { ...createText(createIdentity(style), { x: 0, y: 0 }, style.fontSize), text },
    { font, textAlign },
  );
  const fitted = fitText(element);
  return fitted.width > MAX_PASTED_WIDTH
    ? fitText({ ...element, wrapWidth: MAX_PASTED_WIDTH })
    : fitted;
}
