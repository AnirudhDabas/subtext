import { cast, smooth, clamp } from "./actors";
import { concepts, type Scene } from "../core/plan";
type Context = CanvasRenderingContext2D;
const accent = "#ffc88a",
  white = "#fffef8",
  ink = "rgba(10,11,12,.89)";
const ease = (x: number) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
export function illustrate(
  c: Context,
  e: Scene,
  ms: number,
  width: number,
  height: number,
  reduced: boolean,
  established = false,
) {
  const elapsed = ms - e.startMs,
    life = e.endMs - e.startMs;
  const p = reduced ? 0.82 : ease((elapsed - 80) / Math.min(820, life * 0.68));
  c.globalAlpha = reduced ? 1 : Math.min(ease(elapsed / 180), ease((life - elapsed) / 150));
  const v = e.variant;
  const u = reduced ? 0.62 : clamp(elapsed / life);
  c.lineCap = "round";
  c.lineJoin = "round";
  function text(s: string, x: number, y: number, max: number, size: number) {
    c.font = "600 " + size + "px Inter, sans-serif";
    if (c.measureText(s).width > max) return false;
    c.lineWidth = size * 0.25;
    c.strokeStyle = ink;
    c.strokeText(s, x, y);
    c.fillStyle = accent;
    c.fillText(s, x, y);
    return true;
  }
  if (v === "definition") {
    let size = Math.max(12, Math.min(29, height * 0.38, width / 11));
    while (size >= 12 && !text(e.gloss, 0, -Math.min(19, height / 2), width - 6, size))
      size = Math.max(11, Math.floor(size - 0.01));
    return;
  }
  const k = Math.min(width / 240, height / 116);
  c.scale(k, k);
  c.translate(0, -115);
  const { walker, broad, mark, dot } = cast(c);
  const ground = () => mark("M-109 107 Q-28 105 109 107", white, 2.4);
  if (v === "height" && !e.quantity) {
    ground();
    const rise = smooth((u - 0.07) / 0.31);
    broad(48, rise, Math.sin(u * Math.PI));
    walker(-52, smooth((u - 0.18) / 0.22), 0.6 * smooth((u - 0.26) / 0.17));
    return;
  }
  if (v === "weight" && established && e.quantity) {
    ground();
    broad(51, 1, Math.sin(u * Math.PI));
    c.save();
    c.translate(-51, 9 * (1 - smooth(u / 0.23)));
    mark("M-17 34 C-18 6 18 6 17 34", white, 5);
    mark(
      "M-37 35 L37 35 Q43 35 44 43 L52 88 Q52 96 43 96 L-43 96 Q-52 96 -52 88 L-44 43 Q-43 35 -37 35Z",
      white,
      3.5,
      ink,
    );
    if (26 * k >= 12) text(e.quantity.sourceLabel.replace(/ pounds?$/i, " lb"), 0, 65, 94, 26);
    c.restore();
    return;
  }
  if (v === "exit" || v === "enter") {
    const phase = v === "exit" ? u : 1 - u;
    const open = 1 - smooth((phase - 0.71) / 0.17);
    const travel = smooth((phase - 0.17) / 0.58);
    const turn = 1 - 2 * smooth((phase - 0.09) / 0.1);
    mark("M-105 107 L83 107", white, 2.6);
    mark("M-93 105 L-93 11 L-37 11 L-37 105", accent, 4, ink);
    c.save();
    c.beginPath();
    c.rect(-91, 0, 213, 109);
    c.clip();
    walker(
      36 - 154 * travel,
      (1 - smooth(phase / 0.2)) * 0.9,
      0,
      turn,
      travel * 4 * Math.PI,
      Math.sin(Math.PI * travel),
    );
    c.restore();
    const edge = -38 - 67 * open;
    mark(
      "M-93 12 L" + edge + " " + (12 + 12 * open) + " L" + edge + " 105 L-93 105 Z",
      accent,
      3.5,
      ink,
    );
    if (open < 0.85) dot(edge - 9, 63, 3.2, accent);
    if (phase > 0.86 && phase < 0.96 && !reduced) {
      mark("M-26 22 L-19 17 M-25 31 L-15 31", white, 2.8);
    }
    return;
  }
  if ((v === "across" && established) || v === "presence") {
    ground();
    broad(68, 1, Math.sin(u * Math.PI));
    const step = smooth((u - 0.48) / 0.2);
    walker(-67 - 19 * step, 0.7, step - 0.4 * smooth((u - 0.67) / 0.2), 1, step * Math.PI, step);
    for (let i = 0; i < 3; i++) {
      const wave = clamp((u - 0.07 - i * 0.078) / 0.57);
      c.save();
      c.globalAlpha *= smooth(wave * 5) * (1 - smooth((wave - 0.72) / 0.28));
      c.translate(24 - 88 * wave, 50);
      mark("M0 -16 Q-13 0 0 16", accent, 3.4);
      c.restore();
    }
    return;
  }
  const line = (points: number[], color = white, size = 5) => {
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    stroke(color, size);
  };
  function stroke(color: string, size: number) {
    c.lineWidth = size + 5;
    c.strokeStyle = ink;
    c.stroke();
    c.lineWidth = size;
    c.strokeStyle = color;
    c.stroke();
  }
  function circle(x: number, y: number, r: number, color = white) {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = ink;
    c.fill();
    stroke(color, 4);
  }
  function actor(x: number, y: number, b: boolean, step = 0) {
    const col = b ? accent : white;
    circle(x, y - 75, 11, col);
    line([x, y - 61, x, y - 29], col, 6);
    line(
      [x - 12 - step, y - 33, x - 9, y - 51, x, y - 55, x + 10, y - 50, x + 14 + step, y - 35],
      col,
      4,
    );
    line([x - 10 + step, y, x, y - 29, x + 11 - step, y], col, 6);
  }
  function arrow(x: number, y: number, u: number, f: number) {
    const target = x + (u - x) * f;
    line([x, y, target, y], accent, 4);
    if (f > 0.4) line([target - 7, y - 6, target, y, target - 7, y + 6], accent, 4);
  }
  if (concepts.includes(v)) {
    const labels = e.labels.filter(Boolean),
      size = Math.max(21, 12 / k);
    c.font = "600 " + size + "px Inter, sans-serif";
    if (labels.some((s) => c.measureText(s).width > (labels.length === 3 ? 65 : 94)) || size > 33)
      return;
    if (v === "branch") {
      text(labels[0], -70, 56, 75, size);
      for (const i of [-1, 1]) {
        line([-26, 56, 10 * p, 56 + i * 28 * p, 32 * p, 56 + i * 28 * p], accent, 4);
        text(labels[i < 0 ? 1 : 2], 76, 56 + i * 28, 75, size);
      }
    } else {
      const d = labels.length === 2 ? 144 : 80;
      labels.forEach((s, i) => {
        const x = (i - (labels.length - 1) / 2) * d;
        circle(x, 38, 9, i ? accent : white);
        text(s, x, 80, labels.length === 2 ? 94 : 65, size);
        if (i && v !== "contrast")
          arrow(x - d + 17, 38, x - 18, Math.min(1, Math.max(0, p * (labels.length - 1) - i + 1)));
      });
      if (v === "contrast") line([6, 18, -6, 94], accent, 4);
    }
  } else if (e.quantity) {
    if (v === "height") {
      actor(-49, 104, true);
      line([-83, 103, -83, 103 - 94 * p]);
      for (let i = 0; i <= 6 * p; i++)
        line([-83, 103 - 15 * i, -83 + (i % 2 ? 8 : 15), 103 - 15 * i], white, 3);
    } else if (v === "weight") {
      circle(-59, 31 - 6 * p, 12, accent);
      line(
        [-86, 88 - 6 * p, -77, 44 - 6 * p, -41, 44 - 6 * p, -32, 88 - 6 * p, -86, 88 - 6 * p],
        accent,
        6,
      );
    } else {
      const r = e.quantity.value;
      line([-80, 96, -80, 96 - (75 * p) / Math.max(1, r)], white, 13);
      line([-52, 96, -52, 96 - 75 * p * Math.min(1, r)], accent, 13);
    }
    const size = Math.max(26, 12 / k);
    if (size <= 42 && !text(e.quantity.sourceLabel, 42, 58, 140, size))
      text(e.quantity.displayLabel, 42, 58, 140, size);
  } else if (v === "drop" || v === "rise") {
    const y = 23 + 64 * (v === "drop" ? p : 1 - p);
    line([0, v === "drop" ? 14 : 97, 0, y], white, 3);
    circle(0, y, 13, accent);
    line([-43, 106, 43, 106]);
  } else {
    const x = v === "near" ? -1 : v === "approach" ? -81 + 84 * p : -81;
    line([-105, 105, 105, 105], white, 3);
    actor(x, 101, false);
    actor(v === "near" ? 58 : 81, 101, true);
    if (v === "across") line([-47, 63, 47, 63], accent, 3);
  }
}
