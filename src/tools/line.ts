import { createLine } from "../core/elements";
import { constrainTo45Degrees } from "../core/geometry";
import { createDragShapeTool } from "./dragShape";

export const lineTool = createDragShapeTool({
  id: "line",
  label: "Line",
  shortcut: "L",
  constrain: constrainTo45Degrees,
  create: (identity, start, end) => createLine("line", identity, start, end),
});
