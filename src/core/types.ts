/** `x` and `y` are the world point at the top-left of the canvas. */
export type Camera = { x: number; y: number; zoom: number };

export type Vec = { x: number; y: number };

/** Part of a laser pointer's line, which fades away by itself. */
export type LaserPoint = Vec & { time: number; isStart: boolean };

export type Size = { width: number; height: number };

export type FillStyle = "sketchy" | "solid";

export type StrokeStyle = "solid" | "dashed" | "dotted";

export type LineRoute = "straight" | "curved" | "elbow";

/** Handwriting, or the clean font of the device. */
export type TextFont = "hand" | "plain";

export type TextAlign = "left" | "center" | "right";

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
  strokeStyle: StrokeStyle;
  opacity: number;
  /** Must be nonzero: roughjs treats a seed of 0 as "random every time". */
  seed: number;
  /** Shared by elements that are selected and moved as one. */
  groupId?: string;
  /** In radians, clockwise around the middle of the box. Lines never have one. */
  angle?: number;
  /** Can't be selected with other things, changed, or erased until it is unlocked. */
  locked?: true;
};

/** Relative to the element's x and y. */
export type Point = { x: number; y: number; pressure?: number };

/**
 * Where an arrow's end is attached. `x` and `y` are a spot within the other element, from 0 to 1
 * across its width and height. The arrow points at that spot and stops at the outline.
 */
export type Binding = { id: string; x: number; y: number };

/** For lines, arrows, and pen strokes, x/y/width/height are the bounding box of `points`. */
export type DoodleElement =
  | (BaseElement & { type: "rectangle" | "ellipse" | "diamond" | "note" })
  | (BaseElement & {
      type: "line" | "arrow";
      points: [Point, Point];
      /** Straight if missing. */
      route?: LineRoute;
      /**
       * For curves, how far the middle is from a straight line, as a fraction of its length. For
       * elbows, how far along the turn is, from 0 to 1.
       */
      bend?: number;
      /**
       * For curves, how far the middle is moved along the line, as a fraction of its length. Only
       * pieces of an erased curve have one.
       */
      lean?: number;
      /** Which way an attached elbow leaves and arrives. Others go the longer way first. */
      axis?: "x" | "y";
      /** Only arrows attach to other elements. */
      startBinding?: Binding;
      endBinding?: Binding;
    })
  | (BaseElement & { type: "pen"; points: Point[] })
  | (BaseElement & {
      type: "text";
      text: string;
      fontSize: number;
      /** Handwriting if missing. */
      font?: TextFont;
      /** If missing, left, or centered inside a shape. */
      textAlign?: TextAlign;
      /** Set once the box is resized sideways. Until then, it is as wide as the text. */
      wrapWidth?: number;
      /** Set once the box is resized up or down. It still grows to fit longer text. */
      minHeight?: number;
      /** The shape this text sits in the middle of. It follows that shape everywhere. */
      containerId?: string;
    })
  /** The picture itself is stored apart from the board, which would grow huge otherwise. */
  | (BaseElement & { type: "image"; imageId: string });

export type TextElement = Extract<DoodleElement, { type: "text" }>;

export type LineElement = Extract<DoodleElement, { type: "line" | "arrow" }>;

export type DoodleFile = {
  version: 1;
  elements: DoodleElement[];
  /** Pictures as data URLs, by their imageId. Only in files that leave the browser. */
  images?: Record<string, string>;
};
