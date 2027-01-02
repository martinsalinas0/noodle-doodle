import { create } from "zustand";
import { INITIAL_CAMERA } from "../core/camera";
import {
  expandSelection,
  findLabel,
  groupElements,
  growToFit,
  layoutLabel,
  setLocked,
  sharedGroup,
  syncElements,
  ungroupElements,
  withLabels,
} from "../core/attachments";
import { alignElements, spaceOut, type Alignment } from "../core/arrange";
import type { Backdrop } from "../core/backdrop";
import { createId, DEFAULT_STYLE, restyleElement, type StyleChoices } from "../core/elements";
import type { EraserMode, EraserSize } from "../core/erase";
import type { Rect } from "../core/geometry";
import {
  EMPTY_HISTORY,
  recordHistory,
  redoHistory,
  undoHistory,
  type History,
  type HistoryStep,
} from "../core/history";
import {
  boundsOfElements,
  copyElements,
  refitText,
  removeElements,
  reorderElements,
  replaceElement,
  restyleElements,
  translateElements,
} from "../core/transform";
import type { Theme, ThemeChoice } from "../core/theme";
import type { Camera, DoodleElement, LaserPoint, TextElement, Vec } from "../core/types";
import { LASER_TIME } from "../render/drawLaser";
import { fitText } from "../render/textLayout";
import type { Hints, ToolId } from "../tools/types";

/** How far a duplicate lands from its original, in screen pixels. */
const DUPLICATE_OFFSET = 16;
/** Arrow key presses closer together than this are undone together. */
const NUDGE_PAUSE = 1000;
const NO_HINTS: Hints = { targetIds: [], guides: [] };

type Elements = readonly DoodleElement[];

export type BoardInfo = { id: string; name: string };

/** What one finger does once a stylus has been used. Null before that, when it draws. */
export type Fingers = "draw" | "move" | null;

type BoardState = {
  /** Every board saved in this browser. */
  boards: readonly BoardInfo[];
  /** The one that is open. */
  boardId: string;
  camera: Camera;
  /** The board itself. Array order is z-order, with the last element on top. */
  elements: Elements;
  /** Earlier and undone versions of `elements`, one per completed action. */
  history: History<Elements>;
  /** The element being drawn right now. It joins `elements` only when finished. */
  draft: DoodleElement | null;
  /** Shown instead of `elements` while a move or resize is in progress. */
  preview: Elements | null;
  /** Always empty unless the select tool is active. */
  selectedIds: ReadonlySet<string>;
  /** The selection box being dragged out, in world coordinates. */
  marquee: Rect | null;
  /** What to point out while something is being dragged. */
  hints: Hints;
  /** The last change that later ones with the same key are merged into. */
  lastMerge: { key: string; elements: Elements } | null;
  /** The text open in the editor, which the canvas leaves out. New text isn't in `elements`. */
  editingText: TextElement | null;
  /** True while changes can't be saved in this browser. */
  saveFailed: boolean;
  /** A message that stays up until it is dismissed. */
  notice: string | null;
  themeChoice: ThemeChoice;
  /** The theme in use, after following the device if the choice is "auto". */
  theme: Theme;
  /** What the paper looks like. */
  backdrop: Backdrop;
  /** True while the style panel is tucked away. */
  isStyleFolded: boolean;
  eraserMode: EraserMode;
  eraserSize: EraserSize;
  fingers: Fingers;
  /** The fading line of the laser pointer. */
  laser: readonly LaserPoint[];
  isFinding: boolean;
  /** The text that was jumped to last, while searching. */
  foundId: string | null;
  toolId: ToolId;
  /** Applied to new elements. */
  style: StyleChoices;
  updateCamera: (update: (camera: Camera) => Camera) => void;
  setDraft: (draft: DoodleElement | null) => void;
  setPreview: (preview: Elements | null) => void;
  setMarquee: (marquee: Rect | null) => void;
  setHints: (hints: Hints) => void;
  /** Adds one finished element. */
  commitElement: (element: DoodleElement) => void;
  /**
   * Saves an edited version of the board as one undoable action. Every change goes through
   * here. Passing the current elements back only clears the draft and preview. Changes in a row
   * with the same `mergeKey` are undone together.
   */
  commitElements: (elements: Elements, mergeKey?: string) => void;
  undo: () => void;
  redo: () => void;
  setNotice: (notice: string | null) => void;
  setThemeChoice: (themeChoice: ThemeChoice) => void;
  setBackdrop: (backdrop: Backdrop) => void;
  setStyleFolded: (isStyleFolded: boolean) => void;
  setEraserMode: (eraserMode: EraserMode) => void;
  setEraserSize: (eraserSize: EraserSize) => void;
  setFingers: (fingers: Fingers) => void;
  addLaser: (points: readonly Vec[], isStart: boolean) => void;
  setFinding: (isFinding: boolean) => void;
  setFound: (foundId: string | null) => void;
  setTool: (toolId: ToolId) => void;
  select: (ids: Iterable<string>) => void;
  /** Restyles the selection or the text being edited, and sets the default for new elements. */
  applyStyle: (change: Partial<StyleChoices>, mergeKey?: string) => void;
  editText: (element: TextElement) => void;
  /** Closes the editor and saves the text. Empty text is removed. */
  finishTextEdit: (text: string) => void;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  reorderSelected: (to: "front" | "back") => void;
  selectAll: () => void;
  /** Moves the selection by a number of screen pixels. */
  nudgeSelected: (offset: Vec) => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  alignSelected: (alignment: Alignment) => void;
  spaceOutSelected: (axis: "x" | "y") => void;
  /** Locks the selection, or unlocks it if it is locked. */
  toggleLock: () => void;
  /** Adds copies of these elements with their middle at `center`, and selects them. */
  addCopies: (elements: Elements, center: Vec) => void;
};

