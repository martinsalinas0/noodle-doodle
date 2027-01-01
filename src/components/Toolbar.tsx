import type { ReactNode } from "react";
import { useBoardStore } from "../store/store";
import { tools } from "../tools";
import type { ToolId } from "../tools/types";

const icons: Record<ToolId, ReactNode> = {
  rectangle: <path d="M4.5 6.5 19.8 6l-.4 12.2-15.2-.5z" />,
  ellipse: <path d="M12.3 5.2c5 .1 8.2 3 8 7-.2 3.9-3.7 6.7-8.4 6.6-4.8-.1-8.3-3-8.1-7C4 8 7.4 5.1 12.3 5.2z" />,
  line: <path d="M4.5 18.5C9 14.8 14.5 9.8 19.5 5.5" />,
  arrow: <path d="M4.5 18.5C9 14.8 14 10.2 19.2 5.8M12.2 5.7l7-.1-.5 7.2" />,
  pen: <path d="M3.5 15.5c2.5-7 6-10 7.5-8.5 2 2-4.5 9-2.3 10.5 2.3 1.5 5-6.5 7.3-5.5 1.8.8-.8 4.5 1 5.3 1 .4 2.3-.5 3.5-1.8" />,
};

export function Toolbar() {
  const toolId = useBoardStore((state) => state.toolId);
  const setTool = useBoardStore((state) => state.setTool);

  return (
    <div className="toolbar" role="toolbar" aria-label="Drawing tools">
      {tools.map(({ id, label, shortcut }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          aria-pressed={id === toolId}
          aria-keyshortcuts={shortcut}
          title={`${label} (${shortcut})`}
          onClick={(event) => {
            setTool(id);
            // After a pointer click, give up focus so that Space pans instead of
            // pressing this button again. Keyboard clicks have a detail of 0.
            if (event.detail > 0) event.currentTarget.blur();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {icons[id]}
          </svg>
        </button>
      ))}
    </div>
  );
}
