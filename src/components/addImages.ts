import { screenToWorld } from "../core/camera";
import { createId, createIdentity, createImage, DEFAULT_STYLE } from "../core/elements";
import type { DoodleElement, Vec } from "../core/types";
import { toDataUrl } from "../render/exportSvg";
import { addPicture, decode } from "../render/pictures";
import { useBoardStore } from "../store/store";

export const ADD_IMAGE_SHORTCUT = "I";

/** Sharp enough to zoom in on, and small enough to save plenty of. */
const MAX_SIDE = 2000;
const MAX_IMAGE_FILE = 50_000_000;
/** A new picture takes up at most this much of the view. */
const MAX_VIEW_SHARE = 0.5;
/** For vector pictures that don't say how big they are. */
const FALLBACK_SIZE = 500;
const STACK_OFFSET = 24;

const accepted = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"];

export function chooseImage(): void {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accepted.join(",");
  input.multiple = true;
  input.onchange = () => void addImages([...(input.files ?? [])]);
  input.click();
}

/** Adds pictures to the board around a place on screen, or in the middle of the view. */
export async function addImages(files: readonly File[], place?: Vec): Promise<void> {
  const { boardId } = useBoardStore.getState();
  const view = { width: window.innerWidth, height: window.innerHeight };
  const center = screenToWorld(
    place ?? { x: view.width / 2, y: view.height / 2 },
    useBoardStore.getState().camera,
  );
  const added: DoodleElement[] = [];
  const refused: string[] = [];
  let isSaved = true;

  for (const file of files) {
    try {
      const { data, width, height } = await preparePicture(file);
      const imageId = createId();
      isSaved = (await addPicture(imageId, data)) && isSaved;
      const { zoom } = useBoardStore.getState().camera;
      const scale = Math.min(
        1,
        (view.width * MAX_VIEW_SHARE) / zoom / width,
        (view.height * MAX_VIEW_SHARE) / zoom / height,
      );
      const shift = (added.length * STACK_OFFSET) / zoom;
      added.push(
        createImage(createIdentity(DEFAULT_STYLE), imageId, {
          x: center.x - (width * scale) / 2 + shift,
          y: center.y - (height * scale) / 2 + shift,
          width: width * scale,
          height: height * scale,
        }),
      );
    } catch {
      refused.push(file.name);
    }
  }

  const { elements, commitElements, setTool, select, setNotice, ...state } =
    useBoardStore.getState();
  if (refused.length > 0) {
    setNotice(`Couldn't add ${refused.map((name) => `“${name}”`).join(", ")} as a picture.`);
  } else if (!isSaved) {
    setNotice(
      "This picture can't be saved in this browser, so it will be gone after a refresh. " +
        "Export the board to a file to keep it.",
    );
  }
  // Another board may have been opened in the meantime.
  if (added.length === 0 || state.boardId !== boardId) return;
  setTool("select");
  commitElements([...elements, ...added]);
  select(added.map(({ id }) => id));
}

/**
 * Redraws a picture, which limits its size and drops everything else in the file, such as where
 * a photo was taken.
 */
async function preparePicture(
  file: Blob,
): Promise<{ data: string; width: number; height: number }> {
  if (file.size > MAX_IMAGE_FILE || !accepted.includes(file.type)) throw new Error("Not accepted");
  const url = URL.createObjectURL(file);
  try {
    const image = await decode(url);
    const width = image.naturalWidth || FALLBACK_SIZE;
    const height = image.naturalHeight || FALLBACK_SIZE;
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No canvas");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Photos have no transparency to lose. Browsers that can't make WebP make a PNG instead.
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    if (!blob) throw new Error("Couldn't convert");
    return { data: await toDataUrl(blob), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Saves the pictures of an imported board. They get new ids, so that a file can never replace
 * a picture that is already in this browser.
 */
export async function adoptPictures(
  elements: readonly DoodleElement[],
  images: ReadonlyMap<string, string>,
): Promise<{ elements: DoodleElement[]; isSaved: boolean }> {
  const newIds = new Map<string, string>();
  let isSaved = true;
  const used = new Set(
    elements.flatMap((element) => (element.type === "image" ? [element.imageId] : [])),
  );
  for (const [id, data] of images) {
    if (!used.has(id)) continue;
    const image = await decode(data);
    const isBig = Math.max(image.naturalWidth, image.naturalHeight) > MAX_SIDE;
    const safeData = isBig ? (await preparePicture(await (await fetch(data)).blob())).data : data;
    const newId = createId();
    isSaved = (await addPicture(newId, safeData)) && isSaved;
    newIds.set(id, newId);
  }
  return {
    isSaved,
    elements: elements.map((element) =>
      element.type === "image"
        ? { ...element, imageId: newIds.get(element.imageId) ?? element.imageId }
        : element,
    ),
  };
}
