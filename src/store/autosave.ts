import { INITIAL_CAMERA, MAX_ZOOM, MIN_ZOOM } from "../core/camera";
import { createId } from "../core/elements";
import { EMPTY_HISTORY } from "../core/history";
import { parseBoard, parseCamera, serializeBoard } from "../core/serialize";
import type { Camera, DoodleElement } from "../core/types";
import { finishTyping } from "./finishTyping";
import { deleteUnusedImages } from "./imageStore";
import { useBoardStore, type BoardInfo } from "./store";

const PREFIX = "noodle-doodle:";
const BOARD_KEY = `${PREFIX}board`;
const CAMERA_KEY = `${PREFIX}camera`;
/** The names of the boards, in order. */
const LIST_KEY = `${PREFIX}boards`;
const CURRENT_KEY = `${PREFIX}current-board`;
/** Where a board goes if it can't be read, so that autosave doesn't overwrite it. */
const UNREADABLE_KEY = `${PREFIX}unreadable-board`;
const SAVE_DELAY = 400;
const MAX_NAME_LENGTH = 60;
/** Unused pictures are kept this long, since undo in another tab could bring them back. */
const IMAGE_GRACE_PERIOD = 2 * 24 * 60 * 60 * 1000;

/** The first board, which is stored where the only board used to be. */
const FIRST_ID = "first";
const FIRST_NAME = "My board";

const boardKey = (id: string) => (id === FIRST_ID ? BOARD_KEY : `${BOARD_KEY}:${id}`);
const cameraKey = (id: string) => (id === FIRST_ID ? CAMERA_KEY : `${CAMERA_KEY}:${id}`);

/** What is in storage, to write only what changed. */
let saved: { elements: readonly DoodleElement[]; camera: Camera } = useBoardStore.getState();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Brings back the board from the last visit. Call before the first render. */
export function loadSavedBoard(): void {
  useBoardStore.setState({ boards: [{ id: FIRST_ID, name: FIRST_NAME }], boardId: FIRST_ID });
  try {
    const boards = readBoardList();
    // Each tab remembers its own board. New tabs start with the one opened last.
    const wanted = sessionStorage.getItem(CURRENT_KEY) ?? localStorage.getItem(CURRENT_KEY);
    const boardId = (boards.find(({ id }) => id === wanted) ?? boards[0] ?? { id: FIRST_ID }).id;
    useBoardStore.setState({ boards, boardId });
    sessionStorage.setItem(CURRENT_KEY, boardId);
    const camera = readCamera(boardId);
    if (camera) useBoardStore.setState({ camera });

    const text = localStorage.getItem(boardKey(boardId));
    if (text === null) return;
    const board = parseBoard(text);
    if (board.ok) {
      useBoardStore.setState({ elements: board.elements });
      return;
    }
    localStorage.setItem(UNREADABLE_KEY, text);
    useBoardStore.setState({
      notice:
        "Your saved board couldn't be read, so this is a new one. " +
        "The old data is still stored in this browser.",
    });
  } catch {
    // Storage is blocked. The first save will fail too, and show the warning.
  }
}

/** Saves shortly after each change, and right away when the page is closing. */
export function startAutosave(): void {
  saved = useBoardStore.getState();

  useBoardStore.subscribe((state, previous) => {
    if (state.elements === previous.elements && state.camera === previous.camera) return;
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY);
  });

  window.addEventListener("pagehide", () => {
    // Finishes any text that is still being typed.
    finishTyping();
    save();
  });
  // Phones may close a hidden page without any further warning.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") save();
  });
  // Another tab added, renamed, or deleted a board.
  window.addEventListener("storage", ({ key }) => {
    if (key === LIST_KEY) refreshBoardList();
  });
  void cleanUpImages();
}

/** Returns whether everything is safely stored. */
function save(): boolean {
  clearTimeout(timer);
  timer = undefined;
  const { elements, camera, saveFailed, boardId } = useBoardStore.getState();
  try {
    // Writes only what changed here, so an idle tab never overwrites a busy one.
    if (elements !== saved.elements) {
      localStorage.setItem(boardKey(boardId), serializeBoard(elements));
      saved = { ...saved, elements };
    }
    if (camera !== saved.camera) {
      localStorage.setItem(cameraKey(boardId), JSON.stringify(camera));
      saved = { ...saved, camera };
    }
    if (saveFailed) useBoardStore.setState({ saveFailed: false });
    return true;
  } catch {
    if (!saveFailed) useBoardStore.setState({ saveFailed: true });
    return false;
  }
}

// Several boards

