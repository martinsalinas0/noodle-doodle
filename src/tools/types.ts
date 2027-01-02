import type { StyleChoices } from "../core/elements";
import type { EraserMode, EraserSize } from "../core/erase";
import type { Rect } from "../core/geometry";
import type { Guide } from "../core/snap";
import type { FitText } from "../core/transform";
import type { DoodleElement, Point, TextElement, Vec } from "../core/types";

export type ToolId =
  | "select"
  | "rectangle"
  | "ellipse"
  | "diamond"
  | "line"
  | "arrow"
  | "pen"
  | "text"
  | "note"
  | "eraser"
  | "laser";

/** What the canvas points out while something is being dragged. */
export type Hints = {
  /** Elements that an arrow would attach to. */
  targetIds: readonly string[];
  guides: readonly Guide[];
};

export type ToolEvent = {
  /** Pointer position in world coordinates. */
  world: Vec;
  /** Every position since the last event, including `world`. Browsers batch fast movement. */
  path: readonly Point[];
  shift: boolean;
  /** True while Ctrl or Cmd is held, which turns off snapping and attaching. */
  free: boolean;
  zoom: number;
  /** True for fingers, which need bigger targets than a mouse or stylus. */
  coarse: boolean;
  /** True for the second of two quick presses in the same place. */
  isDoubleClick: boolean;
};

export type ToolContext = {
  style: StyleChoices;
  /** The saved board. It stays the same for the whole gesture. */
  elements: readonly DoodleElement[];
  selectedIds: ReadonlySet<string>;
  eraserMode: EraserMode;
  eraserSize: EraserSize;
  /** Shows an unfinished element on the board without saving it. */
  setDraft: (draft: DoodleElement | null) => void;
  /** Saves a finished element and clears the draft. */
  commit: (element: DoodleElement) => void;
  /** Shows an edited version of the whole board without saving it. */
  setPreview: (elements: readonly DoodleElement[] | null) => void;
  /** Saves an edited version of the whole board and clears the preview. */
  commitElements: (elements: readonly DoodleElement[], mergeKey?: string) => void;
  select: (ids: Iterable<string>) => void;
  setMarquee: (marquee: Rect | null) => void;
  /** Stays until it is replaced, or the gesture is saved or canceled. */
  setHints: (hints: Hints) => void;
  /** The part of the board that is on screen. */
  getView: () => Rect;
  /** Adds to the line of the laser pointer, or starts a new one. */
  addLaser: (points: readonly Vec[], isStart: boolean) => void;
  /** Opens the text editor on new or existing text. */
  editText: (element: TextElement) => void;
  /** Measures text, which needs a browser, so tools can't do it themselves. */
  fitText: FitText;
};

export type Tool = {
  id: ToolId;
  label: string;
  /** Uppercase letter that switches to this tool. */
  shortcut: string;
  onPointerDown: (event: ToolEvent, context: ToolContext) => void;
  onPointerMove: (event: ToolEvent, context: ToolContext) => void;
  onPointerUp: (event: ToolEvent, context: ToolContext) => void;
  onCancel: (context: ToolContext) => void;
  /** CSS cursor while hovering. Defaults to a crosshair. */
  getCursor?: (event: ToolEvent, context: ToolContext) => string;
};
