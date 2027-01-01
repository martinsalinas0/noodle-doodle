/** iPhones and iPads. iPads say that they are Macs, but no Mac has a touchscreen. */
export function isAppleTouchDevice(): boolean {
  return navigator.maxTouchPoints > 1 && /iPhone|iPad|iPod|Mac/.test(navigator.userAgent);
}

/** The height that is left above an on-screen keyboard, or null if there is none. */
export function heightAboveKeyboard(): number | null {
  const view = window.visualViewport;
  if (!view) return null;
  // Zooming in on the page also makes it smaller, and so do the bars of some browsers.
  const covered = window.innerHeight - view.height * view.scale;
  return covered > SMALLEST_KEYBOARD ? view.height : null;
}

const SMALLEST_KEYBOARD = 120;
