import { useEffect, useRef, useState } from "react";
import { withLabels } from "../core/attachments";
import { MAX_FILE_SIZE, parseImportedBoard, serializeBoard } from "../core/serialize";
import { BACKDROPS } from "../core/backdrop";
import { THEME_CHOICES } from "../core/theme";
import { copyPicture } from "../render/copyPicture";
import { exportPng } from "../render/exportPng";
import { exportSvg } from "../render/exportSvg";
import { getPictureData } from "../render/pictures";
import type { DoodleElement } from "../core/types";
import { useBoardStore } from "../store/store";
import { adoptPictures } from "./addImages";
import { BoardsDialog } from "./BoardsDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { HelpDialog } from "./HelpDialog";
import { IconButton } from "./IconButton";
import { MenuRow, MenuSection } from "./MenuRow";
import { EXPORT_SHORTCUT, FIND_SHORTCUT, HELP_SHORTCUT, IMPORT_SHORTCUT } from "./menuShortcuts";
import { saveFile } from "./saveFile";
import { showWholeBoard } from "./showWholeBoard";
import { isShortcutBlocked } from "./useShortcuts";

const FILE_NAME = "noodle-doodle";
const COPIED_NOTICE = "Picture copied. Paste it wherever you like.";
const COPIED_TIME = 3000;

