import type { ReactNode } from "react";
import { useBoardStore } from "../store/store";
import { tools } from "../tools";
import type { ToolId } from "../tools/types";
import { ADD_IMAGE_SHORTCUT, chooseImage } from "./addImages";
import { IconButton } from "./IconButton";

const icons: Record<ToolId, ReactNode> = {
  select: <path d="M6.2 4.3 18.6 11.2l-5.5 1.5-2.6 5.3z" />,
  rectangle: <path d="M4.5 6.5 19.8 6l-.4 12.2-15.2-.5z" />,
  ellipse: <path d="M12.3 5.2c5 .1 8.2 3 8 7-.2 3.9-3.7 6.7-8.4 6.6-4.8-.1-8.3-3-8.1-7C4 8 7.4 5.1 12.3 5.2z" />,
  diamond: <path d="M12.2 4.3 20 12.1l-7.9 7.7L4 11.9z" />,
  line: <path d="M4.5 18.5C9 14.8 14.5 9.8 19.5 5.5" />,
  arrow: <path d="M4.5 18.5C9 14.8 14 10.2 19.2 5.8M12.2 5.7l7-.1-.5 7.2" />,
  pen: <path d="M3.5 15.5c2.5-7 6-10 7.5-8.5 2 2-4.5 9-2.3 10.5 2.3 1.5 5-6.5 7.3-5.5 1.8.8-.8 4.5 1 5.3 1 .4 2.3-.5 3.5-1.8" />,
  text: <path d="M5 8V5.5l14-.3V8M12 5.5v13.2M9 18.7l6-.2" />,
  note: <path d="M4.4 4.6 19.6 4.4l.1 9.9-5.5 5.4-9.7-.1zM14.2 19.5l.1-5.3 5.3.1" />,
  laser: <path d="M4.2 19.8 13 11M15.6 8.5l.1-.1M16 3.8v2M20.3 8h-2M19.2 4.8l-1.4 1.4M12.3 4.9l1.2 1.3M19 11.7l-1.3-1.2" />,
  eraser: <path d="M8.2 18.6 4 14.3 13.6 4.8l6.2 6.1-7.9 7.8zM9 9.5l6.1 6M11.9 18.7l7.6-.1" />,
};

export function Toolbar() {
  const toolId = useBoardStore((state) => state.toolId);
  const setTool = useBoardStore((state) => state.setTool);

  return (
    <div className="toolbar" role="toolbar" aria-label="Drawing tools">
      {tools.map(({ id, label, shortcut }) => (
        <IconButton
          key={id}
          label={label}
          shortcut={shortcut}
          pressed={id === toolId}
          onClick={() => setTool(id)}
        >
          {icons[id]}
        </IconButton>
      ))}
      <IconButton label="Add picture" shortcut={ADD_IMAGE_SHORTCUT} onClick={chooseImage}>
        <path d="M4.3 5.2 19.7 5l.1 13.8-15.6.2zM4.5 16l4.6-4.8 4 4.1 2.4-2.2 4 3.7" />
        <circle cx="15.3" cy="8.9" r="1.3" />
      </IconButton>
    </div>
  );
}
