/**
 * Basic file-signature validation. This does not replace malware scanning,
 * ownership checks, or PDF content sanitization.
 */
export function matchesPrescriptionSignature(mime: string, bytes: Uint8Array): boolean {
  if (mime === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === 'image/png') {
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    return bytes.length >= signature.length && signature.every((v, i) => bytes[i] === v);
  }
  if (mime === 'application/pdf') {
    // PDF files begin with %PDF-. Do not accept an arbitrary Content-Type alone.
    const signature = [37, 80, 68, 70, 45];
    return bytes.length >= signature.length && signature.every((v, i) => bytes[i] === v);
  }
  return false;
}