export function BoardMenu() {
  const isEmpty = useBoardStore((state) => state.elements.length === 0);
  const themeChoice = useBoardStore((state) => state.themeChoice);
  const setThemeChoice = useBoardStore((state) => state.setThemeChoice);
  const backdrop = useBoardStore((state) => state.backdrop);
  const setBackdrop = useBoardStore((state) => state.setBackdrop);
  const fingers = useBoardStore((state) => state.fingers);
  const setFingers = useBoardStore((state) => state.setFingers);
  const setFinding = useBoardStore((state) => state.setFinding);
  const [isOpen, setIsOpen] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isBoardsOpen, setIsBoardsOpen] = useState(false);
  // Kept while the menu is closed, so it reopens the way it was left.
  const [openSections, setOpenSections] = useState({
    picture: false,
    theme: false,
    backdrop: false,
  });
  const toggleSection = (name: keyof typeof openSections) =>
    setOpenSections({ ...openSections, [name]: !openSections[name] });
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isShortcutBlocked(event)) return;
      const key = event.key.toUpperCase();
      const hasModifier = event.ctrlKey || event.metaKey;
      const action =
        key === "?" && !hasModifier
          ? () => setIsHelpOpen(true)
          : key === "O" && hasModifier && !event.shiftKey
            ? () => fileInputRef.current?.click()
            : key === "S" && hasModifier && !event.shiftKey
              ? () => {
                  if (useBoardStore.getState().elements.length > 0) void exportFile();
                }
              : null;
      if (!action) return;
      // Even when there is nothing to do, so the browser never offers to save the page.
      event.preventDefault();
      if (event.repeat) return;
      setIsOpen(false);
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
          <MenuRow
            label="Boards…"
            value={boardName}
            icon={<path d="M8 4.2 20 4v11.8l-3.6.2M4 8.1l12.2-.1.2 12-12.3-.1z" />}
            onClick={choose(() => setIsBoardsOpen(true))}
          />
          <MenuRow
            label="Find text"
            shortcut={FIND_SHORTCUT}
            icon={
              <>
                <circle cx="10.6" cy="10.5" r="6" />
                <path d="m15.1 15 4.9 4.9" />
              </>
            }
            onClick={choose(() => setFinding(true))}
          />
          <div className="compact-only">
            <MenuRow
              label="Show everything"
              disabled={isEmpty}
              icon={<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15M9 9.5l6-.2v5.2l-6 .2z" />}
              onClick={choose(showWholeBoard)}
            />
          </div>
          {fingers !== null && (
            <label>
              <input
                type="checkbox"
                checked={fingers === "draw"}
                onChange={(event) => setFingers(event.target.checked ? "draw" : "move")}
              />
              Draw with a finger
            </label>
          )}
          <hr />
          <MenuRow
            label="Import board file…"
            shortcut={IMPORT_SHORTCUT}
            icon={<path d="M12 15.5 12.1 4M7.6 8.3 12.1 4l4.4 4.5M4.2 14.5 4 20l16-.2-.2-5.3" />}
            onClick={() => {
              setIsOpen(false);
              fileInputRef.current?.click();
            }}
          />
          <MenuRow
            label="Export board file"
            shortcut={EXPORT_SHORTCUT}
            disabled={isEmpty}
            icon={<path d="M12 4l.1 11.5M7.6 11.2l4.5 4.3 4.4-4.5M4.2 14.5 4 20l16-.2-.2-5.3" />}
            onClick={choose(() => void exportFile())}
          />
          <MenuSection
            label="Save a picture"
            isOpen={openSections.picture}
            onToggle={() => toggleSection("picture")}
            icon={
              <>
                <path d="M4 5.2 20 5l.1 14L4 19.1zM4.2 16l4.6-4.4 3.6 3.5 2.9-2.5 4.6 4" />
                <circle cx="15.6" cy="8.9" r="1.3" />
              </>
            }
          >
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
            <button
              type="button"
              className="text-button"
              disabled={isEmpty}
              onClick={choose(() => void copyChosen(options))}
            >
              Copy picture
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
          </MenuSection>
          <hr />
          <MenuSection
            label="Theme"
            value={THEME_CHOICES.find(({ value }) => value === themeChoice)?.label}
            isOpen={openSections.theme}
            onToggle={() => toggleSection("theme")}
            icon={
              <>
                <circle cx="12" cy="12" r="7.8" />
                <path d="M12 4.3v15.4M12 8.2l6.2-.1M12 12.1l7.7-.1M12 16l6.3-.1" />
              </>
            }
          >
            <div className="theme-choices">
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
          </MenuSection>
          <MenuSection
            label="Background"
            value={BACKDROPS.find(({ value }) => value === backdrop)?.label}
            isOpen={openSections.backdrop}
            onToggle={() => toggleSection("backdrop")}
            icon={<path d="M4.2 4.4 19.8 4.2l.1 15.5-15.7.1zM9.4 4.4l.1 15.3M14.6 4.3v15.4M4.3 9.5l15.5-.1M4.2 14.6h15.6" />}
          >
            <div className="theme-choices">
              {BACKDROPS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className="style-option"
                  aria-pressed={value === backdrop}
                  onClick={() => setBackdrop(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </MenuSection>
          <MenuRow
            label="Keyboard shortcuts"
            shortcut={HELP_SHORTCUT}
            icon={
              <path d="M3 6.7 21 6.5l.1 11L3 17.6zM7 10.2h.1M10.4 10.2h.1M13.8 10.1h.1M17.2 10.1h.1M8 14l8.2-.1" />
            }
            onClick={choose(() => setIsHelpOpen(true))}
          />
          <hr />
          <MenuRow
            label="Clear board…"
            danger
            disabled={isEmpty}
            icon={<path d="M4.5 7.2 19.5 7M9 7V4.3h6V7M6.5 7.2 7.3 20h9.4l.9-13M10.3 11v5.3M13.8 11v5.3" />}
            onClick={choose(() => setIsConfirming(true))}
          />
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
  const { setNotice } = useBoardStore.getState();
  const chosen = chooseElements(onlySelected);
  const save = format === "png" ? exportPng : exportSvg;
  const picture = await save(chosen, { transparent }).catch(() => null);
  if (picture) await saveFile(picture, `${FILE_NAME}.${format}`);
  else setNotice("The picture couldn't be made. The board may be too large for this browser.");
}

function chooseElements(onlySelected: boolean): readonly DoodleElement[] {
  const { elements, selectedIds } = useBoardStore.getState();
  const ids = withLabels(elements, selectedIds);
  return onlySelected ? elements.filter(({ id }) => ids.has(id)) : elements;
}

/** Puts a picture on the clipboard, ready to paste into another app. */
export async function copyChosen({ transparent, onlySelected }: PictureOptions): Promise<void> {
  const isCopied = await copyPicture(chooseElements(onlySelected), { transparent });
  const { setNotice } = useBoardStore.getState();
  if (!isCopied) {
    setNotice("The picture couldn't be copied. Save it from the menu instead.");
    return;
  }
  setNotice(COPIED_NOTICE);
  // Good news doesn't need to be dismissed.
  setTimeout(() => {
    if (useBoardStore.getState().notice === COPIED_NOTICE) setNotice(null);
  }, COPIED_TIME);
}

async function exportFile(): Promise<void> {
  const { elements, setNotice } = useBoardStore.getState();
  const images = await getPictureData(elements);
  const text = serializeBoard(elements, images);
  const isIncomplete = elements.some(
    (element) => element.type === "image" && !images.has(element.imageId),
  );
  await saveFile(new Blob([text], { type: "application/json" }), `${FILE_NAME}.json`);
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
