import { arrowTool } from "./arrow";
import { diamondTool } from "./diamond";
import { ellipseTool } from "./ellipse";
import { eraserTool } from "./eraser";
import { laserTool } from "./laser";
import { lineTool } from "./line";
import { noteTool } from "./note";
import { penTool } from "./pen";
import { rectangleTool } from "./rectangle";
import { selectTool } from "./select";
import { textTool } from "./text";
import type { Tool, ToolId } from "./types";

/** In toolbar order. */
export const tools: readonly Tool[] = [
  selectTool,
  rectangleTool,
  ellipseTool,
  diamondTool,
  lineTool,
  arrowTool,
  penTool,
  textTool,
  noteTool,
  eraserTool,
  laserTool,
];

export function getTool(id: ToolId): Tool {
  const tool = tools.find((candidate) => candidate.id === id);
  if (!tool) throw new Error(`Unknown tool: ${id}`);
  return tool;
}
