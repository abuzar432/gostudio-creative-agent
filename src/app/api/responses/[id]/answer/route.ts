import { z } from "zod";
import { requireApiAuth } from "@/lib/server/auth";
import {
  createSseResponse,
  getFalClient,
  isResponseFinishedOrPaused,
  jsonError,
} from "@/lib/server/fal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AnswerPayloadSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("answers"),
    answers: z
      .array(
        z.object({
          question_id: z.string().min(1),
          selected_option_ids: z.array(z.string().min(1)),
          text: z.string().max(4000).optional(),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal("approval"),
    decision: z.enum(["approve", "reject"]),
  }),
]);

const SubmitAnswerSchema = z.object({
  inputRequestId: z.string().min(1),
  answer: AnswerPayloadSchema,
  idempotencyKey: z.string().min(1).max(200).optional(),
});

export async function POST(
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      {
        error: {
          message: "Invalid JSON request body.",
          code: "INVALID_JSON",
          status: 400,
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  const parsed = SubmitAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: {
          message: parsed.error.issues[0]?.message ?? "Invalid answer payload.",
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

  const { inputRequestId, answer, idempotencyKey } = parsed.data;

  return createSseResponse(async (send) => {
    const answered = await agent.responses.answer(
      id,
      {
        input_request_id: inputRequestId,
        answer,
      },
      {
        idempotencyKey,
        signal: req.signal,
      },
    );

    send({
      type: "snapshot",
      response: answered,
    });

    if (isResponseFinishedOrPaused(answered)) {
      send({ type: "done", response: answered });
      return;
    }

    let last = answered;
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
