import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";
import { exportListProgressReport } from "@/lib/services/import-export";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const listId = request.nextUrl.searchParams.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const taskId = request.nextUrl.searchParams.get("taskId") || undefined;
    const report = await exportListProgressReport(listId, taskId);
    return NextResponse.json(report);
  } catch (err) {
    return handleRouteError(err);
  }
}
