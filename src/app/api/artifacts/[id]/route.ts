import { requireApiAuth } from "@/lib/server/auth";
import { getFalClient, jsonError } from "@/lib/server/fal";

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
          message: "Missing artifact ID.",
          code: "VALIDATION_ERROR",
          status: 400,
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  try {
    const artifact = await getFalClient().agent.artifacts.retrieve(id, {
      revision: 1,
    });
    return Response.json({ artifact });
  } catch (error) {
    return jsonError(error);
  }
}
