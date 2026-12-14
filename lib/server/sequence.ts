import {
  eventParameters,
  pages,
  schedule,
  type MotionIntensity,
  type Proposal,
} from "../core/motion";
import type { Transcript } from "../core/transcript";

// A beat binds a typographic gesture to a compatible prop and a preferred reading time.
// These identifiers describe motion, never words to search for in a transcript.
export const beats = {
  ask: ["rise", "none", 540],
  grow: ["expand", "none", 740],
  diminish: ["shrink", "none", 650],
  squeeze: ["compress", "none", 560],
  move: ["travel", "none", 520],
  stress: ["pulse", "none", 450],
  repeat: ["echo", "none", 760],
  define: ["underline", "none", 820],
  propagate: ["ripple", "none", 760],
  fall: ["drop", "none", 560],
  connect: ["underline", "link", 1200],
  store: ["drop", "tray", 990],
  retrieve: ["rise", "tray", 990],
  write: ["travel", "thread", 1100],
  serve: ["travel", "cocktail", 900],
  pressure: ["compress", "press", 880],
  companions: ["travel", "pair", 1200],
  depart: ["travel", "exit", 1150],
  stride: ["travel", "walk", 960],
  training: ["rise", "weight", 900],
  stature: ["rise", "height", 1100],
  breadth: ["expand", "measure", 1400],
  weigh: ["drop", "weight", 1160],
  build: ["expand", "broad", 1250],
  impact: ["ripple", "wave", 940],
  distance: ["travel", "across", 1300],
} as const satisfies Record<string, [Proposal["effect"], Proposal["art"], number]>;

// Some action proposals point at the onset of a clause, on a short pickup syllable.
// Find a stressed landing inside that action. Never retime names, measurements or reviewed tracks.
function landActions(t: Transcript, raw: Proposal[]) {
  return raw.map((e, index) => {
    const start = t.words[e.anchor];
    const duration = start.endMs - start.startMs;
    if (!["exit", "across", "walk", "thread", "wave"].includes(e.art) || duration > 160) return e;
    const stop = Math.min(e.anchor + 5, raw[index + 1]?.anchor ?? t.words.length);
    let anchor = e.anchor;
    let longest = Math.max(200, duration * 1.5);
    for (let i = e.anchor + 1; i < stop; i++) {
      const prev = t.words[i - 1],
        word = t.words[i];
      if (
        word.startMs - start.startMs > 800 ||
        word.startMs - prev.endMs >= 220 ||
        /[.?!;:]$/.test(prev.text)
      )
        break;
      if (word.endMs - word.startMs >= longest && word.text.length >= 3) {
        anchor = i;
        longest = word.endMs - word.startMs;
      }
    }
    return { ...e, anchor };
  });
}

function separate(t: Transcript, raw: Proposal[], level: MotionIntensity) {
  const out: Proposal[] = [];
  for (const e of raw) {
    const last = out.at(-1);
    if (last) {
      const gap = t.words[e.anchor].startMs - t.words[last.anchor].startMs;
      // Leave room for the previous action to resolve. Collapse dense runs of identical gestures.
      if (gap < (level === "subtle" ? 1250 : last.art === "none" ? 300 : 460)) continue;
      if (last.art === e.art && last.effect === e.effect && gap < 1900) continue;
    }
    out.push({ ...e, intensity: level === "subtle" ? 1 : e.intensity });
  }
  if (out.length <= 40) return out;
  // Keep salient beats across the full recording when the model exceeds the event budget.
  return out
    .sort((a, b) => b.intensity - a.intensity)
    .slice(0, 40)
    .sort((a, b) => a.anchor - b.anchor);
}

