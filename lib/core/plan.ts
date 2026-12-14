import { safeEnd, type Review } from "./review";
import { z } from "zod";
import schema from "../../spec/annotation-plan.schema.json";
import { lengthOf, type Transcript } from "./transcript";
import { cues, join } from "./cues";
import { parseQuantity } from "./numbers";
const rules = schema.properties.events.items.properties;
const label = z
  .string()
  .max(80)
  .regex(/^[\p{L} -]*$/u)
  .refine((s) => s.trim() === s && lengthOf(s) <= 20);
const proposal = z.strictObject({
  variant: z.enum(rules.variant.enum),
  anchor_first: z.int().nonnegative(),
  anchor_last: z.int(),
  hold_through: z.int(),
  scene_id: z.string().regex(/^[a-z][a-z0-9-]{0,19}$/),
  priority: z.int().min(1).max(3),
  label_a: label,
  label_b: label,
  label_c: label,
  gloss: z
    .string()
    .max(100)
    .regex(/^(?:[a-zA-Z]+(?:[ -][a-zA-Z]+){0,4})?$/)
    .refine((s) => lengthOf(s) <= 32),
});
// A proposed gloss needs either an explicit local explanation or a stable meaning.
const glossary = new Map([
  ["latency", ["delay", "time spent waiting", "response delay"]],
  ["bandwidth", ["data transfer capacity", "transfer capacity"]],
  ["cache", ["temporary storage", "temporary data storage"]],
  ["api", ["application programming interface"]],
  ["cpu", ["central processing unit"]],
  ["hypotenuse", ["longest side of right triangle", "side opposite the right angle"]],
]);
const relations = new Map(
  Object.entries({
    across: /\b(across|opposite|other side)\b/,
    near: /\b(near|next to|beside|close to)\b/,
    approach: /\b(approach(?:ed|ing|es)?|towards?|closer)\b/,
    presence: /\b(presence|aura)\b/,
    exit: /\b(left|exit(?:ed|ing)?|walk(?:ed|ing)? out|went out|leave|leaving)\b/,
    enter: /\b(enter(?:ed|ing)?|walk(?:ed|ing)? in|came in)\b/,
    drop: /\b(fell|drop(?:ped|ping|s)?|fall(?:s|ing)?)\b/,
    rise: /\b(rose|rise|rises|rising|went up)\b/,
    cause: /\b(cause[sd]?|because|leads? to|triggers?|results? in|makes?)\b/,
    sequence: /\b(then|next|after|before|sends?|sent|to|returns?)\b/,
    branch: /\b(or|branches|splits?|either)\b/,
    contrast: /\b(but|versus|unlike|instead|whereas)\b/,
  }),
);
export const concepts = ["cause", "sequence", "branch", "contrast"];
export const maxEvents = (ms: number) => Math.min(10, Math.max(1, Math.ceil(ms / 4000)));
function validateProposal(
  raw: unknown,
  t: Transcript,
  list: ReturnType<typeof cues>,
  review?: Review,
) {
  const parsed = proposal.safeParse(raw);
  if (!parsed.success) return;
  const {
    anchor_first: a,
    anchor_last: b,
    hold_through: h,
    variant: v,
    scene_id: sceneId,
    priority,
    label_a,
    label_b,
    label_c,
    gloss,
  } = parsed.data;
  const w = t.words;
  if (a > b || b - a >= 18 || h < b || h - b > 18 || !w[h]) return;
  const startMs = w[b].startMs;
  if (w[h].endMs - startMs > 3200) return;
  for (let i = a + 1; i <= h; i++)
    if (w[i].startMs - w[i - 1].endMs >= 450 || (i > b && /[.!?]$/.test(w[i - 1].text))) return;
  const source = join(w.slice(a, b + 1)),
    s = source.toLowerCase();
  const labels: [string, string, string] = [label_a, label_b, label_c];
  const concept = concepts.includes(v);
  const contextText = join(w.slice(Math.max(0, a - 22), b + 1))
    .toLowerCase()
    .replace(/\b(felt|feel)\b/g, "feeling");
  const contains = (x: string) =>
    (" " + (concept ? s : contextText).replace(/[^\p{L} -]/gu, " ") + " ").includes(
      " " + x.toLowerCase() + " ",
    );
  if (labels.some((x) => x && !contains(x) && (concept || !["person", "speaker"].includes(x))))
    return;
  if (
    concept &&
    (!label_a ||
      !label_b ||
      new Set(labels.filter(Boolean).map((x) => x.toLowerCase())).size !==
        labels.filter(Boolean).length ||
      (v === "branch" && !label_c))
  )
    return;
  if (concept) {
    const first = s.indexOf(label_a.toLowerCase()),
      second = s.indexOf(label_b.toLowerCase());
    if (v === "cause" && (/\bbecause\b/.test(s) ? first < second : first > second)) return;
    if (v === "sequence" && (/\bafter\b/.test(s) ? first < second : first > second)) return;
  }
  if (v === "definition") {
    const term = s.replace(/[^a-z ]/g, "").trim();
    const meaning = gloss.toLowerCase();
    const context = join(w.slice(b + 1, Math.min(h + 1, b + 12)))
      .toLowerCase()
      .replace(/[^a-z -]/g, "");
    if (
      !glossary.get(term)?.includes(meaning) &&
      !(
        /^(?:means|is|refers to|stands for) /.test(context) &&
        (" " + context + " ").includes(" " + meaning + " ")
      )
    )
      return;
    if (!gloss || b - a > 4 || /\b(he|she|they|you|his|her|their|http|www)\b/i.test(gloss)) return;
  } else if (gloss) return;
  const quantity = parseQuantity(source, v);
  if (quantity) {
    const before = w[a - 1]?.text.toLowerCase() ?? "",
      after = w[b + 1]?.text.toLowerCase() ?? "";
    if (
      /^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|hundred|or|not|minus)$/.test(
        before,
      ) ||
      /^(?:or|\d+|inches|feet|pounds|kg|cm)$/.test(after)
    )
      return;
    if (
      /(?:feet|foot|ft)$/i.test(source) &&
      /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven)\b/.test(after)
    )
      return;
  }
  // Spoken shorthand can support a silhouette but never an inferred unit.
  const shorthand =
    v === "height" &&
    /^(?:five|six|seven|eight|[5-8]) (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|[1-9]|1[01])[,.;]?$/.test(
      s,
    ) &&
    /\b(height|tall|frame|pounds|shoulders)\b/i.test(join(w.slice(Math.max(a - 6, 0), b + 14)));
  if (["height", "weight", "ratio"].includes(v) && !quantity && !shorthand) return;
  const rel = relations.get(v);
  if (rel && (!rel.test(s) || /\b(never|not|no|didn't|won't)\b/.test(s))) return;
  if (
    v === "presence" &&
    (!/\b(felt|feel|sensed?|perceive[ds]?)\b/.test(s) ||
      !/\b(across|away|distance|afar|far)\b/.test(s))
  )
    return;
  const next = list.find((c) => c.firstWord > h);
  const id = [sceneId, a, v].join(":");
  const placement = review?.placements.find((x) => x.id === id);
  if (review && !placement) return;
  const requested = placement?.until;
  if (requested && requested > w[h].endMs + 1200) return;
  const limit = requested
    ? v === "across"
      ? Infinity
      : (w[h + 1]?.startMs ?? Infinity)
    : (next?.startMs ?? Infinity);
  const endMs = safeEnd(
    startMs,
    Math.min(t.durationMs, startMs + 3200, requested ?? w[h].endMs + 200, limit),
    review?.cuts ?? [],
  );
  if (requested && v === "across" && requested > w[h].endMs && requested <= w[h].endMs + 1200) {
    // A reviewed continuation may extend across a short breath within one sentence.
    for (let i = h; i < w.length - 1 && w[i + 1].startMs < requested; i++)
      if (/[.!?]$/.test(w[i].text) || w[i + 1].startMs - w[i].endMs > 500) return;
  }
  if (endMs - startMs < (["exit", "enter", "drop", "rise", "definition"].includes(v) ? 650 : 1250))
    return;
  return {
    id,
    sceneId,
    variant: v,
    anchorFirst: a,
    anchorLast: b,
    holdThrough: h,
    startMs,
    endMs,
    labels,
    gloss,
    priority,
    ...(quantity ? { quantity } : {}),
  };
}
export type Scene = NonNullable<ReturnType<typeof validateProposal>>;
export function compileScenes(t: Transcript, raw: unknown, review?: Review) {
  const { events } = z.strictObject({ events: z.array(z.unknown()).max(20) }).parse(raw);
  const list = cues(t.words, t.durationMs);
  const valid = events
    .map((e) => validateProposal(e, t, list, review))
    .filter((e): e is Scene => !!e);
  if (events.length && !valid.length) throw Error("Invalid plan");
  valid.sort(
    (a, b) =>
      b.priority - a.priority ||
      a.startMs - b.startMs ||
      b.anchorLast - b.anchorFirst - (a.anchorLast - a.anchorFirst) ||
      a.variant.localeCompare(b.variant) ||
      a.id.localeCompare(b.id) ||
      JSON.stringify(a).localeCompare(JSON.stringify(b)),
  );
  const scenes: Scene[] = [];
  for (const e of valid) {
    if (
      scenes.some(
        (x) =>
          Math.abs(x.startMs - e.startMs) < 1500 ||
          (x.endMs > e.startMs && e.endMs > x.startMs) ||
          (x.anchorFirst <= e.anchorLast && e.anchorFirst <= x.anchorLast),
      )
    )
      continue;
    scenes.push(e);
    if (scenes.length === maxEvents(t.durationMs)) break;
  }
  return scenes.sort((a, b) => a.startMs - b.startMs);
}
