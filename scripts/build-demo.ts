import { copyFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { args, load, main, metadata, pathFor } from "./media";
main(async () => {
  const rights = args.rights?.trim();
  if (!rights || rights.length > 500)
    throw Error("Provide --rights with source attribution and permission (up to 500 characters).");
  const path = pathFor("video"),
    m = await metadata(path),
    p = load(m);
  if (p.provenance !== "cohere")
    throw Error("Synthetic fixtures are for tests only. Use a reviewed Cohere project.");
  const root = "public/demo/",
    video = /\.webm$/i.test(path) ? "clip.webm" : "clip.mp4";
  if (existsSync(root) && !args.force)
    throw Error("Demo directory exists. Use --force to replace the demo.");
  mkdirSync(root, { recursive: true });
  copyFileSync(path, root + video);
  writeFileSync(root + "project.json", JSON.stringify(p));
  writeFileSync(
    root + "manifest.json",
    JSON.stringify({ rights, video, ...m, corrections: p.corrections.length }),
  );
  console.log("Local demo ready. Review public/demo before sharing.");
});
