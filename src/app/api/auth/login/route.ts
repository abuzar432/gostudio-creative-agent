import { z } from "zod";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  isAuthEnabled,
  isHttpsRequest,
  SESSION_MAX_AGE_SECONDS,
  verifyCredentials,
} from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LoginSchema = z.object({
  loginId: z.string().trim().min(1, "Enter your login ID.").max(200),
  password: z.string().min(1, "Enter your password.").max(200),
});

export async function POST(req: Request) {
  if (!isAuthEnabled()) {
    return NextResponse.json({ ok: true, authEnabled: false });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { message: "Invalid JSON request body.", code: "INVALID_JSON" } },
      { status: 400 },
    );
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          message: parsed.error.issues[0]?.message ?? "Please enter your login ID and password.",
          code: "VALIDATION_ERROR",
        },
      },
      { status: 400 },
    );
  }

  const { loginId, password } = parsed.data;
  if (!verifyCredentials(loginId, password)) {
    return NextResponse.json(
      {
        error: {
          message: "Invalid login ID or password.",
          code: "INVALID_CREDENTIALS",
        },
      },
      { status: 401 },
    );
  }

  const token = createSessionToken(loginId);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttpsRequest(req),
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return response;
}
