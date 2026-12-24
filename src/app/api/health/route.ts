import { isFalConfigured } from "@/lib/server/fal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    configured: isFalConfigured(),
  });
}
