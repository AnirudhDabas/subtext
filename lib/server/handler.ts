import { z } from "zod";
import { configuration } from "./config";
import { Problem, read } from "./http";
import { session, sign, verifyToken } from "./signing";
import { reserve } from "./quota";
import { transcribe, annotate } from "./cohere";
import { type Transcript, corrected, MODEL, transcript, patches } from "../core/transcript";
import { motionIntensity, type MotionIntensity } from "../core/motion";
import { automaticMotion } from "./motion";
import { validate } from "../media/wav";
const input = z.strictObject({
  transcript,
  plannerVersion: z.literal(2).optional(),
  intensity: motionIntensity.optional(),
  token: z.string().max(200),
  corrections: patches.optional(),
});
export async function handle(req: Request, asr: boolean) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  try {
    const config = configuration();
    if (!config) throw new Problem(503, "disabled", "Live processing disabled.");
    const { origin, secret, key } = config;
    if (req.headers.get("origin") !== origin || req.headers.get("host") !== new URL(origin).host)
      throw new Problem(403, "origin", "Invalid request origin.");
    if (
      req.headers.get("content-type")?.split(";")[0].trim() !==
      (asr ? "audio/wav" : "application/json")
    )
      throw new Problem(415, "format", "Unsupported request type.");
    const data = await read(req, asr ? 3100000 : 131072);
    const visitor = session(secret, req.headers.get("cookie") ?? "");
    headers.set(
      "Set-Cookie",
      "subtext=" +
        visitor.token +
        "; Path=/; Max-Age=3600; HttpOnly; SameSite=Strict" +
        (config.redis ? "; Secure" : ""),
    );
    let kinetic = false;
    let intensity: MotionIntensity | undefined;
    let nonce: string | undefined, t: Transcript | undefined;
    if (asr) {
      try {
        validate(data);
      } catch {
        throw new Problem(422, "wav", "Use a 0.5 to 90 second mono PCM WAV at 16 kHz.");
      }
    } else {
      const value = input.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data)));
      kinetic = value.plannerVersion === 2;
      intensity = value.intensity;
      nonce = verifyToken(secret, value.transcript, value.token);
      t = corrected(value.transcript, value.corrections ?? []);
      if (!t.words.length) throw new Problem(422, "silent", "No speech found.");
    }
    req.signal.throwIfAborted();
    const release = await reserve(config, visitor.id, nonce);
    try {
      if (t) {
        if (kinetic) {
          const { groups, events } = await automaticMotion(
            key,
            t,
            undefined,
            req.signal,
            intensity,
          );
          return Response.json(
            { groups, events, status: "ready", plannerVersion: 2, model: MODEL },
            { headers },
          );
        }
        const scenes = await annotate(key, t, req.signal);
        return Response.json(
          { scenes, status: "ready", plannerVersion: 1, model: MODEL },
          { headers },
        );
      }
      const result = await transcribe(key, data, req.signal);
      return Response.json({ transcript: result, token: sign(secret, result) }, { headers });
    } finally {
      await release();
    }
  } catch (err) {
    const e = err instanceof Problem ? err : new Problem(400, "invalid", "Invalid request data.");
    const { code, message, retryable, retryAfterSeconds } = e;
    if (retryAfterSeconds) headers.set("Retry-After", String(retryAfterSeconds));
    return Response.json(
      { error: { code, message, retryable, retryAfterSeconds } },
      { status: e.status, headers },
    );
  }
}
