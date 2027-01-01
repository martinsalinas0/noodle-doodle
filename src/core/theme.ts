import { FILL_COLORS, STROKE_COLORS } from "./palette";

export type Theme = "light" | "dark";
/** "auto" follows the device. */
export type ThemeChoice = "auto" | Theme;

export const THEME_CHOICES: readonly { value: ThemeChoice; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export const BOARD_COLORS: Record<
  Theme,
  { background: string; dots: string; selection: string; guide: string }
> = {
  light: { background: "#fdfcf9", dots: "#c9c5bd", selection: "#2563eb", guide: "#e0457b" },
  dark: { background: "#1d1c1a", dots: "#4b4842", selection: "#7aa7ff", guide: "#ff85ab" },
};

const darkColors = new Map(
  [...STROKE_COLORS, ...FILL_COLORS].map(({ value, dark }) => [value.toLowerCase(), dark]),
);

/**
 * The color to draw in place of a stored one. Elements always store the light color, so a board
 * looks right in either theme. Colors from outside the palette stay as they are.
 */
export function themeColor(color: string, theme: Theme): string {
  return theme === "dark" ? (darkColors.get(color.toLowerCase()) ?? color) : color;
}

export function resolveTheme(choice: ThemeChoice, deviceIsDark: boolean): Theme {
  if (choice !== "auto") return choice;
  return deviceIsDark ? "dark" : "light";
}

export function parseThemeChoice(value: string | null): ThemeChoice {
  return THEME_CHOICES.find((choice) => choice.value === value)?.value ?? "auto";
}
