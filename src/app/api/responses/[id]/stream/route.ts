import { requireApiAuth } from "@/lib/server/auth";
import {
  createSseResponse,
  getFalClient,
  isResponseFinishedOrPaused,
  jsonError,
} from "@/lib/server/fal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authError = requireApiAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  if (!id) {
    return Response.json(
      {
        error: {
          message: "Missing response ID.",
          code: "VALIDATION_ERROR",
          status: 400,
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  let agent;
  try {
    agent = getFalClient().agent;
  } catch (error) {
    return jsonError(error);
  }

  return createSseResponse(async (send) => {
    const initial = await agent.responses.retrieve(id, { signal: req.signal });
    send({
      type: "accepted",
      responseId: initial.id,
      conversationId: initial.fal.conversation_id,
      response: initial,
    });

    if (isResponseFinishedOrPaused(initial)) {
      send({ type: "done", response: initial });
      return;
    }

    let last = initial;
    for await (const snapshot of agent.responses.stream(id, {
      signal: req.signal,
      maxReconnects: 3,
      reconnectDelayMs: 1200,
    })) {
      last = snapshot;
      send({ type: "snapshot", response: snapshot });
      if (isResponseFinishedOrPaused(snapshot)) {
        break;
      }
    }

    send({ type: "done", response: last });
  }, req.signal);
}
