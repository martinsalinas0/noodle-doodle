import { useState, type ReactNode } from "react";
import { hasFill, hasStrokeWidth, type ElementStyle } from "../core/elements";
import { FILL_COLORS, OPACITIES, STROKE_COLORS, STROKE_WIDTHS } from "../core/palette";
import { themeColor } from "../core/theme";
import type { DoodleElement } from "../core/types";
import { useBoardStore } from "../store/store";
import { IconButton } from "./IconButton";

/** Styles the selection or the text being typed, and sets the default for new elements. */
export function StylePanel() {
  const toolId = useBoardStore((state) => state.toolId);
  const elements = useBoardStore((state) => state.elements);
  const selectedIds = useBoardStore((state) => state.selectedIds);
  const editingText = useBoardStore((state) => state.editingText);
  const defaults = useBoardStore((state) => state.style);
  const theme = useBoardStore((state) => state.theme);
  const applyStyle = useBoardStore((state) => state.applyStyle);
  // Only matters on small screens, where the panel would cover the board.
  const [isOpen, setIsOpen] = useState(false);

  const targets = editingText ? [editingText] : elements.filter(({ id }) => selectedIds.has(id));
  if (toolId === "select" && targets.length === 0) return null;

  const types: DoodleElement["type"][] =
    targets.length > 0 ? targets.map(({ type }) => type) : toolId === "select" ? [] : [toolId];
  const styles: ElementStyle[] = targets.length > 0 ? targets : [defaults];

  const option = <K extends keyof ElementStyle>(
    key: K,
    value: ElementStyle[K],
    label: string,
    children: ReactNode,
  ) => (
    <button
      key={label}
      type="button"
      className="style-option"
      aria-label={label}
      title={label}
      // With a mixed selection, no option is marked.
      aria-pressed={styles.every((style) => style[key] === value)}
      onClick={() => applyStyle({ [key]: value })}
    >
      {children}
    </button>
  );
  const swatch = (color: string) => (
    <span className="swatch" style={{ background: themeColor(color, theme) }} />
  );

  return (
    // Keeps focus where it is, so choosing a color doesn't end a text edit.
    <div className="style-controls" onMouseDown={(event) => event.preventDefault()}>
      <div className="style-toggle">
        <IconButton label="Style" pressed={isOpen} onClick={() => setIsOpen(!isOpen)}>
          <circle cx="12" cy="12" r="7" fill={styles[0] && themeColor(styles[0].strokeColor, theme)} />
        </IconButton>
      </div>
      <div className="style-panel" data-open={isOpen} role="group" aria-label="Style options">
        <Section title="Stroke">
          {STROKE_COLORS.map(({ name, value }) =>
            option("strokeColor", value, `${name} stroke`, swatch(value)),
          )}
        </Section>
        {types.some(hasFill) && (
          <Section title="Fill">
            {option("fillColor", null, "No fill", <span className="swatch swatch-none" />)}
            {FILL_COLORS.map(({ name, value }) =>
              option("fillColor", value, `${name} fill`, swatch(value)),
            )}
          </Section>
        )}
        {types.some(hasStrokeWidth) && (
          <Section title="Width">
            {STROKE_WIDTHS.map(({ name, value }) =>
              option(
                "strokeWidth",
                value,
                `${name} stroke`,
                <span className="width-sample" style={{ height: value }} />,
              ),
            )}
          </Section>
        )}
        <Section title="Opacity">
          {OPACITIES.map((value) => {
            const percent = Math.round(value * 100);
            return option("opacity", value, `${percent}% opacity`, percent);
          })}
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="style-section" role="group" aria-label={title}>
      <span aria-hidden="true">{title}</span>
      <div>{children}</div>
    </div>
  );
}
