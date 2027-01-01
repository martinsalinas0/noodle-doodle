export type Backdrop = "dots" | "grid" | "lines" | "plain";

export const BACKDROPS: readonly { value: Backdrop; label: string }[] = [
  { value: "dots", label: "Dots" },
  { value: "grid", label: "Grid" },
  { value: "lines", label: "Lines" },
  { value: "plain", label: "Plain" },
];

export function parseBackdrop(value: string | null): Backdrop {
  return BACKDROPS.find((choice) => choice.value === value)?.value ?? "dots";
}
