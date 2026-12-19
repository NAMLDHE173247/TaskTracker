import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { handleRouteError } from "@/lib/services/errors";
import { listMasteryLevels } from "@/lib/services/hierarchy";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const items = await listMasteryLevels();
    return NextResponse.json({ masteryLevels: items });
  } catch (err) {
    return handleRouteError(err);
  }
}
