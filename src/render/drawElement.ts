import { angleOf } from "../core/rotation";
import { themeColor, type Theme } from "../core/theme";
import type { DoodleElement } from "../core/types";
import { getPicture } from "./pictures";
import { sketch } from "./shapes";
import { layoutLines, textFont } from "./textLayout";

type Painter = (ctx: CanvasRenderingContext2D) => void;

const PLACEHOLDER_COLOR = "#8a867e";

/** Elements are never mutated, so the same object always looks the same within a theme. */
const painters: Record<Theme, WeakMap<DoodleElement, Painter>> = {
  light: new WeakMap(),
  dark: new WeakMap(),
};

/** Draws one element. The context must already be in world coordinates. */
export function drawElement(
  ctx: CanvasRenderingContext2D,
  element: DoodleElement,
  theme: Theme,
): void {
  let paint = painters[theme].get(element);
  if (!paint) {
    paint = createPainter(element, theme);
    painters[theme].set(element, paint);
  }
  ctx.save();
  ctx.translate(element.x, element.y);
  const angle = angleOf(element);
  if (angle !== 0) {
    const { width, height } = element;
    ctx.translate(width / 2, height / 2);
    ctx.rotate(angle);
    ctx.translate(-width / 2, -height / 2);
  }
  ctx.globalAlpha = element.opacity;
  paint(ctx);
  ctx.restore();
}

function createPainter(element: DoodleElement, theme: Theme): Painter {
  if (element.type === "text") {
    return (ctx) => {
      ctx.fillStyle = themeColor(element.strokeColor, theme);
      ctx.font = textFont(element);
      ctx.textBaseline = "alphabetic";
      for (const { text, x, y } of layoutLines(element)) ctx.fillText(text, x, y);
    };
  }
  if (element.type === "image") {
    const { imageId, width, height } = element;
    return (ctx) => {
      const picture = getPicture(imageId);
      if (picture) ctx.drawImage(picture, 0, 0, width, height);
      else paintPlaceholder(ctx, width, height);
    };
  }

  // Native paths, made once, are much faster to draw again.
  const paths = sketch(element, theme).map((item) => ({ ...item, path: new Path2D(item.d) }));
  return (ctx) => {
    for (const item of paths) {
      if (item.kind === "fill") {
        ctx.fillStyle = item.color;
        ctx.globalAlpha = element.opacity * (item.opacity ?? 1);
        ctx.fill(item.path);
        ctx.globalAlpha = element.opacity;
        continue;
      }
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width;
      ctx.lineCap = item.dash.length > 0 ? "round" : "butt";
      ctx.setLineDash(item.dash);
      ctx.stroke(item.path);
    }
  };
}

/** A crossed box, for a picture that is still loading or isn't in this browser. */
function paintPlaceholder(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.strokeStyle = PLACEHOLDER_COLOR;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 0, width, height);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, height);
  ctx.moveTo(width, 0);
  ctx.lineTo(0, height);
  ctx.stroke();
}
