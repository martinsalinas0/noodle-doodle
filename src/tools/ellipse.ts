import { createBox } from "../core/elements";
import { constrainToSquare } from "../core/geometry";
import { createDragShapeTool } from "./dragShape";

export const ellipseTool = createDragShapeTool({
  id: "ellipse",
  label: "Ellipse",
  shortcut: "O",
  constrain: constrainToSquare,
  create: (identity, start, end) => createBox("ellipse", identity, start, end),
});
