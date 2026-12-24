import {
  AgentProtocolError,
  AgentRequestError,
  createFalClient,
  isAgentStopped,
  isAgentTerminal,
  type AgentResponseView,
  type FalClient,
} from "@fal-ai/client";

export interface PublicApiError {
  message: string;
  code: string;
  status: number;
  responseId?: string;
  retryable: boolean;
}

export function getFalKey(): string | undefined {
  const key = process.env.FAL_KEY?.trim();
  return key ? key : undefined;
}

export function isFalConfigured(): boolean {
  return Boolean(getFalKey());
}

/**
 * Creates a server-only fal client using FAL_KEY.
 * Never call this from client components or expose FAL_KEY to the browser.
 */
export function getFalClient(): FalClient {
  const credentials = getFalKey();
  if (!credentials) {
    throw new MissingFalKeyError();
  }
  return createFalClient({
    credentials,
    retry: { maxRetries: 2 },
  });
}

export class MissingFalKeyError extends Error {
  constructor() {
    super(
      "FAL_KEY is not configured. Add a fal API key with the AGENT permission preset to .env.local and restart the server.",
    );
    this.name = "MissingFalKeyError";
  }
}

export function formatAgentError(error: unknown): PublicApiError {
  if (error instanceof MissingFalKeyError) {
    return {
      message: error.message,
      code: "MISSING_FAL_KEY",
      status: 503,
      retryable: false,
    };
  }

  if (error instanceof AgentRequestError) {
    const status = error.status ?? 502;
    const baseMessage = error.message || "Request to fal Agent failed.";
    if (status === 401) {
      return {
        message:
          "Authentication failed (401). Check that FAL_KEY is valid and was created with the AGENT permission preset.",
        code: "UNAUTHORIZED",
        status: 401,
        responseId: error.responseId,
        retryable: false,
      };
    }
    if (status === 402) {
      return {
        message:
          "Your fal account does not have enough credit for this request. Top up your fal balance and try again.",
        code: "INSUFFICIENT_CREDITS",
        status: 402,
        responseId: error.responseId,
        retryable: false,
      };
    }
    if (status === 403) {
      if (/account is locked/i.test(baseMessage)) {
        return {
          message:
            "Your fal account is locked (usually due to zero credit balance). Add credits in your fal billing dashboard and try again.",
          code: "ACCOUNT_LOCKED",
          status: 403,
          responseId: error.responseId,
          retryable: false,
        };
      }
      return {
        message:
          "Access denied (403). Your FAL_KEY may lack the required agent permissions or access to an enabled generation setting (try turning off 'Confirm before generating').",
        code: "FORBIDDEN",
        status: 403,
        responseId: error.responseId,
        retryable: false,
      };
    }
    if (status === 404) {
      return {
        message: "The requested conversation, response, or artifact was not found.",
        code: "NOT_FOUND",
        status: 404,
        responseId: error.responseId,
        retryable: false,
      };
    }
    if (status === 429) {
      return {
        message: "Rate limit reached on fal Agent. Wait a moment and retry.",
        code: "RATE_LIMITED",
        status: 429,
        responseId: error.responseId,
        retryable: true,
      };
    }
    return {
      message: baseMessage,
      code: "AGENT_REQUEST_ERROR",
      status,
      responseId: error.responseId,
      retryable: status >= 500,
    };
  }

  if (error instanceof AgentProtocolError) {
    return {
      message: `Unexpected response from fal Agent stream: ${error.message}`,
      code: "AGENT_PROTOCOL_ERROR",
      status: 502,
      retryable: true,
    };
  }

  const message =
    error instanceof Error ? error.message : "An unexpected server error occurred.";
  return {
    message,
    code: "INTERNAL_ERROR",
    status: 500,
    retryable: true,
  };
}

export function isResponseFinishedOrPaused(response: AgentResponseView): boolean {
  return isAgentTerminal(response) || isAgentStopped(response);
}

/**
 * Helper to stream Server-Sent Events (SSE) carrying full AgentResponseView
 * snapshots. Note: disconnecting the SSE body never cancels the remote fal run.
 */
export function createSseResponse(
  producer: (send: (payload: Record<string, unknown>) => void) => Promise<void>,
  signal: AbortSignal,
): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const send = (payload: Record<string, unknown>) => {
        if (closed || signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          closed = true;
        }
      };

      const heartbeat = setInterval(() => {
        if (closed || signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(": keep-alive\n\n"));
        } catch {
          closed = true;
        }
      }, 15_000);

      try {
        await producer(send);
      } catch (error) {
        if (!signal.aborted) {
          const formatted = formatAgentError(error);
          send({ type: "error", error: formatted });
        }
      } finally {
        clearInterval(heartbeat);
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Stream was already closed by the client.
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export function jsonError(error: unknown): Response {
  const formatted = formatAgentError(error);
  return Response.json({ error: formatted }, { status: formatted.status });
}
