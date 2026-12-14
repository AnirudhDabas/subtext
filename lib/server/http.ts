export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryable = false,
    public retryAfterSeconds?: number,
  ) {
    super(message);
  }
}
export async function read(body: Request | Response, max: number) {
  const large = new Problem(413, "too_large", "Request exceeds the size limit.");
  if (Number(body.headers.get("content-length")) > max) throw large;
  const reader = body.body?.getReader();
  if (!reader) throw new Problem(400, "empty", "Missing request body.");
  const bytes = new Uint8Array(max);
  let n = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (n + value.length > max) {
      void reader.cancel();
      throw large;
    }
    bytes.set(value, n);
    n += value.length;
  }
  return bytes.slice(0, n);
}