// Find a global partition instead of clipping each proposal at a pre-existing Standard cue.
// Prefer short, single-row clauses. Allow a second row for speech continuing under a drawing.
function partition(t: Transcript, events: Proposal[]) {
  const { words: w } = t;
  const costs = new Array<number>(w.length + 1).fill(Infinity);
  costs[w.length] = 0;
  const choice: number[][] = [];
  for (let i = w.length - 1; i >= 0; i--) {
    let length = 0;
    for (let j = i; j < Math.min(w.length, i + 10); j++) {
      const a = w[j],
        next = w[j + 1];
      if (j > i && a.startMs - w[j - 1].endMs >= 450) break;
      length += a.text.length + Number(j !== i);
      if (next?.startMs === a.startMs) continue;
      const end = Math.min(a.endMs + 800, next?.startMs ?? t.durationMs);
      const ms = end - w[i].startMs;
      if (ms > 3100 && j > i) break;
      if (length > 54 && j > i) break;
      const inside = events.filter((e) => e.anchor >= i && e.anchor <= j);
      const boundary = !next || /[.?!]$/.test(a.text) || next.startMs - a.endMs >= 320;
      let cost =
        costs[j + 1] +
        (j === i && !/[.?!]$/.test(w[i - 1]?.text ?? "") ? 4 : 0) +
        3 +
        Math.abs(ms - 1500) / 650 +
        Math.max(0, 760 - ms) / 95;
      if (boundary) cost -= 3;
      else if (/[,;:]$/.test(a.text) || next.startMs - a.endMs >= 160) cost -= 1.4;
      for (const e of inside) {
        const hold = Math.min(e.holdMs, e.art === "none" ? 380 : 840);
        cost += Math.max(0, hold - (end - w[e.anchor].startMs)) / (e.art === "none" ? 95 : 48);
        if ((e.art === "wave" || e.art === "across") && e.anchor === i) cost += 6;
        if (e.art === "exit" && e.anchor === j && length > 23) cost += 8;
        if (["pair", "link", "across"].includes(e.art) && e.anchor === j) cost += 6;
      }
      // Explicit breaks reserve the top row and keep neighboring words with their anchor.
      for (let split = j; split >= i; split--) {
        const top = w
          .slice(i, split + 1)
          .map((x) => x.text)
          .join(" ").length;
        const bottom = split === j ? 0 : length - top - 1;
        const overflow = Math.max(0, top - 27) + Math.max(0, bottom - 27);
        let score = cost + overflow * 0.9 + (bottom ? 3.8 + Math.abs(top - bottom) * 0.12 : 0);
        if (
          inside.some(
            (e) =>
              e.art !== "none" &&
              (e.anchor > split ||
                (["pair", "link", "across"].includes(e.art) && e.anchor === split)),
          )
        )
          score += 18;
        if (score < costs[i]) {
          choice[i] = bottom ? [split, j] : [j];
          costs[i] = score;
        }
      }
      if (boundary && (ms > 900 || !next || next.startMs - a.endMs >= 320)) break;
    }
  }
  const groups: number[][] = [];
  for (let i = 0; i < w.length; ) {
    const rows = choice[i];
    if (!rows) throw Error("No valid caption partition.");
    groups.push(rows);
    i = rows[rows.length - 1] + 1;
  }
  return groups;
}

export function sequence(t: Transcript, raw: Proposal[], level: MotionIntensity) {
  const selected = separate(t, landActions(t, raw), level);
  const groups = partition(t, selected);
  const list = pages(t, groups);
  const planned = selected.map((e, i): Proposal => {
    const page = list.find((p) => p.first <= e.anchor && e.anchor <= p.last);
    if (!page) throw Error("Missing anchor");
    const start = t.words[e.anchor].startMs,
      next = selected[i + 1];
    const end = Math.min(page.endMs, next ? t.words[next.anchor].startMs : Infinity);
    const holdMs = Math.min(e.holdMs, end - start);
    const first = Math.max(page.first, e.anchor - 4);
    const last = Math.min(page.last, e.anchor + (e.art === "link" || e.art === "pair" ? 1 : 3));
    const tail = t.words[e.anchor + 1];
    // Multi-part drawings need a visible second word. Fall back to the gesture alone.
    const joined = ["pair", "link", "across"].includes(e.art);
    const room =
      e.anchor <= page.rows[0] &&
      (!joined || (e.anchor < page.rows[0] && tail.startMs - start + 170 <= holdMs)) &&
      (e.art !== "wave" || first < e.anchor);
    const art = room && holdMs >= (e.art === "exit" ? 740 : 480) ? e.art : "none";
    return { ...e, first, last, art, holdMs: Math.max(100, holdMs) };
  });
  const events = schedule(t, groups, planned, [], false).map(eventParameters);
  return { groups, events };
}
