export function wav(pcm: Uint8Array) {
  const data = new Uint8Array(pcm.length + 44),
    v = new DataView(data.buffer);
  data.set(new TextEncoder().encode("RIFF    WAVEfmt "));
  data.set(new TextEncoder().encode("data"), 36);
  for (const [i, n] of [
    [4, data.length - 8],
    [16, 16],
    [24, 16000],
    [28, 32000],
    [40, pcm.length],
  ])
    v.setUint32(i, n, true);
  for (const [i, n] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    v.setUint16(i, n, true);
  data.set(pcm, 44);
  return data;
}
export function validate(data: Uint8Array) {
  if (data.length < 16044 || data.length > 2880044 || data.length % 2)
    throw Error("Invalid WAV size");
  const expected = wav(new Uint8Array(data.length - 44));
  if (expected.subarray(0, 44).some((b, i) => b !== data[i]))
    throw Error("Expected canonical mono 16 kHz PCM16 WAV");
  return Math.round((data.length - 44) / 32);
}
export function encode(samples: Float32Array) {
  const bytes = new Uint8Array(samples.length * 2),
    v = new DataView(bytes.buffer);
  samples.forEach((n, i) => {
    v.setInt16(i * 2, Math.min(32767, Math.max(-32768, Math.round(n * 32768))), true);
  });
  return wav(bytes);
}
export function placement(start: number, length: number, end: number, duration: number) {
  const at = Math.max(0, start, end);
  return { at, offset: at - start, length: Math.max(0, Math.min(start + length, duration) - at) };
}
