import { useEffect, useRef, useState, type ReactNode } from "react";
import { withLabels } from "../core/attachments";
import { appliesTo, NOTE_COLOR, styleOf, type StyleChoices } from "../core/elements";
import { ERASER_MODES, ERASER_SIZES } from "../core/erase";
import {
  FILL_COLORS,
  FONT_SIZES,
  OPACITIES,
  STROKE_COLORS,
  STROKE_STYLES,
  STROKE_WIDTHS,
  LINE_ROUTES,
  TEXT_ALIGNS,
  TEXT_FONTS,
} from "../core/palette";
import { themeColor } from "../core/theme";
import type { DoodleElement } from "../core/types";
import { finishTyping } from "../store/finishTyping";
import { useBoardStore } from "../store/store";
import { IconButton } from "./IconButton";

/** Choices that also reach the text inside selected shapes. */
const LABEL_KEYS = new Set<keyof StyleChoices>(["fontSize", "font", "textAlign", "opacity"]);

/** Styles the selection or the text being typed, and sets the default for new elements. */
export function StylePanel() {
  const toolId = useBoardStore((state) => state.toolId);
  const elements = useBoardStore((state) => state.elements);
  const selectedIds = useBoardStore((state) => state.selectedIds);
  const editingText = useBoardStore((state) => state.editingText);
  const defaults = useBoardStore((state) => state.style);
  const theme = useBoardStore((state) => state.theme);
  const applyStyle = useBoardStore((state) => state.applyStyle);
  const isFolded = useBoardStore((state) => state.isStyleFolded);
  const setFolded = useBoardStore((state) => state.setStyleFolded);
  const eraserMode = useBoardStore((state) => state.eraserMode);
  const setEraserMode = useBoardStore((state) => state.setEraserMode);
  const eraserSize = useBoardStore((state) => state.eraserSize);
  const setEraserSize = useBoardStore((state) => state.setEraserSize);
  // Only matters on small screens, where the panel would cover the board.
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof HTMLCanvasElement) setIsOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  const targets = editingText
    ? [editingText]
    : elements.filter(({ id, locked }) => selectedIds.has(id) && !locked);
  // Changes to these also reach the text inside selected shapes.
  const labelIds = editingText ? new Set() : withLabels(elements, selectedIds);
  const labels = elements.filter(({ id }) => labelIds.has(id) && !selectedIds.has(id));
  /** Each picking session of a custom color is undone as one change. */
  const pickCount = useRef(0);
  const isErasing = toolId === "eraser";
  const isDrawing = toolId !== "select" && !isErasing && toolId !== "laser";
  if (!isDrawing && !isErasing && targets.length === 0) return null;

  const defaultType = isDrawing && targets.length === 0 ? toolId : null;
  const targetsFor = (key: keyof StyleChoices): DoodleElement[] =>
    [...targets, ...(LABEL_KEYS.has(key) ? labels : [])].filter(({ type }) =>
      appliesTo(key, type),
    );
  const isOffered = (key: keyof StyleChoices) =>
    defaultType ? appliesTo(key, defaultType) : targetsFor(key).length > 0;
  /** What the targets that have this kind of style use now. */
  const valuesOf = <K extends keyof StyleChoices>(key: K): StyleChoices[K][] =>
    defaultType ? [defaults[key]] : targetsFor(key).map((target) => styleOf(target, key));
  const isOnlyNotes =
    defaultType === "note" || targetsFor("fillColor").every(({ type }) => type === "note");
  const isFilled = isOffered("fillStyle") && valuesOf("fillColor").some((color) => color !== null);
  const [firstColor] = valuesOf("strokeColor");

  /** A note always has a color, even if new shapes are left empty. */
  const emptyValue = (key: keyof StyleChoices) =>
    key === "fillColor" && defaultType === "note" ? NOTE_COLOR : null;

  const option = <K extends keyof StyleChoices>(
    key: K,
    value: StyleChoices[K],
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
      aria-pressed={valuesOf(key).every((current) => (current ?? emptyValue(key)) === value)}
      onClick={() => applyStyle({ [key]: value })}
    >
      {children}
    </button>
  );
  const customColor = (
    key: "strokeColor" | "fillColor",
    palette: readonly { value: string }[],
    label: string,
  ) => {
    const [color] = valuesOf(key);
    const isCustom =
      typeof color === "string" &&
      !palette.some(({ value }) => value === color) &&
      valuesOf(key).every((current) => current === color);
    return (
      <label className="style-option custom-color" title={label} data-active={isCustom}>
        <span
          className="swatch swatch-custom"
          style={isCustom ? { background: color } : undefined}
        />
        <input
          type="color"
          aria-label={label}
          value={color ?? palette[0]?.value}
          onClick={() => pickCount.current++}
          onChange={(event) =>
            applyStyle({ [key]: event.target.value }, `${key} ${pickCount.current}`)
          }
          onBlur={(event) => {
            const isStillHere = document.activeElement === event.currentTarget;
            const isEditor = event.relatedTarget?.matches(".text-editor");
            if (editingText && !isStillHere && !isEditor) finishTyping();
          }}
        />
      </label>
    );
  };
  const swatch = (color: string) => (
    <span className="swatch" style={{ background: themeColor(color, theme) }} />
  );

  return (
    <div
      className="style-controls"
      onMouseDown={(event) => {
        // iPhones and iPads only open the color picker when its input gets the focus.
        if (event.target instanceof HTMLInputElement) return;
        // Keeps focus where it is, so choosing a style doesn't end a text edit.
        event.preventDefault();
      }}
    >
      <div className="style-toggle" data-folded={isFolded}>
        <IconButton
          label="Style"
          pressed={isOpen}
          onClick={() => {
            setIsOpen(!isOpen);
            setFolded(false);
          }}
        >
          <circle cx="12" cy="12" r="7" fill={firstColor && themeColor(firstColor, theme)} />
        </IconButton>
      </div>
      <div
        className="style-panel"
        data-open={isOpen}
        data-folded={isFolded}
        role="group"
        aria-label="Style options"
      >
        <button
          type="button"
          className="style-fold"
          aria-label="Fold the style panel"
          onClick={() => {
            setIsOpen(false);
            setFolded(true);
          }}
        >
          Style
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m14.6 6.3-5.8 5.8 6 5.7" />
          </svg>
        </button>
        {isErasing && (
          <Section title="Eraser" isStacked>
            {ERASER_MODES.map(({ value, name, label }) => (
              <button
                key={value}
                type="button"
                className="style-option"
                aria-label={label}
                aria-pressed={eraserMode === value}
                onClick={() => setEraserMode(value)}
              >
                {name}
              </button>
            ))}
            {eraserMode === "touched" && (
              <p>Cuts pen strokes, lines, and arrows. Shapes, text, and pictures stay.</p>
            )}
          </Section>
        )}
        {isErasing && eraserMode === "touched" && (
          <Section title="Eraser size">
            {ERASER_SIZES.map(({ name, value }, index) => (
              <button
                key={value}
                type="button"
                className="style-option"
                aria-label={`${name} eraser`}
                title={`${name} eraser`}
                aria-pressed={eraserSize === value}
                onClick={() => setEraserSize(value)}
              >
                <span className="eraser-sample" style={{ width: 6 + index * 4 }} />
              </button>
            ))}
          </Section>
        )}
        {isOffered("strokeColor") && (
          <Section title="Stroke">
            {STROKE_COLORS.map(({ name, value }) =>
              option("strokeColor", value, `${name} stroke`, swatch(value)),
            )}
            {customColor("strokeColor", STROKE_COLORS, "Custom stroke color")}
          </Section>
        )}
        {isOffered("fillColor") && (
          <Section title="Fill">
            {!isOnlyNotes &&
              option("fillColor", null, "No fill", <span className="swatch swatch-none" />)}
            {FILL_COLORS.map(({ name, value }) =>
              option("fillColor", value, `${name} fill`, swatch(value)),
            )}
            {customColor("fillColor", FILL_COLORS, "Custom fill color")}
          </Section>
        )}
        {isFilled && (
          <Section title="Fill style">
            {option("fillStyle", "sketchy", "Sketchy fill", "Sketchy")}
            {option("fillStyle", "solid", "Solid fill", "Solid")}
          </Section>
        )}
        {isOffered("fontSize") && (
          <Section title="Font size">
            {FONT_SIZES.map((size) => option("fontSize", size, `Font size ${size}`, size))}
          </Section>
        )}
        {isOffered("font") && (
          <Section title="Font">
            {TEXT_FONTS.map(({ name, value }) => option("font", value, `${name} font`, name))}
          </Section>
        )}
        {isOffered("textAlign") && (
          <Section title="Text alignment">
            {TEXT_ALIGNS.map(({ name, value, icon }) =>
              option("textAlign", value, `${name} text`, <Icon path={icon} />),
            )}
          </Section>
        )}
        {isOffered("route") && (
          <Section title="Line shape">
            {LINE_ROUTES.map(({ name, value, icon }) =>
              option("route", value, `${name} line shape`, <Icon path={icon} />),
            )}
          </Section>
        )}
        {isOffered("strokeWidth") && (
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
        {isOffered("strokeStyle") && (
          <Section title="Line style">
            {STROKE_STYLES.map(({ name, value }) =>
              option(
                "strokeStyle",
                value,
                `${name} line`,
                <span className="line-sample" style={{ borderTopStyle: value }} />,
              ),
            )}
          </Section>
        )}
        {isOffered("opacity") && (
          <Section title="Opacity">
            {OPACITIES.map((value) => {
              const percent = Math.round(value * 100);
              return option("opacity", value, `${percent}% opacity`, percent);
            })}
          </Section>
        )}
      </div>
    </div>
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg className="style-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function Section({
  title,
  isStacked,
  children,
}: {
  title: string;
  isStacked?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="style-section" data-stacked={isStacked} role="group" aria-label={title}>
      <span aria-hidden="true">{title}</span>
      <div>{children}</div>
    </div>
  );
}
