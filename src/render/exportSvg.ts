import { exportBounds } from "../core/export";
import { angleOf } from "../core/rotation";
import { BOARD_COLORS } from "../core/theme";
import type { DoodleElement } from "../core/types";
import { getPictureData } from "./pictures";
import { sketch } from "./shapes";
import { fontFamily, layoutLines, loadFontFor } from "./textLayout";

/** The same picture as the PNG, but sharp at any size. The font and pictures are included. */
export async function exportSvg(
  elements: readonly DoodleElement[],
  { transparent }: { transparent: boolean },
): Promise<Blob> {
  const text = await loadFontFor(elements);
  const [images, fonts] = await Promise.all([getPictureData(elements), embedFonts(text)]);
  const { x, y, width, height } = exportBounds(elements);
  const box = `x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}"`;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${round(width)}" height="${round(height)}" ` +
      `viewBox="${round(x)} ${round(y)} ${round(width)} ${round(height)}">`,
    fonts && `<style>${fonts}</style>`,
    !transparent && `<rect ${box} fill="${BOARD_COLORS.light.background}"/>`,
    ...elements.map((element) => drawing(element, images)),
    "</svg>",
  ];
  return new Blob([parts.filter(Boolean).join("\n")], { type: "image/svg+xml" });
}

function drawing(element: DoodleElement, images: ReadonlyMap<string, string>): string {
  const { x, y, width, height, opacity } = element;
  const content = () => {
    if (element.type === "image") {
      const data = images.get(element.imageId);
      if (data === undefined) return "";
      const size = `width="${round(width)}" height="${round(height)}"`;
      return `<image ${size} preserveAspectRatio="none" href="${escapeXml(data)}"/>`;
    }
    if (element.type === "text") {
      const lines = layoutLines(element)
        .filter(({ text }) => text !== "")
        .map((line) => `<tspan x="${round(line.x)}" y="${round(line.y)}">${escapeXml(line.text)}</tspan>`);
      const font = `font-family="${escapeXml(fontFamily(element))}" font-size="${round(element.fontSize)}"`;
      const color = escapeXml(element.strokeColor);
      return `<text ${font} fill="${color}" xml:space="preserve" style="white-space:pre">${lines.join("")}</text>`;
    }
    return sketch(element, "light")
      .map((path) => {
        if (path.kind === "fill") {
          const shade = path.opacity === undefined ? "" : ` fill-opacity="${path.opacity}"`;
          return `<path d="${shorten(path.d)}" fill="${path.color}"${shade}/>`;
        }
        const dash =
          path.dash.length > 0
            ? ` stroke-dasharray="${path.dash.map(round).join(" ")}" stroke-linecap="round"`
            : "";
        const stroke = `stroke="${path.color}" stroke-width="${round(path.width)}"`;
        return `<path d="${shorten(path.d)}" fill="none" ${stroke}${dash}/>`;
      })
      .join("");
  };
  const fade = opacity === 1 ? "" : ` opacity="${opacity}"`;
  const degrees = (angleOf(element) * 180) / Math.PI;
  const turn = degrees === 0 ? "" : ` rotate(${round(degrees)} ${round(width / 2)} ${round(height / 2)})`;
  return `<g transform="translate(${round(x)} ${round(y)})${turn}"${fade}>${content()}</g>`;
}

const round = (value: number) => String(Math.round(value * 100) / 100);

/** Hundredths are plenty, and make the file much smaller. */
const shorten = (path: string) => path.replace(/-?\d+\.\d+(e-?\d+)?/g, (value) => round(Number(value)));

function escapeXml(text: string): string {
  return (
    text
      .replace(/\p{Surrogate}/gu, "")
      // Not allowed in XML at all, not even escaped.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
  );
}

/** Font rules with the files inside, for just the parts of the font that `text` needs. */
async function embedFonts(text: string): Promise<string> {
  const codes = [...new Set(text)].map((letter) => letter.codePointAt(0) ?? 0);
  const rules = [...document.styleSheets].flatMap((sheet) => {
    const base = sheet.href ?? document.baseURI;
    return [...sheet.cssRules]
      .filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
      .map(({ style }) => ({
        family: style.getPropertyValue("font-family"),
        ranges: style.getPropertyValue("unicode-range"),
        url: /url\("?([^")]+)"?\)/.exec(style.getPropertyValue("src"))?.[1],
        base,
      }));
  });
  const needed = rules.filter(({ ranges }) => codes.some((code) => isInRanges(code, ranges)));
  const css = await Promise.all(
    needed.map(async ({ family, ranges, url, base }) => {
      if (!url) return "";
      try {
        const font = await (await fetch(new URL(url, base))).blob();
        const range = ranges ? `unicode-range:${ranges};` : "";
        return `@font-face{font-family:${family};${range}src:url(${await toDataUrl(font)}) format("woff2")}`;
      } catch {
        // Still readable, in another font.
        return "";
      }
    }),
  );
  return css.join("");
}

/** Whether a CSS unicode-range, such as "U+0-7F, U+131", includes a character. */
function isInRanges(code: number, ranges: string): boolean {
  if (!ranges) return true;
  return ranges.split(",").some((range) => {
    const [from = "", to = from] = range.trim().replace(/^U\+/i, "").split("-");
    return code >= parseInt(from, 16) && code <= parseInt(to, 16);
  });
}

export function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("Couldn't read the data"));
    reader.readAsDataURL(blob);
  });
}
