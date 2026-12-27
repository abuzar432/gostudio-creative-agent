import { z } from "zod";
import type { AgentInputContent, AgentRequest } from "@fal-ai/client";
import {
  ASPECT_RATIO_VALUES,
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_EDIT_MODEL,
  DEFAULT_TEXT_TO_IMAGE_MODEL,
  IMAGE_EDIT_MODEL_IDS,
  TEXT_TO_IMAGE_MODEL_IDS,
} from "@/lib/models";
import { requireApiAuth } from "@/lib/server/auth";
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
  imageModel: z.enum(TEXT_TO_IMAGE_MODEL_IDS).optional(),
  editModel: z.enum(IMAGE_EDIT_MODEL_IDS).optional(),
  aspectRatio: z.enum(ASPECT_RATIO_VALUES).optional(),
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
  const authError = requireApiAuth(req);
  if (authError) return authError;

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

  const {
    conversationId,
    prompt,
    attachments = [],
    imageModel = DEFAULT_TEXT_TO_IMAGE_MODEL,
    editModel = DEFAULT_IMAGE_EDIT_MODEL,
    aspectRatio = DEFAULT_ASPECT_RATIO,
    reviewBeforeGenerating,
    idempotencyKey,
  } = parsed.data;

  // Use official SDK overrides for text-to-image model and aspect ratio routing
  // (avoid bracketed prompt suffixes, which fal's content screen rejects).
  const falOptions: NonNullable<AgentRequest["fal"]> = {
    on_ambiguity: "ask",
    generation_settings_overrides: {
      preferredModels: { "text-to-image": imageModel },
      ...(aspectRatio !== "auto" ? { preferences: { aspect_ratio: aspectRatio } } : {}),
      ...(reviewBeforeGenerating ? { reviewBeforeGenerating: true } : {}),
    },
  };

  // AgentGenerationTask exposes `text-to-image` (not `image-to-image`) in
  // preferredModels, so when references are attached we append a plain-language
  // model preference if the user did not already name an edit model.
  const mentionsModel = IMAGE_EDIT_MODEL_IDS.some((id) => prompt.includes(id));
  const finalPrompt =
    attachments.length > 0 && !mentionsModel
      ? `${prompt} (Use ${editModel} for editing.)`
      : prompt;

  const agentRequest: AgentRequest = {
    input: buildAgentInput(finalPrompt, attachments),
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
