import { clearTrack, drawKinetic } from "./kinetic";
import { corrected, type Word } from "../core/transcript";
import { join, type Cue } from "../core/cues";
import type { Project, Mode } from "../core/project";
import { illustrate } from "./scenes";
export function contained(w: number, h: number, vw: number, vh: number) {
  const scale = Math.min(w / vw, h / vh),
    width = vw * scale,
    height = vh * scale;
  return { width, height, left: (w - width) / 2, top: (h - height) / 2 };
}
type Context = CanvasRenderingContext2D;
type Page = { at: number; lines: string[]; width: number };
const cache = new WeakMap<
  Context,
  { project: Project; key: string; words: Word[]; pages: Map<number, Page[]> }
>();
export function invalidate(c: Context) {
  cache.delete(c);
  clearTrack(c);
}
function wrap(c: Context, words: Word[], max: number) {
  const measure = (s: string) => c.measureText(s).width;
  const pages: Page[] = [];
  for (let i = 0; i < words.length; ) {
    const at = words[i].startMs;
    let end = i;
    const lines: string[] = [];
    while (end < words.length && lines.length < 2) {
      if (measure(words[end].text) > max) {
        if (lines.length) break;
        const chars = Array.from(
          new Intl.Segmenter("en").segment(words[end++].text),
          (x) => x.segment,
        );
        const split = Math.ceil(chars.length / 2);
        lines.push(chars.slice(0, split).join(""), chars.slice(split).join(""));
        break;
      }
      const first = end++;
      while (end < words.length && measure(join(words.slice(first, end + 1))) <= max) end++;
      lines.push(join(words.slice(first, end)));
    }
    if (lines.length === 2) {
      let best = Math.max(...lines.map(measure));
      for (let j = i + 1; j < end; j++) {
        const pair = [join(words.slice(i, j)), join(words.slice(j, end))];
        const size = Math.max(...pair.map(measure));
        if (size < best) {
          best = size;
          lines.splice(0, 2, ...pair);
        }
      }
    }
    pages.push({ at, lines, width: Math.min(max, Math.max(...lines.map(measure))) });
    i = end;
  }
  return pages;
}
export function layout(
  c: Context,
  p: Project,
  cue: Cue,
  w: number,
  h: number,
  t: number,
  preview: boolean,
) {
  const square = !!p.review && Math.abs(w - h) < 1;
  const portrait = w < h,
    font = Math.max(
      13,
      Math.min(preview ? 32 : Infinity, (square ? 0.0415 : 0.0435) * Math.min(w, h)),
    );
  const max = Math.max(1, w * (portrait ? 0.9 : square ? 0.89 : 0.86) - 0.56 * font);
  c.font = "600 " + font + "px Inter, sans-serif";
  const key = [w, h, font].join("/");
  let saved = cache.get(c);
  if (!saved || saved.project !== p || saved.key !== key) {
    saved = {
      project: p,
      key,
      words: corrected(p.transcript, p.corrections).words,
      pages: new Map(),
    };
    cache.set(c, saved);
  }
  let pages = saved.pages.get(cue.id);
  if (!pages) {
    const span = saved.words.slice(cue.firstWord, cue.lastWord + 1);
    if (p.review) {
      const lines = cue.text.split("\n");
      if (lines.length === 1 && c.measureText(cue.text).width > max) {
        const tokens = cue.text.split(" ");
        let best = Infinity;
        for (let i = 1; i < tokens.length; i++) {
          const pair = [tokens.slice(0, i).join(" "), tokens.slice(i).join(" ")];
          const score = Math.max(...pair.map((s) => c.measureText(s).width));
          if (score < best) {
            best = score;
            lines.splice(0, 2, ...pair);
          }
        }
      }
      pages = [
        {
          at: cue.startMs,
          lines,
          width: Math.min(max, Math.max(...lines.map((s) => c.measureText(s).width))),
        },
      ];
    } else pages = wrap(c, span, max);
    saved.pages.set(cue.id, pages);
  }
  const page = pages.findLast((x) => x.at <= t) ?? pages[0];
  const line = 1.2 * font,
    height = line * page.lines.length + 0.32 * font,
    width = page.width + 0.56 * font;
  const top = h - Math.max(12, h * 0.055) - height;
  return {
    top,
    width,
    height,
    line,
    font,
    max,
    lines: page.lines,
    visualW: Math.min(w * (portrait ? 0.4 : 0.28), h * 0.28),
    visualH: Math.min(h * (portrait ? 0.12 : 0.14), top - h * 0.54),
  };
}
export function drawOverlay(
  c: Context,
  p: Project | undefined,
  t: number,
  w: number,
  h: number,
  mode: Mode,
  reduced = false,
  preview = true,
) {
  c.clearRect(0, 0, w, h);
  if (!p || mode === "off" || w < 1 || h < 1) return;
  if (mode === "enhanced" && p.kinetic && !reduced && t >= 0 && t < p.media.durationMs) {
    drawKinetic(c, p, t, w, h);
    return;
  }
  const cue = p.cues.find((x) => x.startMs <= t && x.endMs > t);
  if (!cue) return;
  c.save();
  c.textBaseline = "middle";
  c.textAlign = "center";
  const { top, width, height, font, line, lines, max, visualW, visualH } = layout(
    c,
    p,
    cue,
    w,
    h,
    t,
    preview,
  );
  c.fillStyle = "rgba(4,5,6,.84)";
  c.beginPath();
  c.roundRect((w - width) / 2, top, width, height, font * 0.15);
  c.fill();
  c.fillStyle = "#fff";
  lines.forEach((s, i) => {
    c.fillText(s, w / 2, top + font * 0.2 + line * (i + 0.5), max);
  });
  const e = mode === "enhanced" && p.scenes.find((x) => x.startMs <= t && x.endMs > t);
  if (e && visualH >= 26 && visualW >= 54) {
    const slot = p.review?.placements.find((x) => x.id === e.id)?.slot;
    const side = slot === "left" || slot === "right";
    const size = side ? Math.min(w * 0.213, h * 0.28) : visualW;
    const y = side ? h * 0.43 : top - Math.max(4, h * 0.012);
    if (size >= 58 && y < top) {
      c.translate(side ? w * (slot === "right" ? 0.842 : 0.158) : w / 2, y);
      const earlier = p.scenes.some(
        (x) => x.sceneId === e.sceneId && x.endMs <= t && x.variant === "height",
      );
      illustrate(c, e, t, size, visualH, reduced, earlier);
    }
  }
  c.restore();
}
