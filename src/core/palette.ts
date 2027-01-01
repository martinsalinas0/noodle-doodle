type Swatch = { name: string; value: string };

/** Fixed choices rather than a free picker, so that each can get a dark theme counterpart. */
export const STROKE_COLORS: readonly Swatch[] = [
  { name: "Ink", value: "#1f1d1a" },
  { name: "Red", value: "#d13f36" },
  { name: "Orange", value: "#d9730d" },
  { name: "Green", value: "#2b8a4b" },
  { name: "Blue", value: "#2b6cd4" },
  { name: "Purple", value: "#7c4dc4" },
];

export const FILL_COLORS: readonly Swatch[] = [
  { name: "Yellow", value: "#ffd24a" },
  { name: "Red", value: "#f79a90" },
  { name: "Green", value: "#8fd694" },
  { name: "Blue", value: "#8dbdf5" },
  { name: "Purple", value: "#c3a5ee" },
];

export const STROKE_WIDTHS = [
  { name: "Thin", value: 2 },
  { name: "Medium", value: 4 },
  { name: "Thick", value: 7 },
] as const;

export const OPACITIES = [0.25, 0.5, 0.75, 1] as const;
