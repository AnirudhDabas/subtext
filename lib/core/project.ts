import { kinetic, checkMotion } from "./motion";
import { reviewSchema, reviewedCues, type Review } from "./review";
import { z } from "zod";
import {
  corrected,
  media,
  patches,
  transcript,
  MODEL,
  type Media,
  type Transcript,
  type Fixes,
} from "./transcript";
import { cues } from "./cues";
import { compileScenes, type Scene } from "./plan";
export type Mode = "off" | "standard" | "enhanced";
const envelope = z.strictObject({
  version: z.literal([1, 2]),
  rendererVersion: z.literal([1, 2]),
  plannerVersion: z.literal([1, 2]),
  provenance: z.enum(["cohere", "synthetic-fixture"]),
  media,
  transcript,
  corrections: patches,
  review: reviewSchema.optional(),
  kinetic: kinetic.optional(),
  cues: z.array(z.unknown()).max(900),
  scenes: z.array(z.unknown()).max(10),
  enhancement: z.strictObject({
    status: z.enum(["ready", "not-run", "unavailable"]),
    model: z.literal(MODEL).optional(),
  }),
});
export type Project = Omit<z.infer<typeof envelope>, "scenes" | "cues"> & {
  scenes: Scene[];
  cues: ReturnType<typeof cues>;
};
export function project(
  m: Media,
  t: Transcript,
  provenance: Project["provenance"],
  fixes: Fixes = [],
  scenes: Scene[] = [],
  status: Project["enhancement"]["status"] = "not-run",
  review?: Review,
): Project {
  if (t.durationMs !== m.durationMs) throw Error("Timing mismatch");
  return {
    version: 1,
    rendererVersion: 1,
    plannerVersion: 1,
    provenance,
    media: m,
    transcript: t,
    corrections: fixes,
    ...(review ? { review } : {}),
    cues: review
      ? reviewedCues(corrected(t, fixes), review)
      : cues(corrected(t, fixes).words, m.durationMs),
    scenes,
    enhancement: status === "ready" ? { status, model: MODEL } : { status },
  };
}
function matches(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([k, v]) => Object.hasOwn(b, k) && matches(v, Reflect.get(b, k)))
  );
}
export class ProjectError extends Error {}

export function verify(input: unknown, m: Media): Project {
  try {
    return reconstruct(input, m);
  } catch (err) {
    if (err instanceof ProjectError) throw err;
    throw new ProjectError("Invalid project. Choose a complete Subtext project JSON.");
  }
}

function reconstruct(input: unknown, m: Media) {
  const versions = z
    .object({
      version: z.int(),
      rendererVersion: z.int(),
      plannerVersion: z.int(),
      kinetic: z.object({ version: z.int() }).optional(),
    })
    .parse(input);
  const { version, rendererVersion, plannerVersion, kinetic: motion } = versions;
  if (
    (version !== 1 && version !== 2) ||
    rendererVersion !== version ||
    plannerVersion !== version ||
    (motion && motion.version !== 2) ||
    (version === 2 && !motion)
  )
    throw new ProjectError(
      "Unsupported project or renderer version. Use the matching Subtext release.",
    );
  const p = envelope.parse(input);
  if (!matches(p.media, m))
    throw new ProjectError(
      "Different video. Open the exact original file used to save this project.",
    );
  const t = corrected(p.transcript, p.corrections);
  const events = p.scenes.map((raw) => {
    const e = raw as Scene;
    return {
      variant: e.variant,
      anchor_first: e.anchorFirst,
      anchor_last: e.anchorLast,
      hold_through: e.holdThrough,
      scene_id: e.sceneId,
      priority: e.priority,
      label_a: e.labels[0],
      label_b: e.labels[1],
      label_c: e.labels[2],
      gloss: e.gloss,
    };
  });
  const scenes = p.enhancement.status === "ready" ? compileScenes(t, { events }, p.review) : [];
  if (
    p.review &&
    (p.review.sha256 !== m.sha256 ||
      p.review.placements.length !== scenes.length ||
      scenes.some((s) => !p.review?.placements.some((x) => x.id === s.id)))
  )
    throw Error("Mismatched review");
  const rebuilt = project(
    m,
    p.transcript,
    p.provenance,
    p.corrections,
    scenes,
    p.enhancement.status,
    p.review,
  );
  if (p.kinetic) {
    if (p.enhancement.status !== "ready" || scenes.length)
      throw Error("Incompatible motion project");
    checkMotion(t, p.kinetic, p.review);
    rebuilt.kinetic = p.kinetic;
    // Early kinetic projects used the legacy container. Only the nested motion track was versioned.
    rebuilt.version = rebuilt.plannerVersion = rebuilt.rendererVersion = p.version;
  }
  if (!matches(rebuilt, p)) throw Error("Invalid project");
  if (p.kinetic) rebuilt.version = rebuilt.plannerVersion = rebuilt.rendererVersion = 2;
  return rebuilt;
}
