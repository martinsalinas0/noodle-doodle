import { createLine } from "../core/elements";
import { constrainTo45Degrees } from "../core/geometry";
import { createDragShapeTool } from "./dragShape";

export const arrowTool = createDragShapeTool({
  id: "arrow",
  label: "Arrow",
  shortcut: "A",
  constrain: constrainTo45Degrees,
  create: (identity, start, end) => createLine("arrow", identity, start, end),
});
