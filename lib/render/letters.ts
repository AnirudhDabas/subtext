import { corrected, type Word } from "../core/transcript";
import { checkMotion, pages, type Accent } from "../core/motion";
import type { Project } from "../core/project";

export type Context = CanvasRenderingContext2D;
export const font = (size: number) => "800 " + size + "px SubtextDisplay, sans-serif";
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
export const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
export type Lettering = Word & {
  phrase: number;
  row: number;
  x: number;
  y: number;
  width: number;
  size: number;
  top: number;
  bottom: number;
  energy: number;
  attack: number;
  release: number;
  until: number;
};
export type Pose = Lettering & {
  sx: number;
  sy: number;
  alpha: number;
  heat: number;
  active: boolean;
};
export function typeset(c: Context, p: Project) {
  const k = p.kinetic;
  if (!k) throw Error("Missing motion track");
  const t = corrected(p.transcript, p.corrections),
    events = checkMotion(t, k, p.review);
  const aspect = p.media.height / p.media.width;
  // Coordinates use a 1080-unit stage. Measure the entire line before revealing its first word.
  const scale = Math.min(1, aspect * 1.22);
  const baseline = 1080 * aspect - 135 * scale;
  const measure = (s: string) => c.measureText(s).width;
  const phrases = pages(t, k.groups);
  function line(
    words: Word[],
    row: number,
    phrase: number,
    y: number,
    until: number,
    limit: number,
  ) {
    c.font = font(limit);
    function gap(i: number) {
      return i === 0 || /[-(]$/.test(words[i - 1].text) || /^[.,?!:;)']/.test(words[i].text)
        ? 0
        : measure(" ");
    }
    const natural = words.reduce((sum, w, i) => sum + measure(w.text) + gap(i), 0);
    const pad = (i: number) =>
      events.some((e) => e.anchor === words[i].id && e.effect === "expand")
        ? measure(words[i].text) * 0.09
        : 0;
    const size = Math.min(
      limit,
      (limit * 932) / (natural + words.reduce((n, _, i) => n + pad(i), 0)),
    );
    c.font = font(size);
    const widths = words.map((w) => measure(w.text));
    const total = widths.reduce((sum, w, i) => sum + w + gap(i) + pad(i), 0);
    let left = (1080 - total) / 2;
    return words.map((w, i): Lettering => {
      const width = widths[i],
        x = left + gap(i) + (width + pad(i)) / 2;
      left = x + (width + pad(i)) / 2;
      const m = c.measureText(w.text);
      const energy = k?.energy[w.id] ?? 0,
        duration = w.endMs - w.startMs;
      return {
        ...w,
        phrase,
        row,
        x,
        y,
        width,
        size,
        top: y - m.actualBoundingBoxAscent,
        bottom: y + m.actualBoundingBoxDescent,
        energy,
        attack: Math.round(Math.min(118, 50 + duration * 0.19) * (1 - energy * 0.16)),
        release: Math.round(80 + 65 * energy),
        until,
      };
    });
  }
  const words = phrases.flatMap((q) => {
    let first = q.first;
    const span = t.words.slice(first, q.last + 1);
    c.font = font(66 * scale);
    let ends = q.rows;
    if (ends.length === 1 && span.length > 1 && measure(span.map((w) => w.text).join(" ")) > 1010) {
      const widths = span.map((w) => measure(w.text + " "));
      const total = widths.reduce((a, b) => a + b, 0);
      let best = Infinity,
        part = 0;
      for (let i = 0; i < span.length - 1; i++) {
        part += widths[i];
        const diff = Math.abs(total - 2 * part);
        if (diff < best) {
          ends = [span[i].id, q.last];
          best = diff;
        }
      }
    }
    const next = events.find((e) => e.art === "across" && e.anchor > ends[0] && e.anchor <= q.last);
    return ends.flatMap((last, i) => {
      const y = baseline - (ends.length - 1 - i) * 97 * scale;
      const out = line(
        t.words.slice(first, last + 1),
        i,
        q.index,
        y,
        i === 0 && next ? next.startMs : q.endMs,
        66 * scale,
      );
      first = last + 1;
      return out;
    });
  });
  const extras = k.overlaps.map(([startMs, endMs], i) => {
    const id = t.words.length + i;
    const text = "- " + p.review?.overlaps[i].text;
    const above =
      phrases.some((q) => q.startMs < endMs + 230 && q.endMs > startMs && q.rows.length > 1) ||
      events.some((e) => e.art !== "none" && e.startMs < endMs + 230 && e.endMs > startMs);
    return line(
      [{ id, text, startMs, endMs }],
      -1,
      -1,
      baseline - (above ? 188 : 88) * scale,
      Math.min(endMs + 230, t.durationMs),
      49 * scale,
    )[0];
  });
  return { phrases, events, words, extras };
}
export type Track = ReturnType<typeof typeset>;

export function position(w: Lettering, t: number, e?: Accent): Pose {
  const age = t - w.startMs,
    attack = ease(age / w.attack);
  const sustained =
    e?.art === "wave" && e.anchor === w.id ? Math.max(w.endMs, e.startMs + 425) : w.endMs;
  const heat = 1 - smooth((t - sustained) / w.release);
  const scale = w.size / 66;
  const energy = 0.45 + w.energy * 0.55;
  const active = age >= 0 && t < w.endMs;
  let sx = 1 - (1 - attack) * 0.05 * energy,
    sy = sx;
  let x = w.x,
    y = w.y + scale * ((1 - attack) * 4 * energy - heat * energy * 2);
  if (e) {
    const u = (t - e.startMs) / (e.endMs - e.startMs),
      force = e.intensity / 3;
    const bloom = ease(u * 3.5) * (1 - smooth((u - 0.62) / 0.38)) * force;
    const beat = Math.sin(Math.PI * clamp(u * 1.6)) * force;
    if (e.anchor === w.id) {
      switch (e.effect) {
        case "expand":
          sx += 0.085 * bloom;
          sy += 0.28 * bloom - 0.07 * beat;
          break;
        case "rise":
          y -= 14 * bloom * scale;
          sy += 0.115 * beat;
          break;
        case "compress":
          sy -= 0.28 * bloom;
          sx += 0.045 * bloom;
          y += 4 * scale * bloom;
          break;
        case "drop":
          y +=
            scale *
            force *
            (-18 * (1 - ease(u * 4)) + 8 * Math.sin(Math.PI * clamp((u - 0.11) * 4)));
          sy -= 0.13 * beat;
          break;
        case "travel":
          x -= scale * force * 9 * (1 - ease(u * 3));
          break;
        case "shrink":
          sx -= 0.19 * bloom;
          sy -= 0.19 * bloom;
          break;
        case "pulse":
        case "ripple":
          sx += 0.095 * beat;
          sy += 0.24 * beat;
          break;
      }
    }
    if (e.effect === "echo" && w.id >= e.first && w.id <= e.last) {
      const hop = Math.sin(Math.PI * clamp(age / 260));
      y -= scale * hop * 15 * force;
      sy += hop * 0.17 * force;
    }
    if (e.effect === "ripple" && w.id >= e.first && w.id < e.anchor) {
      const delay = 0.09 + (0.41 * (e.anchor - w.id)) / Math.max(1, e.anchor - e.first);
      const wave = clamp((u - delay) / 0.38);
      y -=
        scale *
        force *
        (Math.sin(Math.PI * 2 * wave) * 15 * (1 - wave) + Math.sin(Math.PI * wave) * 6);
      x -= scale * force * 7 * Math.sin(Math.PI * wave);
    }
  }
  return {
    ...w,
    x,
    y,
    sx,
    sy,
    heat,
    active,
    alpha: 0.68 + 0.32 * attack,
    top: y - (w.y - w.top) * sy,
    bottom: y + (w.bottom - w.y) * sy,
  };
}
export function frame(track: Track, t: number) {
  const phrase = track.phrases.find((q) => q.startMs <= t && t < q.endMs);
  const event = track.events.find((e) => e.startMs <= t && e.endMs > t);
  const visible = phrase ? track.words.slice(phrase.first, phrase.last + 1) : [];
  const poses = [...visible, ...track.extras]
    .filter((w) => w.startMs <= t && t < w.until)
    .map((w) => {
      const pose = position(w, t, event);
      if (w.row < 0 || w.until !== phrase?.endMs) pose.alpha *= smooth((w.until - t) / 110);
      return pose;
    });
  return { poses, event };
}
