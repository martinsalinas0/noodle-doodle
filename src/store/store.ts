import { create } from "zustand";
import { INITIAL_CAMERA } from "../core/camera";
import type { Camera } from "../core/types";

type BoardState = {
  camera: Camera;
  updateCamera: (update: (camera: Camera) => Camera) => void;
};

export const useBoardStore = create<BoardState>()((set) => ({
  camera: INITIAL_CAMERA,
  updateCamera: (update) => set((state) => ({ camera: update(state.camera) })),
}));
