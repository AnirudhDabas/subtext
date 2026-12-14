import type { Accent } from "../core/motion";
import { actor, gold, ink, paper, path, stroke } from "./cast";
import { clamp, ease, smooth, type Context, type Pose } from "./letters";
const left = (w: Pose) => w.x - (w.width * w.sx) / 2;
const right = (w: Pose) => w.x + (w.width * w.sx) / 2;
const roof = (w: Pose) => Math.min(w.y - w.size * 0.59, w.top) - 6;

export function interact(c: Context, poses: Pose[], event: Accent, t: number) {
  const { anchor, first, last, art, effect } = event;
  const a = poses.find((p) => p.id === anchor);
  if (!a) return;
  // Avoid drawing over a preceding row or outside the stage on unfamiliar layouts.
  if (art !== "none") {
    const room = art === "link" || poses.every((p) => p.row !== a.row - 1 || p.row < 0);
    const footprint = art === "exit" ? a.width / 2 + (105 * a.size) / 66 : (105 * a.size) / 66;
    if (!room || a.x < footprint || a.x + footprint > 1080) return;
  }
  const line = poses.filter((p) => p.row === a.row && p.id >= first && p.id <= last);
  const head = line[0],
    tail = line[line.length - 1];
  const u = clamp((t - event.startMs) / (event.endMs - event.startMs));
  const scale = a.size / 66;
  c.save();
  c.globalAlpha = ease(u * 7) * smooth((1 - u) * 7);
  c.translate(a.x, roof(a));
  c.scale(scale, scale);
  const l = (left(a) - a.x) / scale,
    r = -l;
  const start = (head.x - a.x) / scale;
  const end = (tail.x - a.x) / scale;
  const rise = ease(u * 4);
  const flourish = Math.sin(Math.PI * clamp(u * 2));
  const inOut = rise * (1 - 0.15 * smooth((u - 0.86) / 0.14));
  const base = (a.y - roof(a)) / scale;
  // Draw the underline on the descent side, including the descender clearance.
  if (effect === "underline") {
    const y = base + 20;
    const to =
      r +
      (art === "link" && end > 0
        ? ((right(tail) - a.x) / scale - r) * ease((t - tail.startMs) / 245)
        : 0);
    const x = l + (to - l) * ease(u * 3.6);
    stroke(c, gold, 4, [l, y], [(x + l) / 2, y - 5, x, y - 1]);
  }
  if (art === "none" && effect === "rise") {
    for (let i = 0; i < 2; i++) {
      const x = r - 17 + i * 14;
      stroke(c, gold, 4, [x, -3], [x + (5 + i * 6) * flourish, -3 - (16 - i * 4) * flourish]);
    }
  }
  switch (art) {
    case "cocktail":
      counter(c, u);
      break;
    case "tray": {
      // The same folded card lands in a tray or lifts out on retrieval.
      const up = effect === "rise";
      const progress = smooth((u - 0.14) / 0.53);
      const lift = up ? progress : 1 - progress;
      const settle = Math.sin(Math.PI * clamp((u - 0.6) * 4));
      c.scale(inOut, inOut);
      c.translate(0, -3 + (up ? 0 : 4 * settle));
      path(c, ink, paper, 4, [-53, -27], [-41, -44], [41, -44], [53, -27], [46, 0], [-46, 0]);
      c.save();
      c.translate(0, -9 - lift * 60);
      c.rotate((up ? 1 : -1) * lift * 0.13);
      path(c, paper, ink, 3, [-25, 0], [-25, -54], [10, -54], [25, -38], [25, 0]);
      stroke(c, ink, 3, [9, -53], [9, -37], [24, -37]);
      for (const y of [-28, -18]) stroke(c, ink, 3, [-14, y], [12, y]);
      c.restore();
      path(
        c,
        ink,
        gold,
        4,
        [-53, -27],
        [-23, -27],
        [-15, -16],
        [15, -16],
        [23, -27],
        [53, -27],
        [46, 0],
        [-46, 0],
      );
      break;
    }
    case "pair": {
      const offset = tail.id === a.id ? 0 : Math.min(120, end);
      actor(c, -15 + 10 * rise, 0, 1.04 * inOut, {
        look: flourish * 0.55,
        reach: smooth((u - 0.24) * 4) * 0.6,
      });
      if (offset)
        actor(c, offset - 10, 0, 1.04 * ease((u - 0.21) * 5), {
          friend: true,
          face: -1,
          reach: Math.sin(Math.PI * clamp((u - 0.28) * 2)) * 0.9,
          lean: 0.14 * flourish,
        });
      break;
    }
    case "walk": {
      const x = l + 18 + (r - l + 22) * smooth(u);
      actor(c, x, 0, 1.22 * inOut, {
        big: true,
        stride: Math.sin(u * 4 * Math.PI),
        lean: 0.06,
        dip: Math.abs(Math.sin(u * 4 * Math.PI)) * 4,
      });
      break;
    }
    case "height": {
      const x = 44,
        h = 130 * ease(u * 2.6);
      actor(c, -17, 0, 1.35 * inOut, { big: true, look: flourish * 0.45 });
      stroke(c, gold, 4, [x - 10, 0], [x + 10, 0], [x, 0], [x, -h], [x - 10, -h], [x + 10, -h]);
      for (let i = 22; i < h - 4; i += 22) stroke(c, gold, 2, [x, -i], [x + 7, -i]);
      break;
    }
    case "measure": {
      const wide = ease((u - 0.09) * 3.7);
      actor(c, 0, 0, 1.31 * inOut, { big: true, flex: wide, look: flourish * 0.6 });
      const edge = r - 4;
      for (const x of [-edge, edge]) {
        stroke(c, gold, 4, [x, 0], [x, -149 * wide]);
        const cap = ease((u - 0.32) * 5);
        if (cap > 0) stroke(c, gold, 4, [x, -149], [x * (1 - cap), -149]);
        if (wide > 0.98)
          stroke(
            c,
            paper,
            4,
            [x - Math.sign(x) * 11, -158],
            [x, -149],
            [x - Math.sign(x) * 11, -140],
          );
      }
      break;
    }
    case "weight": {
      if (effect === "rise") {
        const drive = smooth((u - 0.23) / 0.32);
        const catchBar = Math.sin(Math.PI * clamp((u - 0.49) / 0.28));
        const wobble = Math.sin(Math.PI * 2 * clamp((u - 0.44) / 0.52));
        actor(c, 0, 0, 1.12 * ease(u * 6), {
          dip: 11 * Math.sin(Math.PI * clamp((u - 0.06) / 0.32)) + 4 * catchBar,
          look: 0.55 * drive,
          press: { lift: drive + 0.06 * catchBar, tilt: 0.07 * wobble * (1 - u) * 2 },
        });
        break;
      }
      const hit = Math.sin(Math.PI * clamp((u - 0.15) * 4));
      const y = -24 + 8 * hit;
      path(c, paper, ink, 3, [-52, 0], [-58, y], [58, y], [52, 0]);
      path(c, ink, gold, 3, [-22, -2], [-20, -38, 20, -38, 22, -2]);
      const dial = 1.82 * ease(u * 2.6) - 0.8 + 0.5 * hit;
      path(c, "", paper, 4, [0, -5], [Math.sin(dial) * 15, -5 - 17 * Math.cos(dial)]);
      actor(c, 0, y - 3 - (1 - ease(u * 5)) * 50, 1.18, {
        big: true,
        dip: hit * 11,
        flex: hit * 0.8,
      });
      if (hit > 0)
        for (const d of [-1, 1])
          stroke(c, gold, 4, [d * 60, -19], [d * (60 + hit * 18), -19 - hit * 15]);
      break;
    }
    case "broad": {
      const spread = smooth((u - 0.1) * 3.5) + 0.12 * Math.sin(Math.PI * clamp((u - 0.31) * 5));
      const dip = 8 * Math.sin(Math.PI * clamp(u * 4));
      actor(c, 0, 0, 1.56 * inOut, {
        big: true,
        dip,
        flex: spread,
        reach: 0.2 * spread,
        look: 0.32 * flourish,
      });
      for (const d of [-1, 1]) {
        const x = d * (62 + spread * 22);
        stroke(c, gold, 4, [x, -80], [x + d * 23 * spread, -88]);
        stroke(c, paper, 3, [x, -65], [x + d * 16 * spread, -63]);
      }
      break;
    }
    case "wave": {
      const gust = smooth((u - 0.04) / 0.56);
      const impact = smooth((u - 0.45) * 6) - 0.28 * smooth((u - 0.71) * 6);
      const origin = start - 6;
      actor(
        c,
        origin - 33 * impact,
        -12 * Math.sin(Math.PI * clamp((u - 0.47) * 4)),
        1.17 * ease(u * 6),
        { lean: -0.64 * impact, look: 0.65, reach: impact * 1.18, dip: 6 * impact },
      );
      if (impact > 0.15) {
        for (const i of [-1, 1])
          stroke(c, gold, 4, [origin + 1, -89 + i * 10], [origin + 11 + 15 * impact, -89 + i * 16]);
      }
      c.globalAlpha *= 1 - smooth((u - 0.52) * 5);
      for (let i = 0; i < 3; i++) {
        const x = l + 16 + (origin + 56 - l - 16) * gust + i * 22;
        const h = 22 + 43 * Math.sin(Math.PI * gust) - i * 6;
        stroke(c, i === 1 ? paper : gold, 5, [x, -14 - h], [x - 34, -14, x, base + 6]);
      }
      break;
    }
    case "across": {
      const travel = ease(u * 2.5),
        origin = start + 8,
        target = end;
      const floor = Math.min(...line.map((p) => roof(p))) - roof(a);
      const y = floor / scale;
      actor(c, origin, y, 1.18 * inOut, { big: true, flex: 0.5 });
      if (target > 90)
        actor(c, target, y, 1.03 * ease((u - 0.3) * 6), {
          face: -1,
          lean: -0.22 * flourish,
          look: 0.62,
        });
      const x = origin + 65 + (r - origin + 4) * travel;
      stroke(c, gold, 4, [origin + 60, y - 17], [(origin + x) / 2 + 35, y - 36, x, y - 18]);
      stroke(c, gold, 4, [x - 11, y - 32], [x, y - 18], [x - 16, y - 10]);
      break;
    }
    case "exit": {
      const turn = (u < 0.22 ? -1 : 1) * (1 - 0.31 * Math.sin(Math.PI * clamp((u - 0.14) * 6)));
      const pace = clamp((u - 0.23) / 0.57);
      const door = r + 67,
        x = l + 27 + (door - l + 32) * pace;
      // A continuous line from the final word becomes the door sill.
      stroke(c, paper, 3, [l + 8, 0], [l + 8 + (door - l + 15) * rise, 0]);
      const open = smooth((u - 0.12) * 4) * (1 - smooth((u - 0.75) * 8));
      path(
        c,
        ink,
        paper,
        4,
        [door - 20, 0],
        [door - 20, -113 * rise],
        [door + 32, -113 * rise],
        [door + 32, 0],
      );
      c.save();
      c.beginPath();
      c.rect(-300, -200, door + 322, 206);
      c.clip();
      if (pace < 1)
        actor(c, x, 0, 1.04 * ease(u * 7), {
          face: turn,
          look: 0.52 * (1 - pace),
          stride: Math.sin(pace * 4 * Math.PI),
          dip: 4 * Math.abs(Math.sin(pace * 4 * Math.PI)),
          lean: 0.09 * pace,
        });
      c.restore();
      const dx = door + 32 - 52 * (1 - open);
      path(
        c,
        gold,
        ink,
        3,
        [door + 32, 0],
        [door + 32, -111 * rise],
        [dx, -111 * rise + 9 * open],
        [dx, 0],
      );
      if (open < 0.82 && rise > 0.7) path(c, "", ink, 6, [dx + 9, -50], [dx + 9, -49]);
      break;
    }
    case "press": {
      const push = smooth(u * 4) * (1 - smooth((u - 0.62) * 3));
      for (const d of [-1, 1]) {
        const y = d === 1 ? base + 29 - 10 * push : -18 + 14 * push;
        stroke(c, gold, 5, [l + 16, y], [r - 16, y]);
        stroke(c, paper, 4, [-10, y + d * 14], [0, y + d * 4], [10, y + d * 14]);
      }
      break;
    }
    case "thread": {
      const x = l + (r - l) * ease(u * 1.6);
      stroke(c, gold, 4, [l, -4], [(l + x) / 2, -10, x, -4]);
      c.translate(x, -4);
      c.rotate(0.38 + 0.12 * Math.sin(u * 23));
      path(c, gold, ink, 3, [-8, -17], [-8, -73], [8, -73], [8, -17], [0, 0]);
      path(c, paper, ink, 3, [-8, -17], [8, -17], [0, 0]);
      path(c, paper, ink, 3, [-8, -64], [-8, -76], [8, -76], [8, -64]);
      c.restore();
      return;
    }
    case "link": {
      if (end > 0) {
        const y = base + 18,
          join = r + 8;
        const loop = ease((t - tail.startMs) / 180);
        stroke(
          c,
          gold,
          4,
          [join - 12, y],
          [join + 25 * loop, y - 34 * loop, join - 12 * loop, y + 32 * loop, join + 12, y],
        );
      }
      break;
    }
  }
  c.restore();
}

