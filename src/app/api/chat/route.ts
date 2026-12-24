import { z } from "zod";
import type { AgentInputContent, AgentRequest } from "@fal-ai/client";
import {
  createSseResponse,
  getFalClient,
  isResponseFinishedOrPaused,
  jsonError,
} from "@/lib/server/fal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AttachmentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("image_url"),
    url: z.string().url(),
    mimeType: z.string().optional(),
  }),
  z.object({
    kind: z.literal("file_url"),
    url: z.string().url(),
    mimeType: z.string().optional(),
  }),
  z.object({
    kind: z.literal("artifact"),
    artifactId: z.string().min(1),
  }),
]);

const ChatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  prompt: z.string().trim().min(1, "Please enter a prompt.").max(8000),
  attachments: z.array(AttachmentSchema).max(8).optional(),
  reviewBeforeGenerating: z.boolean().optional(),
  idempotencyKey: z.string().min(1).max(200).optional(),
});

function buildAgentInput(
  prompt: string,
  attachments: z.infer<typeof AttachmentSchema>[],
): AgentRequest["input"] {
  if (attachments.length === 0) {
    return prompt;
  }

  const content: AgentInputContent[] = [{ type: "input_text", text: prompt }];

  for (const attachment of attachments) {
    if (attachment.kind === "image_url") {
      content.push({
        type: "input_image",
        image_url: attachment.url,
      });
    } else if (attachment.kind === "file_url") {
      content.push({
        type: "input_file",
        file_url: attachment.url,
        ...(attachment.mimeType ? { mime_type: attachment.mimeType } : {}),
      });
    } else {
      content.push({
        type: "fal.input_artifact",
        artifact_id: attachment.artifactId,
        revision: 1,
      });
    }
  }

  return [{ role: "user", content }];
}

export async function POST(req: Request) {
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

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: {
          message: parsed.error.issues[0]?.message ?? "Invalid chat request.",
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

  const { conversationId, prompt, attachments = [], reviewBeforeGenerating, idempotencyKey } =
    parsed.data;

  const falOptions: NonNullable<AgentRequest["fal"]> = {
    on_ambiguity: "ask",
    // Only send generation_settings_overrides when explicitly toggled on, because
    // the SDK notes unavailable controls can return 403 depending on account access.
    ...(reviewBeforeGenerating
      ? { generation_settings_overrides: { reviewBeforeGenerating: true } }
      : {}),
  };

  const agentRequest: AgentRequest = {
    input: buildAgentInput(prompt, attachments),
    fal: falOptions,
    ...(conversationId ? { conversation: conversationId } : {}),
  };

  return createSseResponse(async (send) => {
    const accepted = await agent.responses.create(agentRequest, {
      idempotencyKey,
      signal: req.signal,
    });

    send({
      type: "accepted",
      responseId: accepted.id,
      conversationId: accepted.fal.conversation_id,
      response: accepted,
    });

    if (isResponseFinishedOrPaused(accepted)) {
      send({ type: "done", response: accepted });
      return;
    }

    let last = accepted;
    for await (const snapshot of agent.responses.stream(accepted.id, {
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
