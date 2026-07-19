import { OAuth2Client } from "google-auth-library";

const client = new OAuth2Client();

export interface AuthUser {
  email: string;
  name?: string;
  picture?: string;
}

export async function verifyAuthHeader(
  authHeader: string | undefined
): Promise<AuthUser | null> {
  const allowedEmails = (process.env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.slice(7);
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  if (!googleClientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured");
  }

  try {
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: googleClientId,
    });
    const payload = ticket.getPayload();
    if (!payload?.email) {
      return null;
    }

    const email = payload.email.toLowerCase();
    if (allowedEmails.length > 0 && !allowedEmails.includes(email)) {
      return null;
    }

    return {
      email,
      name: payload.name,
      picture: payload.picture,
    };
  } catch {
    return null;
  }
}

export function corsHeaders() {
  const origin = process.env.CORS_ORIGIN ?? "*";
  return {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
    Pragma: "no-cache",
    Expires: "0",
  };
}

export function parseJsonBody<T>(body: string | null | undefined): T | null {
  if (!body) return null;
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
  }
}

export function unauthorizedError() {
  return new ApiError(401, "Unauthorized");
}