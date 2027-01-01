import type { DoodleElement } from "../core/types";
import { exportPng } from "./exportPng";

/** Puts a picture of these elements on the clipboard. False if the browser won't allow it. */
export async function copyPicture(
  elements: readonly DoodleElement[],
  options: { transparent: boolean },
): Promise<boolean> {
  try {
    // Safari only allows this right after a click, so the picture is promised instead of awaited.
    const picture = exportPng(elements, options).then((blob) => {
      if (!blob) throw new Error("The picture couldn't be made");
      return blob;
    });
    // Handled below, but the browser may refuse before it ever looks at the picture.
    picture.catch(() => {});
    await navigator.clipboard.write([new ClipboardItem({ "image/png": picture })]);
    return true;
  } catch {
    return false;
  }
}