// A glass skims along the counter, then the liquid catches up with it.
function counter(c: Context, u: number) {
  const open = ease(u * 4);
  const glide = ease((u - 0.05) / 0.55);
  const stop = Math.sin(Math.PI * clamp((u - 0.39) / 0.29));
  const settle = Math.sin(Math.PI * clamp((u - 0.62) / 0.28));
  const tilt = 0.075 * stop - 0.035 * settle;
  const slosh = -5 * (1 - glide) + 7 * stop - 3 * settle;

  // Stagger the bottles behind the moving glass as it clears each position.
  for (const [x, height, delay] of [
    [-73, 84, 0.13],
    [-45, 62, 0.21],
  ]) {
    c.save();
    c.translate(x, -7);
    c.scale(1, ease((u - delay) * 4.5));
    path(
      c,
      ink,
      paper,
      4,
      [-11, 0],
      [-11, -height + 34],
      [-11, -height + 28, -5, -height + 26, -5, -height + 20],
      [-5, -height],
      [5, -height],
      [5, -height + 20],
      [5, -height + 26, 11, -height + 28, 11, -height + 34],
      [11, 0],
    );
    path(c, x === -73 ? gold : paper, "", 0, [-9, -14], [-9, -34], [9, -34], [9, -14]);
    stroke(c, gold, 4, [-6, -height], [6, -height]);
    c.restore();
  }
  stroke(c, paper, 6, [-94, -5], [-94 + 187 * open, -5]);
  stroke(c, gold, 3, [-84, 2], [-84 + 165 * open, 2]);

  c.save();
  c.translate(-63 + 94 * glide + 3 * stop, -9);
  c.scale(ease(u * 7), ease(u * 7));
  stroke(c, paper, 5, [-18, 0], [18, 0]);
  c.rotate(tilt);
  stroke(c, paper, 5, [0, 0], [0, -35]);
  path(c, ink, paper, 5, [-41, -83], [0, -34], [41, -83], [-41, -83]);
  path(
    c,
    gold,
    "",
    0,
    [-25 + slosh * 0.8, -70 + slosh],
    [0, -70 - slosh * 0.55, 25 + slosh * 0.8, -70 - slosh],
    [0, -41],
  );
  // A citrus wheel rides on the rim.
  c.translate(29, -84);
  c.rotate(0.27 * stop - 0.16 * settle);
  c.beginPath();
  c.arc(0, 0, 15, 0, Math.PI * 2);
  c.fillStyle = gold;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.stroke();
  for (let i = 0; i < 6; i++) {
    c.rotate(Math.PI / 3);
    path(c, "", ink, 2, [0, 0], [0, -10]);
  }
  c.restore();
}
