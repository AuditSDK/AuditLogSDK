import type { Request, Response } from "express";
import * as jwt from "jsonwebtoken";

export const SESSION_COOKIE = "audit_session";

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
}

function sessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET ?? "dev-admin-session-secret-change-me";
}

export function signSession(payload: SessionPayload): string {
  return jwt.sign(payload, sessionSecret(), {
    expiresIn: "7d",
    algorithm: "HS256",
  });
}

export function verifySession(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, sessionSecret(), {
      algorithms: ["HS256"],
    }) as SessionPayload;
    if (!decoded?.sub || !decoded.email) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function readSessionCookie(req: Request): string | undefined {
  const cookies = (req as Request & { cookies?: Record<string, string> })
    .cookies;
  return cookies?.[SESSION_COOKIE];
}

export function setSessionCookie(res: Response, token: string): void {
  const secure = process.env.NODE_ENV === "production";
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response): void {
  const secure = process.env.NODE_ENV === "production";
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
  });
}
