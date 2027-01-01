import { create } from "zustand";
import { INITIAL_CAMERA } from "../core/camera";
import { DEFAULT_STYLE, type ElementStyle } from "../core/elements";
import type { Camera, DoodleElement } from "../core/types";
import type { ToolId } from "../tools/types";

type BoardState = {
  camera: Camera;
  /** The board itself. Array order is z-order, with the last element on top. */
  elements: readonly DoodleElement[];
  /** The element being drawn right now. It joins `elements` only when finished. */
  draft: DoodleElement | null;
  toolId: ToolId;
  /** Applied to new elements. */
  style: ElementStyle;
  updateCamera: (update: (camera: Camera) => Camera) => void;
  setDraft: (draft: DoodleElement | null) => void;
  commitElement: (element: DoodleElement) => void;
  setTool: (toolId: ToolId) => void;
};

export const useBoardStore = create<BoardState>()((set) => ({
  camera: INITIAL_CAMERA,
  elements: [],
  draft: null,
  toolId: "pen",
  style: DEFAULT_STYLE,
  updateCamera: (update) => set((state) => ({ camera: update(state.camera) })),
  setDraft: (draft) => set({ draft }),
  commitElement: (element) =>
    set((state) => ({ elements: [...state.elements, element], draft: null })),
  setTool: (toolId) => set({ toolId }),
}));
