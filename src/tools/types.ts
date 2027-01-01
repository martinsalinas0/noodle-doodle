import type { ElementStyle } from "../core/elements";
import type { DoodleElement, Point, Vec } from "../core/types";

export type ToolId = "rectangle" | "ellipse" | "line" | "arrow" | "pen";

export type ToolEvent = {
  /** Pointer position in world coordinates. */
  world: Vec;
  /** Every position since the last event, including `world`. Browsers batch fast movement. */
  path: readonly Point[];
  shift: boolean;
  zoom: number;
};

export type ToolContext = {
  style: ElementStyle;
  /** Shows an unfinished element on the board without saving it. */
  setDraft: (draft: DoodleElement | null) => void;
  /** Saves a finished element and clears the draft. */
  commit: (element: DoodleElement) => void;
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
};
