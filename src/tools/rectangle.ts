import { createBox } from "../core/elements";
import { constrainToSquare } from "../core/geometry";
import { createDragShapeTool } from "./dragShape";

export const rectangleTool = createDragShapeTool({
  id: "rectangle",
  label: "Rectangle",
  shortcut: "R",
  constrain: constrainToSquare,
  create: (identity, start, end) => createBox("rectangle", identity, start, end),
});
