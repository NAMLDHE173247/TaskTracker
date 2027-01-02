import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { getAiListContext } from "@/lib/services/ai-context";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const listId = request.nextUrl.searchParams.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const data = await getAiListContext(listId);
    return NextResponse.json(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
