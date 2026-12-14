import "server-only";
import { lookup } from "../../lib/server/registry";

export const runtime = "nodejs";
export function POST(request: Request) {
  return lookup(request);
}
