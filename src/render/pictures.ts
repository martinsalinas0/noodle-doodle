import type { DoodleElement } from "../core/types";
import { loadImage, saveImage } from "../store/imageStore";

type Picture = { data: string; image: HTMLImageElement };

/** Pictures used since the page was opened. Null for the ones that can't be found. */
const pictures = new Map<string, Picture | null>();
const loading = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

/** Runs `listener` whenever a picture becomes ready to draw. */
export function onPictureReady(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The picture if it is ready. Otherwise starts loading it. */
export function getPicture(id: string): HTMLImageElement | undefined {
  const picture = pictures.get(id);
  if (picture === undefined) void loadPicture(id);
  return picture?.image;
}

/** The pictures on a board as data URLs, without any that can't be found. */
export async function getPictureData(
  elements: readonly DoodleElement[],
): Promise<Map<string, string>> {
  const ids = new Set(
    elements.flatMap((element) => (element.type === "image" ? [element.imageId] : [])),
  );
  await Promise.all([...ids].map(loadPicture));
  return new Map(
    [...ids].flatMap((id) => {
      const picture = pictures.get(id);
      return picture ? [[id, picture.data]] : [];
    }),
  );
}

/**
 * Makes a picture available under `id`. Resolves to whether it could also be saved in this
 * browser. Rejects if it isn't a picture.
 */
export async function addPicture(id: string, data: string): Promise<boolean> {
  pictures.set(id, { data, image: await decode(data) });
  for (const listener of listeners) listener();
  return saveImage(id, data).then(
    () => true,
    () => false,
  );
}

export async function decode(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function loadPicture(id: string): Promise<void> {
  if (pictures.has(id)) return Promise.resolve();
  let promise = loading.get(id);
  if (!promise) {
    promise = loadImage(id)
      .then(async (data) => {
        const picture = data === undefined ? null : { data, image: await decode(data) };
        // It may have been added in the meantime.
        if (!pictures.get(id)) pictures.set(id, picture);
      })
      .catch(() => {
        if (!pictures.has(id)) pictures.set(id, null);
      })
      .finally(() => {
        loading.delete(id);
        for (const listener of listeners) listener();
      });
    loading.set(id, promise);
  }
  return promise;
}
