import { getFalClient, jsonError } from "@/lib/server/fal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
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

  try {
    const response = await getFalClient().agent.responses.cancel(id);
    return Response.json({ response });
  } catch (error) {
    return jsonError(error);
  }
}
