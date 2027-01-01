type TooltipProps = { label: string; shortcut?: string };

/**
 * Shown by CSS while the button around it is hovered or has keyboard focus. Hidden from screen
 * readers, since the button itself carries the same information.
 */
export function Tooltip({ label, shortcut }: TooltipProps) {
  return (
    <span className="tooltip" aria-hidden="true">
      {label}
      {shortcut && <kbd>{shortcut}</kbd>}
    </span>
  );
}