const lastNudge = { at: 0, count: 0 };

export const useBoardStore = create<BoardState>()((set, get) => ({
  boards: [],
  boardId: "",
  camera: INITIAL_CAMERA,
  elements: [],
  history: EMPTY_HISTORY,
  draft: null,
  preview: null,
  selectedIds: new Set(),
  marquee: null,
  hints: NO_HINTS,
  lastMerge: null,
  editingText: null,
  saveFailed: false,
  notice: null,
  themeChoice: "auto",
  theme: "light",
  backdrop: "dots",
  isStyleFolded: false,
  eraserMode: "whole",
  eraserSize: 8,
  fingers: null,
  laser: [],
  isFinding: false,
  foundId: null,
  toolId: "pen",
  style: DEFAULT_STYLE,
  updateCamera: (update) => set((state) => ({ camera: update(state.camera) })),
  setDraft: (draft) => set(draft ? { draft } : { draft, hints: NO_HINTS }),
  setPreview: (preview) =>
    set((state) =>
      preview === null || preview === state.elements
        ? { preview, hints: preview === null ? NO_HINTS : state.hints }
        : { preview: syncElements(preview, fitText) },
    ),
  setMarquee: (marquee) => set({ marquee }),
  setHints: (hints) => set({ hints }),
  commitElement: (element) => get().commitElements([...get().elements, element]),
  commitElements: (changed, mergeKey) =>
    set((state) => {
      const settled = { draft: null, preview: null, hints: NO_HINTS };
      if (changed === state.elements) return settled;
      const elements = syncElements(changed, fitText);
      const { lastMerge } = state;
      const isMerged =
        mergeKey !== undefined &&
        lastMerge?.key === mergeKey &&
        lastMerge.elements === state.elements;
      return {
        ...settled,
        elements,
        history: isMerged ? state.history : recordHistory(state.history, state.elements),
        lastMerge: mergeKey === undefined ? null : { key: mergeKey, elements },
        selectedIds: expandSelection(elements, state.selectedIds),
      };
    }),
  undo: () => set((state) => stepThroughHistory(state, undoHistory)),
  redo: () => set((state) => stepThroughHistory(state, redoHistory)),
  setNotice: (notice) => set({ notice }),
  setThemeChoice: (themeChoice) => set({ themeChoice }),
  setBackdrop: (backdrop) => set({ backdrop }),
  setStyleFolded: (isStyleFolded) => set({ isStyleFolded }),
  setEraserMode: (eraserMode) => set({ eraserMode }),
  setEraserSize: (eraserSize) => set({ eraserSize }),
  setFingers: (fingers) => set({ fingers }),
  addLaser: (points, isStart) =>
    set(({ laser }) => {
      const time = performance.now();
      const added = points.map(({ x, y }, index) => ({
        x,
        y,
        time,
        isStart: isStart && index === 0,
      }));
      return { laser: [...laser.filter((point) => time - point.time < LASER_TIME), ...added] };
    }),
  setFinding: (isFinding) => set({ isFinding, foundId: null }),
  setFound: (foundId) => set({ foundId }),
  setTool: (toolId) =>
    set((state) => ({
      toolId,
      selectedIds: toolId === "select" ? state.selectedIds : new Set(),
    })),
  select: (ids) =>
    set((state) =>
      state.toolId === "select" ? { selectedIds: expandSelection(state.elements, ids) } : state,
    ),
  applyStyle: (change, mergeKey) => {
    const { elements, editingText, commitElements } = get();
    const selectedIds = editableIds(get());
    const changed = editingText ? [editingText] : elements.filter(({ id }) => selectedIds.has(id));
    const isFreeText = (element: DoodleElement) =>
      element.type === "text" && element.containerId === undefined;
    const { textAlign, ...others } = change;
    // Lining up the text in a shape says nothing about new text elsewhere.
    const forNew = textAlign && (changed.length === 0 || changed.some(isFreeText)) ? change : others;
    set((state) => ({ style: { ...state.style, ...forNew } }));
    if (editingText) set({ editingText: restyleElement(editingText, change) });
    else {
      // Text inside a shape keeps its own color, which can be changed while editing it.
      const { fontSize, font, opacity } = change;
      const labelChange = {
        ...(fontSize !== undefined && { fontSize }),
        ...(font !== undefined && { font }),
        ...(textAlign !== undefined && { textAlign }),
        ...(opacity !== undefined && { opacity }),
      };
      const labelIds = withLabels(elements, selectedIds);
      for (const id of selectedIds) labelIds.delete(id);
      const restyled = restyleElements(
        restyleElements(elements, selectedIds, change),
        labelIds,
        labelChange,
      );
      if (restyled === elements) return;
      // A new font size changes how much room the text needs.
      const refit = (element: DoodleElement, index: number) =>
        element.type === "text" && element !== elements[index]
          ? refitText(element, fitText)
          : element;
      const grow = (element: DoodleElement) => {
        const label = selectedIds.has(element.id) ? findLabel(restyled, element.id) : undefined;
        return label ? growToFit(element, layoutLabel(label, element, fitText)) : element;
      };
      const next = restyled.map(refit);
      const isResized = fontSize !== undefined || font !== undefined;
      commitElements(isResized ? next.map(grow) : next, mergeKey);
    }
  },
  editText: (editingText) => set({ editingText }),
  finishTextEdit: (text) => {
    const { elements, editingText, commitElements, lastMerge } = get();
    // Closing the editor also blurs it, which asks to finish a second time.
    if (!editingText) return;
    set({ editingText: null });

    const { id, containerId } = editingText;
    const original = elements.find((element) => element.id === id);
    if (text.trim() === "") {
      if (original) commitElements(removeElements(elements, new Set([id])));
    } else if (original !== editingText || editingText.text !== text) {
      const typed = { ...editingText, text };
      const container = elements.find((element) => element.id === containerId);
      if (!container) {
        const fitted = refitText(typed, fitText);
        commitElements(original ? replaceElement(elements, fitted) : [...elements, fitted]);
        return;
      }
      const label = layoutLabel(typed, container, fitText);
      const grown = growToFit(container, label);
      commitElements(
        elements.flatMap((element) => {
          if (element === container) return original ? [grown] : [grown, label];
          return [element === original ? label : element];
        }),
        // The first text on a new note is undone along with the note.
        lastMerge?.key === `note ${container.id}` ? lastMerge.key : undefined,
      );
      set({ lastMerge: null });
    }
  },
  deleteSelected: () => {
    const { elements, commitElements } = get();
    const selectedIds = editableIds(get());
    if (selectedIds.size > 0) commitElements(removeElements(elements, selectedIds));
  },
  duplicateSelected: () => {
    const { elements, camera, commitElements, select } = get();
    const selectedIds = editableIds(get());
    if (selectedIds.size === 0) return;
    const offset = DUPLICATE_OFFSET / camera.zoom;
    const ids = withLabels(elements, selectedIds);
    const copies = copyElements(elements, ids, { x: offset, y: offset });
    commitElements([...elements, ...copies]);
    select(copies.map(({ id }) => id));
  },
  reorderSelected: (to) => {
    const { elements, commitElements } = get();
    const selectedIds = editableIds(get());
    commitElements(reorderElements(elements, withLabels(elements, selectedIds), to));
  },
  selectAll: () => {
    get().setTool("select");
    get().select(get().elements.map(({ id }) => id));
  },
  nudgeSelected: ({ x, y }) => {
    const { elements, camera, commitElements, draft, preview, marquee } = get();
    const selectedIds = editableIds(get());
    // Not in the middle of a drag, which would be lost.
    if (selectedIds.size === 0 || draft || preview || marquee) return;
    const now = Date.now();
    if (now - lastNudge.at > NUDGE_PAUSE) lastNudge.count++;
    lastNudge.at = now;
    const delta = { x: x / camera.zoom, y: y / camera.zoom };
    commitElements(translateElements(elements, selectedIds, delta), `nudge ${lastNudge.count}`);
  },
  groupSelected: () => {
    const { elements, commitElements } = get();
    const selectedIds = editableIds(get());
    if (canGroup(elements, selectedIds)) {
      commitElements(groupElements(elements, selectedIds, createId()));
    }
  },
  ungroupSelected: () => {
    const { elements, commitElements } = get();
    const selectedIds = editableIds(get());
    const isGrouped = elements.some(
      ({ id, groupId }) => selectedIds.has(id) && groupId !== undefined,
    );
    if (isGrouped) commitElements(ungroupElements(elements, selectedIds));
  },
  alignSelected: (alignment) => {
    const { elements, commitElements } = get();
    commitElements(alignElements(elements, editableIds(get()), alignment));
  },
  spaceOutSelected: (axis) => {
    const { elements, commitElements } = get();
    commitElements(spaceOut(elements, editableIds(get()), axis));
  },
  toggleLock: () => {
    const { elements, selectedIds, commitElements, draft, preview, marquee } = get();
    if (selectedIds.size === 0 || draft || preview || marquee) return;
    const isLocked = isSelectionLocked(elements, selectedIds);
    commitElements(setLocked(elements, withLabels(elements, selectedIds), !isLocked));
  },
  addCopies: (added, center) => {
    const { elements, commitElements, setTool, select } = get();
    if (added.length === 0) return;
    const { x, y, width, height } = boundsOfElements(added);
    const offset = { x: center.x - x - width / 2, y: center.y - y - height / 2 };
    const copies = copyElements(added, new Set(added.map(({ id }) => id)), offset);
    setTool("select");
    commitElements([...elements, ...copies]);
    select(copies.map(({ id }) => id));
  },
}));

function stepThroughHistory(
  state: BoardState,
  step: (history: History<Elements>, present: Elements) => HistoryStep<Elements> | null,
): Partial<BoardState> {
  // Ignored in the middle of a drag, which isn't an action yet.
  if (state.draft || state.preview || state.marquee) return {};
  const result = step(state.history, state.elements);
  if (!result) return {};
  return {
    elements: result.present,
    history: result.history,
    selectedIds: expandSelection(result.present, state.selectedIds),
  };
}

/** The selection never mixes locked and unlocked elements. */
export function isSelectionLocked(elements: Elements, selectedIds: ReadonlySet<string>): boolean {
  return elements.some(({ id, locked }) => locked && selectedIds.has(id));
}

/** The selection, or nothing while it is locked. Every edit uses this. */
function editableIds({ elements, selectedIds }: BoardState): ReadonlySet<string> {
  return isSelectionLocked(elements, selectedIds) ? new Set() : selectedIds;
}

/** Whether there are at least two things here that don't already form one group. */
export function canGroup(elements: Elements, selectedIds: ReadonlySet<string>): boolean {
  const selected = elements.filter(({ id }) => selectedIds.has(id));
  return selected.length > 1 && sharedGroup(selected) === undefined;
}
