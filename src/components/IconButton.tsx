import type { ReactNode } from "react";

type IconButtonProps = {
  label: string;
  /** Shown in the tooltip, such as "R" or "Ctrl/Cmd+D". */
  shortcut?: string;
  /** Set only for buttons that stay on, such as the active tool. */
  pressed?: boolean;
  /** SVG shapes on a 24 by 24 grid. */
  children: ReactNode;
  onClick: () => void;
};

export function IconButton({ label, shortcut, pressed, children, onClick }: IconButtonProps) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      aria-pressed={pressed}
      title={shortcut ? `${label} (${shortcut})` : label}
      onClick={(event) => {
        onClick();
        // After a pointer click, give up focus so that Space pans instead of
        // pressing this button again. Keyboard clicks have a detail of 0.
        if (event.detail > 0) event.currentTarget.blur();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}
