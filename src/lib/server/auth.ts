import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const AUTH_COOKIE_NAME = "gostudio_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface SessionPayload {
  u: string;
  exp: number;
}

function getConfiguredCredentials(): { loginId: string; password: string } | null {
  const loginId = process.env.APP_LOGIN_ID?.trim();
  const password = process.env.APP_LOGIN_PASSWORD?.trim();
  if (!loginId || !password) return null;
  return { loginId, password };
}

function getSigningSecret(): string {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit) return explicit;
  // Derive a deterministic fallback from server-only env vars when AUTH_SECRET is omitted.
  const creds = getConfiguredCredentials();
  const material = `${creds?.loginId ?? ""}:${creds?.password ?? ""}:${process.env.FAL_KEY ?? ""}`;
  return createHash("sha256").update(material).digest("hex");
}

function safeEqualString(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

function signPayload(encodedPayload: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function isAuthEnabled(): boolean {
  return getConfiguredCredentials() !== null;
}

export function verifyCredentials(loginId: string, password: string): boolean {
  const creds = getConfiguredCredentials();
  if (!creds) return false;
  const idOk = safeEqualString(loginId.trim(), creds.loginId);
  const pwOk = safeEqualString(password, creds.password);
  return idOk && pwOk;
}

export function createSessionToken(loginId: string): string {
  const payload: SessionPayload = {
    u: loginId.trim(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null): boolean {
  const creds = getConfiguredCredentials();
  if (!creds) return true; // Auth gate disabled when env vars are unset (local dev).
  if (!token) return false;

  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0) return false;

  const encoded = token.slice(0, dotIndex);
  const providedSig = token.slice(dotIndex + 1);
  if (!encoded || !providedSig) return false;

  const expectedSig = signPayload(encoded);
  if (!safeEqualString(providedSig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<SessionPayload>;
    if (typeof parsed.u !== "string" || typeof parsed.exp !== "number") return false;
    if (parsed.exp <= Date.now()) return false;
    return safeEqualString(parsed.u, creds.loginId);
  } catch {
    return false;
  }
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  return req.url.startsWith("https://");
}

export async function isCurrentRequestAuthenticated(): Promise<boolean> {
  if (!isAuthEnabled()) return true;
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(AUTH_COOKIE_NAME)?.value);
}

/**
 * Defense-in-depth auth check for API route handlers.
 * Returns a 401 Response if auth is enabled and the session cookie is missing/invalid.
 */
export function requireApiAuth(req: Request): Response | null {
  if (!isAuthEnabled()) return null;
  const rawCookie = req.headers.get("cookie") ?? "";
  const match = rawCookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${AUTH_COOKIE_NAME}=`));
  const token = match ? decodeURIComponent(match.slice(AUTH_COOKIE_NAME.length + 1)) : undefined;

  if (!verifySessionToken(token)) {
    return Response.json(
      {
        error: {
          message: "Please sign in to access the creative agent.",
          code: "UNAUTHORIZED",
          status: 401,
          retryable: false,
        },
      },
      { status: 401 },
    );
  }
  return null;
}

export const SESSION_MAX_AGE_SECONDS = Math.floor(SESSION_TTL_MS / 1000);
