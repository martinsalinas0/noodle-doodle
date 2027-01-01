import { getStroke } from "perfect-freehand";
import rough from "roughjs";
import type { Drawable, Options } from "roughjs/bin/core";
import { FILL_GAP, NOTE_COLOR, PEN_WIDTH_SCALE } from "../core/elements";
import { diamondCorners } from "../core/geometry";
import { headOf } from "../core/rotation";
import { bendOf, curveControl, leanOf, routePath } from "../core/route";
import { themeColor, type Theme } from "../core/theme";
import type { DoodleElement, LineElement, Point, StrokeStyle } from "../core/types";

/** One path of a sketch, either filled or stroked. The screen and every export draw these. */
export type SketchPath =
  | { kind: "fill"; d: string; color: string; opacity?: number }
  | { kind: "stroke"; d: string; color: string; width: number; dash: number[] };

/** Thickness of the fill's pencil lines. Fixed, so thick outlines don't change it. */
const FILL_WEIGHT = 3;

/** The turned-up corner of a note, as a fraction of its shorter side. */
const NOTE_FOLD = 0.16;
const NOTE_SHADE = 0.14;

const generator = rough.generator();

/** Built around (0, 0), so moving an element can't change how its sketch looks. */
export function sketch(element: DoodleElement, theme: Theme): SketchPath[] {
  const { width, height, strokeWidth, strokeStyle } = element;
  const color = themeColor(element.strokeColor, theme);
  const dash = dashPattern(strokeStyle, strokeWidth);
  const options: Options = {
    seed: element.seed,
    stroke: color,
    strokeWidth,
    fill: element.fillColor === null ? undefined : themeColor(element.fillColor, theme),
    fillStyle: element.fillStyle === "solid" ? "solid" : "hachure",
    hachureGap: FILL_GAP,
    fillWeight: FILL_WEIGHT,
    // A second wobbly line would fill in the gaps.
    disableMultiStroke: strokeStyle !== "solid",
  };

  switch (element.type) {
    case "rectangle":
      return toPaths(generator.rectangle(0, 0, width, height, options), dash);
    case "ellipse":
      return toPaths(generator.ellipse(width / 2, height / 2, width, height, options), dash);
    case "diamond": {
      const corners = diamondCorners(element).map(({ x, y }): [number, number] => [x, y]);
      return toPaths(generator.polygon(corners, options), dash);
    }
    case "line":
    case "arrow": {
      // Keep the sketchy strokes attached to the exact endpoints.
      const lineOptions: Options = { ...options, fill: undefined, preserveVertices: true };
      const line = drawLine(element, lineOptions);
      if (element.type === "line") return toPaths(line, dash);
      const head = headOf(element).map(({ x, y }): [number, number] => [x, y]);
      const headOptions = { ...lineOptions, disableMultiStroke: false };
      return [
        ...toPaths(line, dash),
        ...toPaths(generator.linearPath(head, headOptions), []),
      ];
    }
    case "note":
      return noteSheet(element, theme);
    case "pen":
      return [{ kind: "fill", d: penOutline(element.points, strokeWidth), color }];
    case "text":
    case "image":
      return [];
  }
}

function drawLine(element: LineElement, options: Options): Drawable {
  const [start, end] = element.points;
  if (element.route === "curved") {
    const control = curveControl(start, end, bendOf(element), leanOf(element));
    const way = `M${start.x} ${start.y} Q${control.x} ${control.y} ${end.x} ${end.y}`;
    return generator.path(way, options);
  }
  if (element.route === "elbow") {
    return generator.linearPath(
      routePath(element).map(({ x, y }): [number, number] => [x, y]),
      options,
    );
  }
  return generator.line(start.x, start.y, end.x, end.y, options);
}

/** A flat sheet of paper with a soft shadow and one corner turned up. */
function noteSheet(
  { width, height, fillColor }: DoodleElement,
  theme: Theme,
): SketchPath[] {
  const fold = Math.min(width, height) * NOTE_FOLD;
  const sheet = `L${width} 0L${width} ${height - fold}L${width - fold} ${height}L0 ${height}Z`;
  const corner = `M${width} ${height - fold}L${width - fold} ${height - fold}L${width - fold} ${height}Z`;
  const shadow = `M3 4L${width + 3} 4L${width + 3} ${height - fold + 4}L${width - fold + 3} ${height + 4}L3 ${height + 4}Z`;
  return [
    { kind: "fill", d: shadow, color: "#000000", opacity: NOTE_SHADE },
    { kind: "fill", d: `M0 0${sheet}`, color: themeColor(fillColor ?? NOTE_COLOR, theme) },
    { kind: "fill", d: corner, color: "#000000", opacity: NOTE_SHADE },
  ];
}

/** Lengths of the strokes and gaps. Round ends add the stroke's width to each stroke. */
function dashPattern(style: StrokeStyle, strokeWidth: number): number[] {
  if (style === "dashed") return [strokeWidth * 3 + 4, strokeWidth * 2.5 + 4];
  return style === "dotted" ? [0.01, strokeWidth * 2 + 3] : [];
}

function toPaths(drawable: Drawable, dash: number[]): SketchPath[] {
  return generator.toPaths(drawable).map(({ d, stroke, strokeWidth, fill }, index): SketchPath => {
    if (fill && fill !== "none") return { kind: "fill", d, color: fill };
    // The pencil lines of a fill are strokes too, but never dashed.
    const isOutline = drawable.sets[index]?.type === "path";
    return { kind: "stroke", d, color: stroke, width: strokeWidth, dash: isOutline ? dash : [] };
  });
}

function penOutline(points: readonly Point[], strokeWidth: number): string {
  const hasPressure = points.some((point) => point.pressure !== undefined);
  const outline = getStroke(
    points.map(({ x, y, pressure = 0.5 }) => [x, y, pressure]),
    { size: strokeWidth * PEN_WIDTH_SCALE, simulatePressure: !hasPressure, last: true },
  );
  return smoothClosedPath(outline);
}

/** Curves through the midpoints of the outline, which hides its corners. */
function smoothClosedPath(outline: number[][]): string {
  const parts = outline.map(([x = 0, y = 0], index) => {
    const [nextX = 0, nextY = 0] = outline[(index + 1) % outline.length] ?? [];
    const midX = (x + nextX) / 2;
    const midY = (y + nextY) / 2;
    return index === 0 ? `M${midX} ${midY}` : `Q${x} ${y} ${midX} ${midY}`;
  });
  return `${parts.join("")}Z`;
}
