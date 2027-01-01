/** `x` and `y` are the world point at the top-left of the canvas. */
export type Camera = { x: number; y: number; zoom: number };

export type Vec = { x: number; y: number };

export type Size = { width: number; height: number };

export type BaseElement = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: string;
  fillColor: string | null;
  strokeWidth: number;
  opacity: number;
  /** Must be nonzero: roughjs treats a seed of 0 as "random every time". */
  seed: number;
};

/** Relative to the element's x and y. */
export type Point = { x: number; y: number; pressure?: number };

/** For lines, arrows, and pen strokes, x/y/width/height are the bounding box of `points`. */
export type DoodleElement =
  | (BaseElement & { type: "rectangle" | "ellipse" })
  | (BaseElement & { type: "line" | "arrow"; points: [Point, Point] })
  | (BaseElement & { type: "pen"; points: Point[] })
  | (BaseElement & { type: "text"; text: string; fontSize: number });

export type TextElement = Extract<DoodleElement, { type: "text" }>;

export type DoodleFile = { version: 1; elements: DoodleElement[] };
