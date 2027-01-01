import { useEffect, useRef, useState } from "react";
import { withLabels } from "../core/attachments";
import { MAX_FILE_SIZE, parseImportedBoard, serializeBoard } from "../core/serialize";
import { THEME_CHOICES } from "../core/theme";
import { exportPng } from "../render/exportPng";
import { exportSvg } from "../render/exportSvg";
import { getPictureData } from "../render/pictures";
import { useBoardStore } from "../store/store";
import { adoptPictures } from "./addImages";
import { BoardsDialog } from "./BoardsDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { HelpDialog } from "./HelpDialog";
import { IconButton } from "./IconButton";
import { showWholeBoard } from "./showWholeBoard";

const FILE_NAME = "noodle-doodle";

export function BoardMenu() {
  const isEmpty = useBoardStore((state) => state.elements.length === 0);
  const themeChoice = useBoardStore((state) => state.themeChoice);
  const setThemeChoice = useBoardStore((state) => state.setThemeChoice);
  const [isOpen, setIsOpen] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isBoardsOpen, setIsBoardsOpen] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const [onlySelected, setOnlySelected] = useState(false);
  const hasSelection = useBoardStore((state) => state.selectedIds.size > 0);
  const boardName = useBoardStore(
    (state) => state.boards.find(({ id }) => id === state.boardId)?.name,
  );
  const options = { transparent, onlySelected: onlySelected && hasSelection };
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
            onClick={choose(() => setIsBoardsOpen(true))}
          >
            Boards…
            <span className="current-board">{boardName}</span>
          </button>
          <hr />
          <button
            type="button"
            className="text-button"
            disabled={isEmpty}
            onClick={choose(() => void savePicture("png", options))}
          >
            Save picture (PNG)
          </button>
          <button
            type="button"
            className="text-button"
            disabled={isEmpty}
            onClick={choose(() => void savePicture("svg", options))}
          >
            Save sharp picture (SVG)
          </button>
          <label>
            <input
              type="checkbox"
              checked={transparent}
              onChange={(event) => setTransparent(event.target.checked)}
            />
            Transparent background
          </label>
          <label data-disabled={!hasSelection}>
            <input
              type="checkbox"
              disabled={!hasSelection}
              checked={onlySelected && hasSelection}
              onChange={(event) => setOnlySelected(event.target.checked)}
            />
            Only what’s selected
          </label>
          <hr />
          <button
            type="button"
            className="text-button"
            disabled={isEmpty}
            onClick={choose(() => void exportFile())}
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

      {isBoardsOpen && <BoardsDialog onClose={() => setIsBoardsOpen(false)} />}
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

type PictureOptions = { transparent: boolean; onlySelected: boolean };

async function savePicture(
  format: "png" | "svg",
  { transparent, onlySelected }: PictureOptions,
): Promise<void> {
  const { elements, selectedIds, setNotice } = useBoardStore.getState();
  const ids = withLabels(elements, selectedIds);
  const chosen = onlySelected ? elements.filter(({ id }) => ids.has(id)) : elements;
  const save = format === "png" ? exportPng : exportSvg;
  const picture = await save(chosen, { transparent }).catch(() => null);
  if (picture) download(picture, `${FILE_NAME}.${format}`);
  else setNotice("The picture couldn't be made. The board may be too large for this browser.");
}

async function exportFile(): Promise<void> {
  const { elements, setNotice } = useBoardStore.getState();
  const images = await getPictureData(elements);
  const text = serializeBoard(elements, images);
  download(new Blob([text], { type: "application/json" }), `${FILE_NAME}.json`);

  const isIncomplete = elements.some(
    (element) => element.type === "image" && !images.has(element.imageId),
  );
  if (isIncomplete) setNotice("Some pictures couldn't be found, so they aren't in the file.");
  else if (text.length > MAX_FILE_SIZE) {
    setNotice("This file is too large to import again. Try splitting the board in two.");
  }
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

  const { boardId } = useBoardStore.getState();
  let adopted;
  try {
    adopted = await adoptPictures(board.elements, board.images);
  } catch {
    setNotice(
      `“${file.name}” wasn't imported because one of its pictures is damaged. ` +
        "Your board hasn't changed.",
    );
    return;
  }
  const { commitElements, select, ...state } = useBoardStore.getState();
  // Another board may have been opened in the meantime.
  if (state.boardId !== boardId) return;
  setNotice(
    adopted.isSaved ? null : "The pictures can't be saved in this browser. Keep the file.",
  );
  select([]);
  commitElements(adopted.elements);
  showWholeBoard();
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
