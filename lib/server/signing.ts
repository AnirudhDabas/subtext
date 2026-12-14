import { createHmac, timingSafeEqual, randomUUID, createHash } from "node:crypto";
import type { Transcript } from "../core/transcript";
import { Problem } from "./http";
const digest = (t: Transcript) => createHash("sha256").update(JSON.stringify(t)).digest("hex");
function mac(secret: string, payload: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}
function valid(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function sign(secret: string, t: Transcript, now = Date.now()) {
  const body = [now + 1800000, randomUUID()].join(".");
  return body + "." + mac(secret, "annotate:v1:" + body + ":" + digest(t));
}
export function verifyToken(secret: string, t: Transcript, token: string, now = Date.now()) {
  const [exp, id, sig, ...rest] = token.split(".");
  if (
    rest.length ||
    !id ||
    !sig ||
    !(Number(exp) > now) ||
    !valid(sig, mac(secret, "annotate:v1:" + exp + "." + id + ":" + digest(t)))
  )
    throw new Problem(
      401,
      "expired",
      "Session invalid or expired. Reprocess audio to add visuals.",
    );
  return id;
}
export function session(secret: string, cookie: string) {
  const token = cookie.match(/(?:^|; *)subtext=([\w.-]+)/)?.[1] ?? "";
  const [id, sig] = token.split(".");
  if (id && sig && valid(sig, mac(secret, "session:" + id))) return { id, token };
  const next = randomUUID();
  return { id: next, token: next + "." + mac(secret, "session:" + next) };
}
