import { isAppleTouchDevice } from "./device";

/** Downloads a file, or on iPhones and iPads, offers to save it to Photos, Files, or an app. */
export async function saveFile(content: Blob, name: string): Promise<void> {
  if (isAppleTouchDevice()) {
    const files = [new File([content], name, { type: content.type })];
    if (navigator.canShare?.({ files })) {
      try {
        await navigator.share({ files });
        return;
      } catch (error) {
        // Closing the share sheet is a choice, not a problem.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
  }
  download(content, name);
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
