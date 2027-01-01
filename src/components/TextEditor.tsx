import { useLayoutEffect, useRef, useState } from "react";
import { worldToScreen } from "../core/camera";
import { TEXT_LINE_HEIGHT } from "../core/elements";
import { themeColor } from "../core/theme";
import type { TextElement } from "../core/types";
import { measureText, TEXT_FONT_FAMILY } from "../render/textLayout";
import { useBoardStore } from "../store/store";

export function TextEditor() {
  const element = useBoardStore((state) => state.editingText);
  return element && <TextArea key={element.id} element={element} />;
}

/** Lies exactly over where the canvas will draw the text. */
function TextArea({ element }: { element: TextElement }) {
  const camera = useBoardStore((state) => state.camera);
  const theme = useBoardStore((state) => state.theme);
  const finishTextEdit = useBoardStore((state) => state.finishTextEdit);
  const [text, setText] = useState(element.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const { fontSize } = element;

  useLayoutEffect(() => {
    const textArea = ref.current;
    if (!textArea) return;
    textArea.focus({ preventScroll: true });
    textArea.setSelectionRange(textArea.value.length, textArea.value.length);
  }, []);

  const finish = () => finishTextEdit(text, measureText(text, fontSize));
  const position = worldToScreen(element, camera);
  const size = measureText(text, fontSize);

  return (
    <textarea
      ref={ref}
      className="text-editor"
      aria-label="Text"
      rows={1}
      wrap="off"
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
        // Still the active element when the whole window loses focus. Keep editing then.
        if (document.activeElement !== event.currentTarget) finish();
      }}
      style={{
        // Laid out in world units and scaled as a whole, so lines and letters
        // fall in the same places at every zoom, just like on the canvas.
        transform: `translate(${position.x}px, ${position.y}px) scale(${camera.zoom})`,
        // Room for the caret at the end of the longest line.
        width: size.width + fontSize / 2,
        height: size.height,
        fontFamily: TEXT_FONT_FAMILY,
        fontSize,
        lineHeight: `${fontSize * TEXT_LINE_HEIGHT}px`,
        color: themeColor(element.strokeColor, theme),
        opacity: element.opacity,
        outlineWidth: 1 / camera.zoom,
        outlineOffset: 4 / camera.zoom,
      }}
    />
  );
}