/** Saves the open board and switches to another one. Returns whether that worked. */
export function openBoard(id: string): boolean {
  const { boardId, setNotice } = useBoardStore.getState();
  if (id === boardId) return true;
  if (!save()) {
    setNotice("This board isn't saved yet, so it has to stay open.");
    return false;
  }
  try {
    const text = localStorage.getItem(boardKey(id));
    const board = text === null ? { ok: true as const, elements: [] } : parseBoard(text);
    if (!board.ok) {
      setNotice(`That board couldn't be opened because ${board.error}.`);
      return false;
    }
    show(id, board.elements, readCamera(id) ?? INITIAL_CAMERA);
    return true;
  } catch {
    setNotice("That board couldn't be opened.");
    return false;
  }
}

/** Makes an empty board and opens it. */
export function createBoard(): void {
  const { setNotice } = useBoardStore.getState();
  const id = createId();
  try {
    const boards = readBoardList();
    const names = new Set(boards.map(({ name }) => name));
    let number = boards.length + 1;
    while (names.has(`Board ${number}`)) number++;
    localStorage.setItem(boardKey(id), serializeBoard([]));
    writeBoardList([...boards, { id, name: `Board ${number}` }]);
  } catch {
    setNotice("There's no room for another board in this browser.");
    return;
  }
  openBoard(id);
}

export function renameBoard(id: string, name: string): void {
  const nextName = name.trim().slice(0, MAX_NAME_LENGTH);
  if (nextName === "") return;
  try {
    writeBoardList(
      readBoardList().map((board) => (board.id === id ? { ...board, name: nextName } : board)),
    );
  } catch {
    useBoardStore.getState().setNotice("The new name couldn't be saved.");
  }
}

/** Deletes a board for good. The last one can't be deleted, only cleared. */
export function deleteBoard(id: string): void {
  try {
    const others = readBoardList().filter((board) => board.id !== id);
    const [next] = others;
    if (!next) return;
    if (id === useBoardStore.getState().boardId && !openBoard(next.id)) return;
    localStorage.removeItem(boardKey(id));
    localStorage.removeItem(cameraKey(id));
    writeBoardList(others);
  } catch {
    useBoardStore.getState().setNotice("The board couldn't be deleted.");
  }
}

function show(boardId: string, elements: readonly DoodleElement[], camera: Camera): void {
  saved = { elements, camera };
  useBoardStore.setState({
    boardId,
    elements,
    camera,
    history: EMPTY_HISTORY,
    lastMerge: null,
    draft: null,
    preview: null,
    marquee: null,
    editingText: null,
    selectedIds: new Set(),
  });
  try {
    sessionStorage.setItem(CURRENT_KEY, boardId);
    localStorage.setItem(CURRENT_KEY, boardId);
  } catch {
    // The next visit starts with another board.
  }
}

/** Also finds boards that are missing from the list, so that none can get lost. */
function readBoardList(): BoardInfo[] {
  const boards: BoardInfo[] = [];
  const add = (id: unknown, name: unknown) => {
    if (typeof id !== "string" || id === "" || boards.some((board) => board.id === id)) return;
    const isNamed = typeof name === "string" && name.trim() !== "";
    boards.push({ id, name: isNamed ? name.slice(0, MAX_NAME_LENGTH) : "Untitled board" });
  };
  const listed = parseList(localStorage.getItem(LIST_KEY));
  for (const { id, name } of listed) add(id, name);
  if (listed.length === 0 || localStorage.getItem(BOARD_KEY) !== null) add(FIRST_ID, FIRST_NAME);
  for (const key of storedKeys()) {
    if (key.startsWith(`${BOARD_KEY}:`)) add(key.slice(BOARD_KEY.length + 1), undefined);
  }
  return boards;
}

function parseList(text: string | null): { id?: unknown; name?: unknown }[] {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list)
      ? list.filter((item) => typeof item === "object" && item !== null)
      : [];
  } catch {
    return [];
  }
}

function writeBoardList(boards: readonly BoardInfo[]): void {
  localStorage.setItem(LIST_KEY, JSON.stringify(boards));
  useBoardStore.setState({ boards });
}

export function refreshBoardList(): void {
  try {
    useBoardStore.setState({ boards: readBoardList() });
  } catch {
    // Keeps the list it has.
  }
}

function readCamera(id: string): Camera | null {
  return parseCamera(localStorage.getItem(cameraKey(id)) ?? "", MIN_ZOOM, MAX_ZOOM);
}

function storedKeys(): string[] {
  return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index) ?? "");
}

/** Deletes pictures that no board uses anymore, including boards that can't be read. */
async function cleanUpImages(): Promise<void> {
  const isUsed = (id: string) =>
    JSON.stringify(useBoardStore.getState().elements).includes(id) ||
    storedKeys().some(
      (key) => key.startsWith(PREFIX) && (localStorage.getItem(key) ?? "").includes(id),
    );
  await deleteUnusedImages(isUsed, Date.now() - IMAGE_GRACE_PERIOD).catch(() => {
    // Only wastes some space. Next time may work.
  });
}
