import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { parseProgressScopeParams } from "@/lib/domain/progress-scopes";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";
import { exportListProgressReport } from "@/lib/services/import-export";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const listId = request.nextUrl.searchParams.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const scope = parseProgressScopeParams(request.nextUrl.searchParams);
    const report = await exportListProgressReport(listId, scope);
    return NextResponse.json(report);
  } catch (err) {
    return handleRouteError(err);
  }
}
