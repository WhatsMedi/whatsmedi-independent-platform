/** Bound streamed requests before JSON or multipart parsing, including chunked uploads. */
export async function boundedBody(
  request: Request,
  limit: number
): Promise<Uint8Array> {
  const tooLarge = () =>
    Object.assign(new Error('Request too large'), { code: '413' });
  if (Number(request.headers.get('content-length') ?? 0) > limit)
    throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw tooLarge();
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
