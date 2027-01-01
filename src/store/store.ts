import { create } from "zustand";
import { INITIAL_CAMERA } from "../core/camera";
import { DEFAULT_STYLE, type ElementStyle } from "../core/elements";
import type { Rect } from "../core/geometry";
import { copyElements, removeElements, reorderElements } from "../core/transform";
import type { Camera, DoodleElement } from "../core/types";
import type { ToolId } from "../tools/types";

/** How far a duplicate lands from its original, in screen pixels. */
const DUPLICATE_OFFSET = 16;

type Elements = readonly DoodleElement[];

type BoardState = {
  camera: Camera;
  /** The board itself. Array order is z-order, with the last element on top. */
  elements: Elements;
  /** The element being drawn right now. It joins `elements` only when finished. */
  draft: DoodleElement | null;
  /** Shown instead of `elements` while a move or resize is in progress. */
  preview: Elements | null;
  /** Always empty unless the select tool is active. */
  selectedIds: ReadonlySet<string>;
  /** The selection box being dragged out, in world coordinates. */
  marquee: Rect | null;
  toolId: ToolId;
  /** Applied to new elements. */
  style: ElementStyle;
  updateCamera: (update: (camera: Camera) => Camera) => void;
  setDraft: (draft: DoodleElement | null) => void;
  setPreview: (preview: Elements | null) => void;
  setMarquee: (marquee: Rect | null) => void;
  /** Adds one finished element. */
  commitElement: (element: DoodleElement) => void;
  /** Replaces the board with an edited version. Every change to saved elements ends here. */
  commitElements: (elements: Elements) => void;
  setTool: (toolId: ToolId) => void;
  select: (ids: Iterable<string>) => void;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  reorderSelected: (to: "front" | "back") => void;
};

export const useBoardStore = create<BoardState>()((set, get) => ({
  camera: INITIAL_CAMERA,
  elements: [],
  draft: null,
  preview: null,
  selectedIds: new Set(),
  marquee: null,
  toolId: "pen",
  style: DEFAULT_STYLE,
  updateCamera: (update) => set((state) => ({ camera: update(state.camera) })),
  setDraft: (draft) => set({ draft }),
  setPreview: (preview) => set({ preview }),
  setMarquee: (marquee) => set({ marquee }),
  commitElement: (element) => get().commitElements([...get().elements, element]),
  commitElements: (elements) =>
    set((state) => ({
      elements,
      draft: null,
      preview: null,
      selectedIds: keepExisting(state.selectedIds, elements),
    })),
  setTool: (toolId) =>
    set((state) => ({
      toolId,
      selectedIds: toolId === "select" ? state.selectedIds : new Set(),
    })),
  select: (ids) =>
    set((state) =>
      state.toolId === "select" ? { selectedIds: keepExisting(ids, state.elements) } : state,
    ),
  deleteSelected: () => {
    const { elements, selectedIds, commitElements } = get();
    if (selectedIds.size > 0) commitElements(removeElements(elements, selectedIds));
  },
  duplicateSelected: () => {
    const { elements, selectedIds, camera, commitElements, select } = get();
    if (selectedIds.size === 0) return;
    const copies = copyElements(elements, selectedIds, DUPLICATE_OFFSET / camera.zoom);
    commitElements([...elements, ...copies]);
    select(copies.map(({ id }) => id));
  },
  reorderSelected: (to) => {
    const { elements, selectedIds, commitElements } = get();
    const next = reorderElements(elements, selectedIds, to);
    if (next !== elements) commitElements(next);
  },
}));

function keepExisting(ids: Iterable<string>, elements: Elements): ReadonlySet<string> {
  const existing = new Set(elements.map(({ id }) => id));
  return new Set([...ids].filter((id) => existing.has(id)));
}
