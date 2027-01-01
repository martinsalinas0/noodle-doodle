import { describe, expect, it } from "vitest";
import { FILL_COLORS, STROKE_COLORS } from "./palette";
import { BOARD_COLORS, parseThemeChoice, resolveTheme, themeColor, type Theme } from "./theme";

/** WCAG contrast ratio between two hex colors. */
function contrast(a: string, b: string): number {
  const luminance = (color: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((start) => parseInt(color.slice(start, start + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
      number,
      number,
      number,
    ];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

describe("themeColor", () => {
  it.each<Theme>(["light", "dark"])("keeps every stroke readable on the %s board", (theme) => {
    for (const { value } of STROKE_COLORS) {
      const color = themeColor(value, theme);
      expect(contrast(color, BOARD_COLORS[theme].background), value).toBeGreaterThan(3);
    }
  });

  it("gives every color its own dark version", () => {
    const dark = [...STROKE_COLORS, ...FILL_COLORS].map(({ value }) => themeColor(value, "dark"));
    expect(new Set(dark).size).toBe(dark.length);
    expect(themeColor("#FFD24A", "dark")).toBe("#8f6f12");
  });

  it("leaves light and unknown colors alone", () => {
    expect(themeColor("#1f1d1a", "light")).toBe("#1f1d1a");
    expect(themeColor("#123456", "dark")).toBe("#123456");
  });
});

describe("choosing a theme", () => {
  it("follows the device only on auto", () => {
    expect(resolveTheme("auto", true)).toBe("dark");
    expect(resolveTheme("auto", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("falls back to auto", () => {
    expect(parseThemeChoice("dark")).toBe("dark");
    expect(parseThemeChoice("pink")).toBe("auto");
    expect(parseThemeChoice(null)).toBe("auto");
  });
});
