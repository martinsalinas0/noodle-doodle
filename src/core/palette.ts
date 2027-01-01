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

/** Icons are drawn on a 24 by 24 grid. */
export const LINE_ROUTES = [
  { name: "Straight", value: "straight", icon: "M4.5 18.8 19.5 5.2" },
  { name: "Curved", value: "curved", icon: "M4.5 18.8C5 9.5 10.5 5 19.5 5.2" },
  { name: "Elbow", value: "elbow", icon: "M4.5 18.6 12 18.5l.1-13 7.4-.1" },
] as const;

export const TEXT_FONTS = [
  { name: "Handwritten", value: "hand" },
  { name: "Plain", value: "plain" },
] as const;

export const TEXT_ALIGNS = [
  { name: "Left", value: "left", icon: "M4.5 6.5h15M4.5 12h9M4.5 17.5h12" },
  { name: "Centered", value: "center", icon: "M4.5 6.5h15M7.5 12h9M6 17.5h12" },
  { name: "Right", value: "right", icon: "M4.5 6.5h15M10.5 12h9M7.5 17.5h12" },
] as const;

export const FONT_SIZES = [16, 20, 28, 40, 56, 80] as const;

export const OPACITIES = [0.25, 0.5, 0.75, 1] as const;
