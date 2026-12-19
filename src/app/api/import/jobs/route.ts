import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";
import { listImportJobs } from "@/lib/services/import-export";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const listId = request.nextUrl.searchParams.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const jobs = await listImportJobs(listId);
    return NextResponse.json({ jobs });
  } catch (err) {
    return handleRouteError(err);
  }
}
