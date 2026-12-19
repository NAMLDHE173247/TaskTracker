import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { handleRouteError } from "@/lib/services/errors";
import { setWorkspaceArchived } from "@/lib/services/hierarchy";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const restored = await setWorkspaceArchived(id, false);
    return NextResponse.json({ workspace: restored });
  } catch (err) {
    return handleRouteError(err);
  }
}
