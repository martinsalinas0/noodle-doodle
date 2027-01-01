import type { StyleChoices } from "../core/elements";
import type { Rect } from "../core/geometry";
import type { FitText } from "../core/transform";
import type { DoodleElement, Point, TextElement, Vec } from "../core/types";

export type ToolId = "select" | "rectangle" | "ellipse" | "line" | "arrow" | "pen" | "text";

export type ToolEvent = {
  /** Pointer position in world coordinates. */
  world: Vec;
  /** Every position since the last event, including `world`. Browsers batch fast movement. */
  path: readonly Point[];
  shift: boolean;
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
  /** Shows an unfinished element on the board without saving it. */
  setDraft: (draft: DoodleElement | null) => void;
  /** Saves a finished element and clears the draft. */
  commit: (element: DoodleElement) => void;
  /** Shows an edited version of the whole board without saving it. */
  setPreview: (elements: readonly DoodleElement[] | null) => void;
  /** Saves an edited version of the whole board and clears the preview. */
  commitElements: (elements: readonly DoodleElement[]) => void;
  select: (ids: Iterable<string>) => void;
  setMarquee: (marquee: Rect | null) => void;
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
