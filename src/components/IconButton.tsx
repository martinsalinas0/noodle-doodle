import type { ReactNode } from "react";
import { Tooltip } from "./Tooltip";

type IconButtonProps = {
  label: string;
  /** Shown in the tooltip, such as "R" or "Ctrl/Cmd+D". */
  shortcut?: string;
  /** Set only for buttons that stay on, such as the active tool. */
  pressed?: boolean;
  disabled?: boolean;
  /** Set only for buttons that open something. */
  expanded?: boolean;
  /** SVG shapes on a 24 by 24 grid. */
  children: ReactNode;
  onClick: () => void;
};

export function IconButton({
  label,
  shortcut,
  pressed,
  disabled,
  expanded,
  children,
  onClick,
}: IconButtonProps) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      // Unlike the plain attribute, this lets keyboard users keep their place.
      aria-disabled={disabled}
      aria-description={shortcut && `Shortcut: ${shortcut}`}
      onClick={(event) => {
        if (!disabled) onClick();
        // After a pointer click, give up focus so that Space pans instead of
        // pressing this button again. Keyboard clicks have a detail of 0.
        if (event.detail > 0) event.currentTarget.blur();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {children}
      </svg>
      <Tooltip label={label} shortcut={shortcut} />
    </button>
  );
}
