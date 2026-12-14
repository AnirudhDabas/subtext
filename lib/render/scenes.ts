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
) {
  const elapsed = ms - e.startMs,
    life = e.endMs - e.startMs;
  const p = reduced ? 0.82 : ease((elapsed - 80) / Math.min(820, life * 0.68));
  c.globalAlpha = reduced ? 1 : Math.min(ease(elapsed / 180), ease((life - elapsed) / 150));
  const v = e.variant;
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
  } else if (v === "exit" || v === "enter") {
    const x = v === "exit" ? 66 : -66;
    line([x - 23, 103, x - 23, 13, x + 23, 13, x + 23, 103], accent);
    line([x - 23, 13, x - 41, 22, x - 41, 104, x - 23, 103], accent, 4);
    actor(-65 + 130 * p, 104, false, 7 * Math.sin(p * 4 * Math.PI));
  } else {
    const x = v === "near" ? -1 : v === "approach" ? -81 + 84 * p : -81;
    line([-105, 105, 105, 105], white, 3);
    actor(x, 101, false);
    actor(v === "near" ? 58 : 81, 101, true);
    if (v === "presence")
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(64, 56, 28 + 19 * i + 28 * p, 2.72, 3.56);
        stroke(accent, 4);
      }
    if (v === "across") line([-47, 63, 47, 63], accent, 3);
  }
}
