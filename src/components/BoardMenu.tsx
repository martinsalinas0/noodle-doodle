import { useEffect, useRef, useState } from "react";
import { fitCamera } from "../core/camera";
import { exportBounds } from "../core/export";
import { MAX_FILE_SIZE, parseImportedBoard, serializeBoard } from "../core/serialize";
import { THEME_CHOICES } from "../core/theme";
import { exportPng } from "../render/exportPng";
import { useBoardStore } from "../store/store";
import { ConfirmDialog } from "./ConfirmDialog";
import { HelpDialog } from "./HelpDialog";
import { IconButton } from "./IconButton";

const FILE_NAME = "noodle-doodle";

export function BoardMenu() {
  const isEmpty = useBoardStore((state) => state.elements.length === 0);
  const themeChoice = useBoardStore((state) => state.themeChoice);
  const setThemeChoice = useBoardStore((state) => state.setThemeChoice);
  const [isOpen, setIsOpen] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Used up here, so it doesn't also clear the selection.
      event.preventDefault();
      setIsOpen(false);
    };
    // Captures, to run before the canvas and the other shortcuts.
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [isOpen]);

  const choose = (action: () => void) => () => {
    setIsOpen(false);
    action();
  };

  return (
    <div className="board-menu" ref={menuRef}>
      <div className="menu-toggle">
        <IconButton label="Board menu" expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          <path d="M4.5 7.2 19.5 7M4.5 12.1l15-.2M4.5 16.9l15 .2" />
        </IconButton>
      </div>

      {isOpen && (
        <div className="menu-panel" role="group" aria-label="Board menu options">
          <button
            type="button"
            className="text-button"
            disabled={isEmpty}
            onClick={choose(() => void savePicture(transparent))}
          >
            Save picture (PNG)
          </button>
          <label>
            <input
              type="checkbox"
              checked={transparent}
              onChange={(event) => setTransparent(event.target.checked)}
            />
            Transparent background
          </label>
          <hr />
          <button
            type="button"
            className="text-button"
            disabled={isEmpty}
            onClick={choose(exportFile)}
          >
            Export board file
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setIsOpen(false);
              fileInputRef.current?.click();
            }}
          >
            Import board file…
          </button>
          <hr />
          <button
            type="button"
            className="text-button danger"
            disabled={isEmpty}
            onClick={choose(() => setIsConfirming(true))}
          >
            Clear board…
          </button>
          <hr />
          <div className="theme-choices" role="group" aria-label="Theme">
            {THEME_CHOICES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                className="style-option"
                aria-pressed={value === themeChoice}
                onClick={() => setThemeChoice(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="text-button"
            onClick={choose(() => setIsHelpOpen(true))}
          >
            Keyboard shortcuts
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="Board file to import"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Lets the same file be chosen again later.
          event.target.value = "";
          if (file) void importFile(file);
        }}
      />

      {isHelpOpen && <HelpDialog onClose={() => setIsHelpOpen(false)} />}
      {isConfirming && (
        <ConfirmDialog
          title="Clear the board?"
          message="This removes everything you've drawn. You can undo it until you close or refresh the page."
          confirmLabel="Clear board"
          onConfirm={() => useBoardStore.getState().commitElements([])}
          onClose={() => setIsConfirming(false)}
        />
      )}
    </div>
  );
}

async function savePicture(transparent: boolean): Promise<void> {
  const { elements, setNotice } = useBoardStore.getState();
  const picture = await exportPng(elements, { transparent });
  if (picture) download(picture, `${FILE_NAME}.png`);
  else setNotice("The picture couldn't be made. The board may be too large for this browser.");
}

function exportFile(): void {
  const { elements } = useBoardStore.getState();
  const file = new Blob([serializeBoard(elements)], { type: "application/json" });
  download(file, `${FILE_NAME}.json`);
}

async function importFile(file: File): Promise<void> {
  const { setNotice } = useBoardStore.getState();
  const refuse = (error: string) => ({ ok: false as const, error });
  const board =
    file.size > MAX_FILE_SIZE
      ? refuse("the file is too large")
      : await file.text().then(parseImportedBoard, () => refuse("it couldn't be opened"));
  if (!board.ok) {
    setNotice(`“${file.name}” wasn't imported because ${board.error}. Your board hasn't changed.`);
    return;
  }

  const { commitElements, select, updateCamera } = useBoardStore.getState();
  setNotice(null);
  select([]);
  commitElements(board.elements);
  if (board.elements.length > 0) {
    const size = { width: window.innerWidth, height: window.innerHeight };
    updateCamera(() => fitCamera(exportBounds(board.elements), size));
  }
}

function download(content: Blob, name: string): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers start reading the file only after the click has finished.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
