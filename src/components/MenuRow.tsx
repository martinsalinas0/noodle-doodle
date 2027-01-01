import { useId, type ReactNode } from "react";

type MenuRowProps = {
  label: string;
  /** SVG shapes on a 24 by 24 grid. */
  icon: ReactNode;
  /** Shown at the end of the row, such as "?" or "Ctrl/Cmd+O". */
  shortcut?: string;
  /** Shown at the end of the row, such as the name of the open board. */
  value?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
};

export function MenuRow({ label, icon, shortcut, value, danger, disabled, onClick }: MenuRowProps) {
  return (
    <button
      type="button"
      className={danger ? "text-button menu-row danger" : "text-button menu-row"}
      disabled={disabled}
      aria-description={shortcut && `Shortcut: ${shortcut}`}
      onClick={onClick}
    >
      <MenuIcon>{icon}</MenuIcon>
      {label}
      {value && <span className="menu-value">{value}</span>}
      {shortcut && (
        <kbd className="menu-value" aria-hidden="true">
          {shortcut}
        </kbd>
      )}
    </button>
  );
}

type MenuSectionProps = {
  label: string;
  icon: ReactNode;
  value?: string;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
};

/** A row that unfolds to show more choices below it. */
export function MenuSection({ label, icon, value, isOpen, onToggle, children }: MenuSectionProps) {
  const id = useId();
  return (
    <div>
      <button
        type="button"
        className="text-button menu-row"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={onToggle}
      >
        <MenuIcon>{icon}</MenuIcon>
        {label}
        {value && <span className="menu-value">{value}</span>}
        <svg className="menu-chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m9.2 6.3 5.9 5.8-6.1 5.7" />
        </svg>
      </button>
      {isOpen && (
        <div id={id} className="menu-section" role="group" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}

function MenuIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}
