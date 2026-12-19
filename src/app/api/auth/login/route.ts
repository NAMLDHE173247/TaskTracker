import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionCookieOptions, signSessionToken } from "@/lib/auth/session";

const loginSchema = z.object({
  password: z.string().min(1),
  rememberMe: z.boolean().optional().default(true),
});

function verifyPasswordTimingSafe(input: string, expected: string): boolean {
  const inputHash = crypto.createHash("sha256").update(input).digest();
  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

export async function POST(request: NextRequest) {
  try {
    const expectedPassword = process.env.APP_PASSWORD;
    if (!expectedPassword) {
      return NextResponse.json(
        { error: "APP_PASSWORD is not configured on the server" },
        { status: 500 }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Vui lòng nhập mật khẩu" },
        { status: 400 }
      );
    }

    if (!verifyPasswordTimingSafe(parsed.data.password, expectedPassword)) {
      return NextResponse.json(
        { error: "Mật khẩu không đúng" },
        { status: 401 }
      );
    }

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.nextUrl.protocol === "https:";
    const token = await signSessionToken("owner");
    const response = NextResponse.json({ ok: true });
    response.cookies.set({
      ...getSessionCookieOptions({
        rememberMe: parsed.data.rememberMe,
        secure: isHttps,
      }),
      value: token,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 }
    );
  }
}
