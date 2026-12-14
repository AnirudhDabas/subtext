type Pen = CanvasRenderingContext2D;
const ink = "#171620",
  chalk = "#fffaf1",
  gold = "#ffda84";
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export function smooth(x: number) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}
// All poses pivot around the planted foot. Paths are in local drawing units.
export function cast(c: Pen) {
  function mark(d: string, color = chalk, width = 3, fill?: string) {
    const data = d.match(/[MLQCZ]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) ?? [];
    let i = 0;
    const n = () => Number(data[i++]);
    c.beginPath();
    while (i < data.length) {
      switch (data[i++]) {
        case "M":
          c.moveTo(n(), n());
          break;
        case "L":
          c.lineTo(n(), n());
          break;
        case "Q":
          c.quadraticCurveTo(n(), n(), n(), n());
          break;
        case "C":
          c.bezierCurveTo(n(), n(), n(), n(), n(), n());
          break;
        case "Z":
          c.closePath();
          break;
      }
    }
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    c.lineWidth = width + 3;
    c.strokeStyle = ink;
    c.stroke();
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function dot(x: number, y: number, r: number, color = ink) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  function walker(x: number, look: number, lean: number, turn = 1, walk = 0, step = 0) {
    c.save();
    c.translate(x, 105);
    const stride = 8 * Math.sin(walk) * step;
    const lift = 5 * Math.cos(walk) * step;
    for (const side of [-1, 1]) {
      const dx = side * (6 + stride),
        dy = Math.min(0, lift * side);
      mark(
        "M" +
          4 * side +
          " -21 Q" +
          (dx + turn * 4) +
          " -12 " +
          dx +
          " " +
          dy +
          "L" +
          (dx + turn * 5) +
          " " +
          dy,
        chalk,
        4,
      );
    }
    c.translate(0, -18 - Math.abs(stride) * 0.21);
    c.rotate(-lean * 0.18);
    mark(
      "M-8 -25 Q-14 -24 " +
        (-15 - stride * 0.6) +
        " -8 M8 -25 Q14 -23 " +
        (15 + stride * 0.6) +
        " -10",
      chalk,
      4,
    );
    mark("M-9 0 Q-12 -11 -8 -24 Q0 -31 8 -24 Q11 -15 9 0 Z", chalk, 3, ink);
    c.translate(0, -40);
    c.rotate(-look * 0.39 * turn);
    mark("M-15 -1 C-15 -21 14 -21 15 -2 Q17 13 2 14 Q-14 15 -15 -1 Z", chalk, 2.6, chalk);
    mark("M-6 -15 Q-8 -18 -5 -21 M-5 -15 Q-3 -20 1 -19", chalk, 2.6);
    for (const eye of [-1, 1]) dot(5 * turn + eye * 4, -1 - look * 2, 1.95);
    c.fillStyle = ink;
    c.fillRect(5 * turn - 3, 5, 6, 1.8);
    c.restore();
  }
  function broad(x: number, grow: number, breath: number) {
    c.save();
    c.translate(x, 105);
    c.scale(0.8 + 0.2 * grow, 0.82 + 0.18 * grow);
    mark("M-10 -25 L-13 0 L-20 0 M10 -25 L13 0 L19 0", gold, 6);
    c.translate(0, -breath * 2);
    mark(
      "M-17 -65 C-34 -65 -37 -54 -34 -43 Q-40 -34 -33 -24 Q-30 -19 -24 -23 L-19 -47 M17 -65 C33 -65 38 -54 34 -43 Q40 -34 33 -24 Q29 -18 24 -23 L19 -47",
      gold,
      3.4,
      ink,
    );
    mark(
      "M-11 -69 Q-31 -68 -25 -51 L-14 -22 Q0 -20 14 -22 L25 -51 Q31 -68 11 -69 Q0 -54 -11 -69 Z",
      gold,
      3.3,
      ink,
    );
    mark(
      "M-15 -84 Q-15 -101 0 -100 Q16 -100 16 -86 L14 -74 Q11 -68 0 -68 Q-14 -68 -15 -77 Z",
      gold,
      2.8,
      gold,
    );
    dot(-9, -84, 2);
    dot(-1, -84, 2);
    c.fillStyle = ink;
    c.fillRect(-10, -77, 8, 2);
    c.restore();
  }
  return { mark, walker, broad, dot };
}
