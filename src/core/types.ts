/** `x` and `y` are the world point at the top-left of the canvas. */
export type Camera = { x: number; y: number; zoom: number };

export type Vec = { x: number; y: number };

export type Size = { width: number; height: number };

export type FillStyle = "sketchy" | "solid";

export type BaseElement = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: string;
  fillColor: string | null;
  /** Pencil lines or one flat color. */
  fillStyle: FillStyle;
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
  | (BaseElement & {
      type: "text";
      text: string;
      fontSize: number;
      /** Set once the box is resized sideways. Until then, it is as wide as the text. */
      wrapWidth?: number;
      /** Set once the box is resized up or down. It still grows to fit longer text. */
      minHeight?: number;
    });

export type TextElement = Extract<DoodleElement, { type: "text" }>;

export type DoodleFile = { version: 1; elements: DoodleElement[] };
