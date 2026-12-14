import { writeFileSync } from "node:fs";
import { corrected, MODEL } from "../lib/core/transcript";
import { project, verify } from "../lib/core/project";
import { direction, eventParameters, kinetic, pages, proposal, schedule } from "../lib/core/motion";
import { wordEnergy } from "../lib/media/energy";
import { planMotion } from "../lib/server/motion";
import { diskMemo } from "./memo";
import { args, extract, json, main, load, metadata, pathFor, target } from "./media";

main(async () => {
  const video = pathFor("video"),
    out = target(),
    m = await metadata(video),
    p = load(m);
  const key = process.env.COHERE_API_KEY ?? "";
  if (!key && !args.cacheOnly) throw Error("Set COHERE_API_KEY for motion planning.");
  const t = corrected(p.transcript, p.corrections);
  if (!t.words.length || p.provenance !== "cohere") throw Error("Supply a transcribed recording.");
  const d = direction.parse(
    args.review ? json(args.review) : { groups: p.cues.map((q) => [q.lastWord]), overlaps: [] },
  );
  pages(t, d.groups);
  const groups = d.layout ?? d.groups;
  pages(t, groups);
  if (d.overlaps.length !== (p.review?.overlaps.length ?? 0))
    throw Error("Provide reviewed timing for each interruption.");
  const raw = await planMotion(key, t, d.groups, diskMemo(m.sha256, undefined, args.cacheOnly));
  const candidates =
    d.edits?.map(({ source, changes }) => {
      if (!raw[source]) throw Error("Missing original proposal");
      return proposal.parse({ ...raw[source], ...changes });
    }) ?? raw;
  const events = schedule(t, groups, candidates, p.review?.cuts ?? [], !!d.edits).map(
    eventParameters,
  );
  const energy = wordEnergy(extract(video, m.durationMs), [
    ...t.words,
    ...d.overlaps.map(([startMs, endMs]) => ({ startMs, endMs })),
  ]);
  const draft = project(
    m,
    p.transcript,
    p.provenance,
    p.corrections,
    [],
    "ready",
    p.review ? { ...p.review, placements: [] } : undefined,
  );
  draft.kinetic = kinetic.parse({
    version: 2,
    model: MODEL,
    groups,
    energy,
    events,
    overlaps: d.overlaps,
  });
  const checked = verify(draft, m);
  writeFileSync(out, JSON.stringify(checked, null, 2));
  console.log(
    raw.length,
    "proposals,",
    events.length,
    "accepted accents,",
    events.filter((e) => e.art !== "none").length,
    "illustrations",
  );
});
