import { arrowTool } from "./arrow";
import { ellipseTool } from "./ellipse";
import { lineTool } from "./line";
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
  lineTool,
  arrowTool,
  penTool,
  textTool,
];

export function getTool(id: ToolId): Tool {
  const tool = tools.find((candidate) => candidate.id === id);
  if (!tool) throw new Error(`Unknown tool: ${id}`);
  return tool;
}
