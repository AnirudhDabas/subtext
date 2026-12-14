import type { Context } from "./letters";

export const ink = "#191724",
  paper = "#fff9e9",
  gold = "#ffda52";
// Points, quadratic curves and cubic curves in a local coordinate system at the feet.
type Segment =
  | [number, number]
  | [number, number, number, number]
  | [number, number, number, number, number, number];
export function path(
  c: Context,
  fill: string,
  stroke: string,
  width: number,
  start: [number, number],
  ...parts: Segment[]
) {
  c.beginPath();
  c.moveTo(...start);
  for (const a of parts) {
    if (a.length === 2) c.lineTo(...a);
    else if (a.length === 4) c.quadraticCurveTo(...a);
    else c.bezierCurveTo(...a);
  }
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (width) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function oval(c: Context, x: number, y: number, rx: number, ry: number, color: string, edge = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  if (edge) {
    c.lineWidth = edge;
    c.strokeStyle = ink;
    c.stroke();
  }
}
export function stroke(
  c: Context,
  color: string,
  width: number,
  start: [number, number],
  ...parts: Segment[]
) {
  path(c, "", ink, width + 4, start, ...parts);
  path(c, "", color, width, start, ...parts);
}

type Acting = {
  big?: boolean;
  friend?: boolean;
  face?: number;
  stride?: number;
  lean?: number;
  look?: number;
  flex?: number;
  reach?: number;
  dip?: number;
  press?: { lift: number; tilt: number };
};
export function actor(c: Context, x: number, y: number, size: number, pose: Acting = {}) {
  const {
    big = false,
    friend = false,
    face = 1,
    stride = 0,
    lean = 0,
    look = 0,
    flex = 0,
    reach = 0,
    dip = 0,
    press,
  } = pose;
  c.save();
  c.translate(x, y);
  c.scale(size * face, size);
  const stance = big ? 16 : 8;
  for (const side of [-1, 1]) {
    const foot = (stance + stride * 16) * side;
    const lift = Math.max(0, side * stride) * -5;
    stroke(
      c,
      paper,
      big ? 10 : 7,
      [side * stance * 0.6, -28 + dip],
      [side * stance + 5, -15 + dip, foot, -5 + lift],
    );
    path(
      c,
      side === 1 ? gold : paper,
      ink,
      3,
      [foot - 6, lift],
      [foot - 8, -9 + lift, foot + 1, -9 + lift],
      [foot + 12, -8 + lift, foot + 12, lift],
    );
  }
  c.translate(0, -24 + dip);
  c.rotate(lean);
  // Shorts, then a loose vest. The larger figure has a wide dropped shoulder.
  path(
    c,
    ink,
    paper,
    2.5,
    [-stance - 3, -10],
    [stance + 3, -10],
    [stance + 6, 4],
    [3, 5],
    [0, 1],
    [-3, 5],
    [-stance - 6, 4],
  );
  const shoulder = big ? 28 + flex * 11 : 12;
  // The bar passes behind the head. Hand positions share the bar's angle.
  const barY = press ? -34 - 54 * press.lift : 0;
  if (press) {
    c.save();
    c.translate(0, barY);
    c.rotate(press.tilt);
    stroke(c, paper, 6, [-79, 0], [79, 0]);
    for (const side of [-1, 1]) {
      for (const [offset, height, color] of [
        [54, 21, gold],
        [67, 14, paper],
      ] as const) {
        c.beginPath();
        c.roundRect(side * offset - 6, -height, 12, 2 * height, 4);
        c.fillStyle = color;
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = 3;
        c.stroke();
      }
    }
    c.restore();
  }
  for (const side of [-1, 1]) {
    if (press) {
      const grip = side * 36;
      const x = grip * Math.cos(press.tilt);
      const y = barY + grip * Math.sin(press.tilt);
      stroke(
        c,
        paper,
        8,
        [side * 9, -26],
        [side * (39 - 15 * press.lift), -12 - 44 * press.lift],
        [x, y],
      );
      oval(c, x, y, 6, 7, paper, 3);
      continue;
    }
    const arm = reach * (side === 1 ? 1 : 0.42);
    const ax = side * (shoulder + 4 + arm * 10 - stride * 10),
      ay = -2 - arm * 32;
    stroke(
      c,
      paper,
      big ? 13 : 7,
      [side * (shoulder - 3), -25],
      [side * (shoulder + 10), -21, ax, ay],
    );
    oval(c, ax, ay, big ? 7 : 5, big ? 8 : 5, paper, 3);
  }
  path(
    c,
    big ? gold : friend ? ink : paper,
    friend ? paper : ink,
    3,
    [-stance - 6, -4],
    [-shoulder, -16],
    [-shoulder - 9, -31, -13, -36, -7, -36],
    [6, -36],
    [shoulder + 9, -31, shoulder, -16],
    [stance + 6, -4],
    [0, 0, -stance - 6, -4],
  );
  if (big) path(c, "", ink, 3, [-19, -23], [-10, -19, -1, -22], [7, -19, 17, -23]);
  else path(c, "", friend ? paper : ink, 2, [-8, -9], [-4, -7, 3, -8]);
  c.translate(big ? 3 : 1, big ? -49 : -50);
  c.rotate(-look * 0.44 - lean * 0.24);
  // Scarf tails follow the direction change a beat after the head.
  if (!big && !friend)
    path(
      c,
      gold,
      ink,
      3,
      [-6, 12],
      [-24, 11, -35, 5 + stride * 6],
      [-31, 13],
      [-37, 17 + stride * 4],
      [-19, 21, -6, 17],
    );
  path(
    c,
    paper,
    ink,
    3.6,
    [-15, 1],
    [-19, -18, -5, -21, 10, -18],
    [20, -17, 19, -8, 19, -2],
    [25, 2, 19, 4],
    [19, 16, 9, 17, 0, 16],
    [-14, 15, -15, 1],
  );
  if (big) {
    path(
      c,
      ink,
      paper,
      2,
      [-17, 1],
      [-20, -21, -14, -23, -5, -23],
      [14, -23],
      [20, -22, 19, -12],
      [-9, -13],
      [-11, 0],
    );
  } else if (friend) {
    path(c, gold, ink, 3, [-19, -4], [-20, -30, 18, -31, 19, -8], [28, -5], [14, -3, -19, -4]);
  } else {
    path(
      c,
      ink,
      paper,
      2.5,
      [-16, 1],
      [-28, -6, -18, -21, -8, -20],
      [-11, -27],
      [-2, -26, 2, -22],
      [14, -29, 24, -18, 20, -12],
      [13, -7, 0, -9],
      [-4, -5, -11, -5],
      [-11, 2],
    );
  }
  oval(c, -13, 2, 4, 5, paper);
  oval(c, 4, -1 - look * 3, 2.15, 3.65, ink);
  oval(c, 14, -1 - look * 3, 2, 3.5, ink);
  if (reach > 0.72 && !friend) oval(c, 10, 9, 3.5, 3.5, ink);
  else path(c, "", ink, 2.4, [7, 9], [11, friend ? 13 : 9, 14, 8]);
  if (!big && !friend)
    path(c, gold, ink, 2.8, [-13, 13], [-4, 16, 9, 14], [8, 20], [-6, 23, -13, 18]);
  c.restore();
}
