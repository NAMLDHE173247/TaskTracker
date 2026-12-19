import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";
import { requireAuth } from "@/lib/auth/guard";

describe("Single-user authentication", () => {
  const prevSecret = process.env.AUTH_SECRET;

  beforeEach(() => {
    process.env.AUTH_SECRET = "test-secret-at-least-16-chars-long";
  });

  afterEach(() => {
    process.env.AUTH_SECRET = prevSecret;
  });

  it("signs and verifies a valid session token", async () => {
    const token = await signSessionToken("owner");
    const payload = await verifySessionToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe("owner");
  });

  it("rejects tampered tokens", async () => {
    const token = await signSessionToken("owner");
    const tampered = `${token.slice(0, -4)}abcd`;
    expect(await verifySessionToken(tampered)).toBeNull();
  });

  it("returns 401 when request has no valid session cookie", async () => {
    const req = new NextRequest("http://localhost:3000/api/tasks");
    const denied = await requireAuth(req);
    expect(denied).not.toBeNull();
    expect(denied?.status).toBe(401);
  });

  it("allows request with valid signed session cookie", async () => {
    const token = await signSessionToken("owner");
    const req = new NextRequest("http://localhost:3000/api/tasks", {
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
    });
    const denied = await requireAuth(req);
    expect(denied).toBeNull();
  });
});
