import type { DoodleElement, TextElement } from "./types";

/** All text that contains `query`, from the top of the board to the bottom like a page. */
export function findText(elements: readonly DoodleElement[], query: string): TextElement[] {
  const wanted = simplify(query).trim();
  if (wanted === "") return [];
  return elements
    .filter(
      (element): element is TextElement =>
        element.type === "text" && simplify(element.text).includes(wanted),
    )
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Ignores capitals, accents, and where lines break. */
function simplify(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ");
}
