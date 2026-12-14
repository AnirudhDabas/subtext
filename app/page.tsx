import { existsSync } from "node:fs";
import Workspace from "./Workspace";
import { configuration } from "../lib/server/config";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ fixture?: string }>;
}) {
  const { fixture } = await searchParams;
  const test =
    process.env.NODE_ENV === "development" &&
    typeof fixture === "string" &&
    /^(story|concept|quiet|stress|delayed|silent)$/.test(fixture);
  const demo = test
    ? "/fixture/" + fixture + "/"
    : existsSync("public/demo/manifest.json")
      ? "/demo/"
      : "";
  return <Workspace live={!test && !!configuration()} demo={demo} />;
}
