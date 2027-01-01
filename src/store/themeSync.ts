import { parseThemeChoice, resolveTheme } from "../core/theme";
import { useBoardStore } from "./store";

const THEME_KEY = "noodle-doodle:theme";

/** Keeps the page, the device setting, and the saved choice in step. Call before rendering. */
export function startThemeSync(): void {
  const deviceIsDark = window.matchMedia("(prefers-color-scheme: dark)");

  const apply = () => {
    const { themeChoice } = useBoardStore.getState();
    // The stylesheet follows the device by itself unless this is set.
    document.documentElement.dataset.theme = themeChoice;
    useBoardStore.setState({ theme: resolveTheme(themeChoice, deviceIsDark.matches) });
  };

  try {
    useBoardStore.setState({ themeChoice: parseThemeChoice(localStorage.getItem(THEME_KEY)) });
  } catch {
    // Storage is blocked, so follow the device.
  }
  apply();

  deviceIsDark.addEventListener("change", apply);
  useBoardStore.subscribe((state, previous) => {
    if (state.themeChoice === previous.themeChoice) return;
    apply();
    try {
      localStorage.setItem(THEME_KEY, state.themeChoice);
    } catch {
      // Still applies until the page is closed.
    }
  });
}
