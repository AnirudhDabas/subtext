import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET(
  _: Request,
  context: { params: Promise<{ name: string; asset: string }> },
) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const { name, asset } = await context.params;
  if (!["story", "concept", "quiet", "stress", "delayed", "silent"].includes(name))
    return new Response(null, { status: 404 });
  if (asset === "manifest.json")
    return Response.json({ video: "clip.mp4", rights: "Original test pattern and tone." });
  if (!["clip.mp4", "project.json"].includes(asset)) return new Response(null, { status: 404 });
  const video = asset === "clip.mp4";
  try {
    const bytes = await readFile(
      join(process.cwd(), "artifacts/fixtures", name + (video ? ".mp4" : ".json")),
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": video ? "video/mp4" : "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
