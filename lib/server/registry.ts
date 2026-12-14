import { link, mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { verify, ProjectError } from "../core/project";
import { media, type Media } from "../core/transcript";
import { read } from "./http";

const root = join(process.cwd(), "media-private", "projects");
const limit = 512 * 1024;
function approved(input: unknown, source: Media) {
  const p = verify(input, source);
  if (!p.kinetic || p.version !== 2 || p.rendererVersion !== 2)
    throw new ProjectError("Approval requires a complete V2 motion project.");
  return p;
}

// Each entry is a complete, portable project. Only the offline CLI can publish a replacement.
export async function register(input: unknown, source: Media, replace = false, directory = root) {
  const p = approved(input, media.parse(source));
  const contents = JSON.stringify(p);
  if (Buffer.byteLength(contents) > limit)
    throw new ProjectError("Approved project exceeds 512 KiB.");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const path = join(directory, p.media.sha256 + ".json");
  const temp = join(directory, randomUUID() + ".tmp");
  await writeFile(temp, contents, { mode: 0o600, flag: "wx" });
  try {
    if (replace) await rename(temp, path);
    else await link(temp, path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST")
      throw new ProjectError("Already registered. Use --force to replace this approval.");
    throw err;
  } finally {
    await unlink(temp).catch(() => {});
  }
  return p;
}

export async function lookup(request: Request, directory = root) {
  const headers = { "Cache-Control": "private, no-store" };
  const empty = (status: number) => new Response(null, { status, headers });
  const origin = request.headers.get("origin") ?? "";
  if (
    process.env.VERCEL ||
    process.env.SUBTEXT_LIVE_MODE === "public" ||
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
    request.headers.get("host") !== new URL(origin).host ||
    request.headers.has("forwarded") ||
    (request.headers.has("x-forwarded-host") &&
      request.headers.get("x-forwarded-host") !== new URL(origin).host) ||
    request.headers.get("content-type") !== "application/json"
  )
    return empty(403);

  let source: Media;
  try {
    source = media.parse(JSON.parse(new TextDecoder().decode(await read(request, 512))));
  } catch {
    return empty(400);
  }
  const path = join(directory, source.sha256 + ".json");
  try {
    if ((await stat(path)).size > limit) return empty(413);
    const p = approved(JSON.parse(await readFile(path, "utf8")), source);
    return Response.json(p, { headers });
  } catch (err) {
    return empty((err as NodeJS.ErrnoException).code === "ENOENT" ? 204 : 409);
  }
}
