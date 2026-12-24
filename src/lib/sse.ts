import type { PublicError, SseEvent } from "./types";

/**
 * Reads a Server-Sent Events (text/event-stream) response incrementally and
 * invokes `onEvent` for each parsed JSON data frame.
 */
export async function consumeSseStream(
  response: Response,
  onEvent: (event: SseEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (!response.body) {
    throw new Error("Streaming response did not include a body.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processBlock = (rawBlock: string) => {
    const lines = rawBlock.split(/\r?\n/);
    const dataLines: string[] = [];
    for (const line of lines) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;
    const payload = dataLines.join("\n");
    try {
      const event = JSON.parse(payload) as SseEvent;
      onEvent(event);
    } catch {
      // Skip malformed frames rather than crashing an active stream.
    }
  };

  try {
    while (true) {
      if (signal?.aborted) break;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.search(/\r?\n\r?\n/);
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary);
        const matchLen = buffer.slice(boundary).startsWith("\r\n\r\n") ? 4 : 2;
        buffer = buffer.slice(boundary + matchLen);
        processBlock(block);
        boundary = buffer.search(/\r?\n\r?\n/);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      processBlock(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function readJsonError(response: Response): Promise<PublicError> {
  try {
    const body = (await response.json()) as { error?: Partial<PublicError> };
    if (body?.error?.message) {
      return {
        message: body.error.message,
        code: body.error.code ?? "REQUEST_ERROR",
        status: body.error.status ?? response.status,
        responseId: body.error.responseId,
        retryable: body.error.retryable ?? response.status >= 500,
      };
    }
  } catch {
    // Fall through to generic status message.
  }
  return {
    message: `Request failed with status ${response.status}.`,
    code: "HTTP_ERROR",
    status: response.status,
    retryable: response.status >= 500,
  };
}
