import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createStatusSchema } from "@/lib/domain/validation";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";
import { createStatus, listStatuses } from "@/lib/services/hierarchy";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const workspaceId = request.nextUrl.searchParams.get("workspaceId");
    if (!workspaceId) {
      throw new BadRequestError("workspaceId query param is required");
    }
    const items = await listStatuses(workspaceId);
    return NextResponse.json({ statuses: items });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createStatusSchema.parse(await request.json());
    const created = await createStatus(body);
    return NextResponse.json({ status: created }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
