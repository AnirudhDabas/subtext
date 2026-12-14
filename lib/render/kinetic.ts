import type { Project } from "../core/project";
import { interact } from "./interactions";
import { font, frame, typeset, type Context, type Track } from "./letters";

const tracks = new WeakMap<Context, { p: Project; track: Track }>();
export function clearTrack(c: Context) {
  tracks.delete(c);
}
export function drawKinetic(c: Context, p: Project, t: number, w: number, h: number) {
  let item = tracks.get(c);
  c.save();
  if (!item || item.p !== p) {
    item = { p, track: typeset(c, p) };
    tracks.set(c, item);
  }
  const { poses, event } = frame(item.track, t);
  const scale = w / 1080,
    height = h / scale;
  c.scale(scale, scale);
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.lineJoin = "round";
  c.lineCap = "round";
  const shade = c.createLinearGradient(0, height - Math.min(470, height * 0.5), 0, height);
  shade.addColorStop(0, "rgba(9,7,18,0)");
  shade.addColorStop(0.76, "rgba(9,7,18,.36)");
  shade.addColorStop(1, "rgba(9,7,18,.28)");
  c.fillStyle = shade;
  c.fillRect(0, 0, 1080, height);
  if (event) interact(c, poses, event, t);
  for (const a of poses) {
    c.save();
    c.globalAlpha = a.alpha;
    c.translate(a.x, a.y);
    c.scale(a.sx, a.sy);
    c.font = font(a.size);
    c.lineWidth = a.size * 0.082;
    c.strokeStyle = "rgba(15,12,20,.86)";
    c.shadowColor = "rgba(0,0,0,.8)";
    c.shadowBlur = 8 * scale;
    c.shadowOffsetY = 4 * scale;
    c.strokeText(a.text, 0, 0);
    c.shadowColor = "transparent";
    c.fillStyle =
      "rgb(255," + Math.round(253 - 36 * a.heat) + "," + Math.round(245 - 171 * a.heat) + ")";
    c.fillText(a.text, 0, 0);
    c.restore();
  }
  c.restore();
}
