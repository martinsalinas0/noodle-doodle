import { useEffect, useRef, useState } from "react";
import { MAX_ZOOM } from "../core/camera";
import { findText } from "../core/find";
import { centerOf } from "../core/rotation";
import type { TextElement } from "../core/types";
import { useBoardStore } from "../store/store";
import { heightAboveKeyboard } from "./device";
import { IconButton } from "./IconButton";

/** Letters smaller than this on screen, in pixels, are zoomed in on. */
const READABLE_SIZE = 14;

export function FindBar() {
  const isFinding = useBoardStore((state) => state.isFinding);
  return isFinding && <OpenFindBar />;
}

function OpenFindBar() {
  const elements = useBoardStore((state) => state.elements);
  const foundId = useBoardStore((state) => state.foundId);
  const setFinding = useBoardStore((state) => state.setFinding);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => ref.current?.focus(), []);

  const matches = findText(elements, query);
  const index = matches.findIndex(({ id }) => id === foundId);
  const step = (by: 1 | -1) => {
    if (matches.length === 0) return;
    const next = index === -1 ? 0 : (index + by + matches.length) % matches.length;
    showText(matches[next]);
  };
  const search = (next: string) => {
    setQuery(next);
    const found = findText(elements, next);
    showText(found.find(({ id }) => id === foundId) ?? found[0]);
  };
  const count =
    query.trim() === ""
      ? ""
      : matches.length === 0
        ? "Not found"
        : `${Math.max(index, 0) + 1} of ${matches.length}`;

  return (
    <div className="find-bar" role="search">
      <input
        ref={ref}
        type="text"
        aria-label="Find text on the board"
        placeholder="Find text"
        value={query}
        onChange={(event) => search(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") step(event.shiftKey ? -1 : 1);
          else if (event.key === "Escape") setFinding(false);
          else return;
          event.preventDefault();
        }}
      />
      <span className="find-count" role="status">
        {count}
      </span>
      <IconButton label="Previous match" disabled={matches.length === 0} onClick={() => step(-1)}>
        <path d="m6 14.6 6.1-5.8 5.9 6" />
      </IconButton>
      <IconButton label="Next match" disabled={matches.length === 0} onClick={() => step(1)}>
        <path d="m6 9.2 5.9 5.9 6.1-5.8" />
      </IconButton>
      <IconButton label="Close search" onClick={() => setFinding(false)}>
        <path d="m6.6 6.8 10.9 10.6M17.4 6.6 6.7 17.5" />
      </IconButton>
    </div>
  );
}

/** Moves the view to some text and points it out. */
function showText(text: TextElement | undefined): void {
  const { setFound, updateCamera } = useBoardStore.getState();
  setFound(text?.id ?? null);
  if (!text) return;
  const { x, y } = centerOf(text);
  const height = heightAboveKeyboard() ?? window.innerHeight;
  updateCamera((camera) => {
    const zoom = Math.min(MAX_ZOOM, Math.max(camera.zoom, READABLE_SIZE / text.fontSize));
    return {
      x: x - window.innerWidth / zoom / 2,
      y: y - height / zoom / 2,
      zoom,
    };
  });
}
