import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  return NextResponse.json({ authenticated: true, user: "owner" });
}
