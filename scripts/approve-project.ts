import { register } from "../lib/server/registry";
import { args, json, main, metadata, pathFor } from "./media";

main(async () => {
  const source = await metadata(pathFor("video"));
  const p = await register(json(pathFor("project")), source, args.force);
  const events = p.kinetic?.events ?? [];
  console.log(
    "Registered locally.",
    events.length,
    "events,",
    events.filter((e) => e.art !== "none").length,
    "illustrations.",
  );
});
