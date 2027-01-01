import { useLayoutEffect, useRef, useState } from "react";
import { layoutLabel } from "../core/attachments";
import { worldToScreen } from "../core/camera";
import { styleOf, TEXT_LINE_HEIGHT } from "../core/elements";
import { angleOf, centerOf } from "../core/rotation";
import { themeColor } from "../core/theme";
import { alignShare, refitText } from "../core/transform";
import type { TextElement } from "../core/types";
import { fitText, fontFamily } from "../render/textLayout";
import { useBoardStore } from "../store/store";
import { useRoomForKeyboard } from "./useRoomForKeyboard";

export function TextEditor() {
  const element = useBoardStore((state) => state.editingText);
  return element && <TextArea key={element.id} element={element} />;
}

/** Lies exactly over where the canvas will draw the text. */
function TextArea({ element }: { element: TextElement }) {
  const camera = useBoardStore((state) => state.camera);
  const theme = useBoardStore((state) => state.theme);
  const finishTextEdit = useBoardStore((state) => state.finishTextEdit);
  const container = useBoardStore((state) =>
    state.elements.find(({ id }) => id === element.containerId),
  );
  const [text, setText] = useState(element.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const { fontSize } = element;

  useLayoutEffect(() => {
    const textArea = ref.current;
    if (!textArea) return;
    textArea.focus({ preventScroll: true });
    textArea.setSelectionRange(textArea.value.length, textArea.value.length);
  }, []);

  const finish = () => finishTextEdit(text);
  const typed = { ...element, text };
  // Text inside a shape stays in the middle of it while it grows.
  const placed = container ? layoutLabel(typed, container, fitText) : refitText(typed, fitText);
  useRoomForKeyboard(ref, placed.y + placed.height);
  const isWrapped = placed.wrapWidth !== undefined;
  // A textarea cuts off whatever sticks out of it, such as the tail of a j.
  const padding = fontSize / 2;
  // Without wrapping, leaves room for the caret at the end of the longest line.
  const caretRoom = isWrapped ? 0 : fontSize / 2;
  const middle = worldToScreen(centerOf(placed), camera);
  const left = -placed.width / 2 - padding - caretRoom * alignShare(element);
  const top = -placed.height / 2 - padding;

  return (
    <textarea
      ref={ref}
      className="text-editor"
      aria-label="Text"
      rows={1}
      wrap={isWrapped ? "soft" : "off"}
      value={text}
      // The canvas can't draw tabs the way a textarea does.
      onChange={(event) => setText(event.target.value.replaceAll("\t", "    "))}
      onKeyDown={(event) => {
        // While composing, such as in Japanese, Escape belongs to the input method.
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        finish();
      }}
      // Everything always fits, but tall characters from other fonts can nudge the text.
      onScroll={(event) => event.currentTarget.scrollTo(0, 0)}
      onBlur={(event) => {
        // Picking a custom color takes the focus, but the color is for this text.
        if (event.relatedTarget?.matches("input[type=color]")) return;
        // Still the active element when the whole window loses focus. Keep editing then.
        if (document.activeElement !== event.currentTarget) finish();
      }}
      style={{
        // Laid out in world units, then scaled and turned as a whole, so lines and letters
        // fall in the same places at every zoom, just like on the canvas.
        transform:
          `translate(${middle.x}px, ${middle.y}px) scale(${camera.zoom}) ` +
          `rotate(${angleOf(placed)}rad) translate(${left}px, ${top}px)`,
        whiteSpace: isWrapped ? "pre-wrap" : "pre",
        boxSizing: "content-box",
        padding,
        width: placed.width + caretRoom,
        height: placed.height,
        textAlign: styleOf(element, "textAlign"),
        fontFamily: fontFamily(element),
        fontSize,
        lineHeight: `${fontSize * TEXT_LINE_HEIGHT}px`,
        color: themeColor(element.strokeColor, theme),
        opacity: element.opacity,
        outlineWidth: 1 / camera.zoom,
        outlineOffset: 4 / camera.zoom - padding,
      }}
    />
  );
}
