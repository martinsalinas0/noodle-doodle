type Swatch = {
  name: string;
  /** Stored on elements, and drawn in the light theme. */
  value: string;
  /** Drawn instead in the dark theme. */
  dark: string;
};

/** Each has a dark theme counterpart. Custom colors look the same in both themes. */
export const STROKE_COLORS: readonly Swatch[] = [
  { name: "Ink", value: "#1f1d1a", dark: "#ece7dd" },
  { name: "Red", value: "#d13f36", dark: "#ff7f76" },
  { name: "Orange", value: "#d9730d", dark: "#f5a04a" },
  { name: "Green", value: "#2b8a4b", dark: "#5fcf85" },
  { name: "Blue", value: "#2b6cd4", dark: "#77abff" },
  { name: "Purple", value: "#7c4dc4", dark: "#bb9cf7" },
];

export const FILL_COLORS: readonly Swatch[] = [
  { name: "Yellow", value: "#ffd24a", dark: "#8f6f12" },
  { name: "Red", value: "#f79a90", dark: "#8c3f38" },
  { name: "Green", value: "#8fd694", dark: "#2f6f41" },
  { name: "Blue", value: "#8dbdf5", dark: "#2f588c" },
  { name: "Purple", value: "#c3a5ee", dark: "#5f4594" },
];

export const STROKE_WIDTHS = [
  { name: "Thin", value: 2 },
  { name: "Medium", value: 4 },
  { name: "Thick", value: 7 },
] as const;

export const STROKE_STYLES = [
  { name: "Solid", value: "solid" },
  { name: "Dashed", value: "dashed" },
  { name: "Dotted", value: "dotted" },
] as const;

export const FONT_SIZES = [16, 20, 28, 40, 56, 80] as const;

export const OPACITIES = [0.25, 0.5, 0.75, 1] as const;
