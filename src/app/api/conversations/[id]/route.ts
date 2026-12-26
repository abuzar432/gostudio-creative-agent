import { z } from "zod";
import type { AgentConversationItem, AgentResponseView } from "@fal-ai/client";
import { requireApiAuth } from "@/lib/server/auth";
import { formatAgentError, getFalClient, jsonError } from "@/lib/server/fal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_HISTORY_PAGES = 10;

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
          message: "Missing conversation ID.",
          code: "VALIDATION_ERROR",
          status: 400,
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  try {
    const agent = getFalClient().agent;
    const conversation = await agent.conversations.retrieve(id);

    const items: AgentConversationItem[] = [];
    let cursor: string | undefined;
    for (let pageIndex = 0; pageIndex < MAX_HISTORY_PAGES; pageIndex += 1) {
      const page = await agent.conversations.items.list(id, {
        limit: 100,
        ...(cursor ? { cursor } : {}),
      });
      items.push(...page.data);
      if (!page.next_cursor) break;
      cursor = page.next_cursor;
    }

    items.sort((a, b) => a.sequence_number - b.sequence_number);

    const activeResponses: AgentResponseView[] = [];
    if (conversation.active_response_ids.length > 0) {
      const results = await Promise.allSettled(
        conversation.active_response_ids.map((responseId) =>
          agent.responses.retrieve(responseId),
        ),
      );
      for (const result of results) {
        if (result.status === "fulfilled") {
          activeResponses.push(result.value);
        }
      }
    }

    return Response.json({
      conversation,
      items,
      activeResponses,
    });
  } catch (error) {
    return jsonError(error);
  }
}

const RenameSchema = z.object({
  title: z.string().trim().min(1, "Title cannot be empty.").max(120),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authError = requireApiAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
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

  const parsed = RenameSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: {
          message: parsed.error.issues[0]?.message ?? "Invalid title.",
          code: "VALIDATION_ERROR",
          status: 400,
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  try {
    const conversation = await getFalClient().agent.conversations.update(id, {
      title: parsed.data.title,
    });
    return Response.json({ conversation });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authError = requireApiAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  try {
    const result = await getFalClient().agent.conversations.delete(id);
    return Response.json(result);
  } catch (error) {
    const formatted = formatAgentError(error);
    // Treat already-deleted conversations as success so users can clean up the sidebar.
    if (formatted.status === 404) {
      return Response.json({ id, deleted: true });
    }
    return Response.json({ error: formatted }, { status: formatted.status });
  }
}
