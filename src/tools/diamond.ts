import { createBox } from "../core/elements";
import { constrainToSquare } from "../core/geometry";
import { createDragShapeTool } from "./dragShape";

export const diamondTool = createDragShapeTool({
  id: "diamond",
  label: "Diamond",
  shortcut: "D",
  constrain: constrainToSquare,
  create: (identity, start, end) => createBox("diamond", identity, start, end),
});
