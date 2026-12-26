/**
 * P5-06: read a request body with a hard cap and stop the stream at the cap.
 * A UTF-8 character uses at most 4 bytes, so the byte cap protects the cap too.
 */
export async function readTextLimited(request, maxChars) {
  const declared = Number(request.headers.get("content-length") ?? "");
  const maxBytes = maxChars * 4;
  if (Number.isFinite(declared) && declared > maxChars) {
    return { tooLarge: true };
  }
  if (request.body === null) {
    return { text: "" };
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!(value instanceof Uint8Array)) {
        continue;
      }
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return { tooLarge: true };
      }
      text += decoder.decode(value, { stream: true });
      if (text.length > maxChars) {
        await reader.cancel().catch(() => {});
        return { tooLarge: true };
      }
    }
    text += decoder.decode();
  } catch (error) {
    return { unreadable: true, error };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The stream is already closed.
    }
  }
  if (text.length > maxChars) {
    return { tooLarge: true };
  }
  return { text };
}
