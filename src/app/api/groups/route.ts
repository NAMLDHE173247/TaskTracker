import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createGroupSchema } from "@/lib/domain/validation";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";
import { createGroup, listGroups } from "@/lib/services/hierarchy";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const listId = request.nextUrl.searchParams.get("listId");
    if (!listId) {
      throw new BadRequestError("listId query param is required");
    }
    const includeArchived =
      request.nextUrl.searchParams.get("includeArchived") === "true";
    const items = await listGroups(listId, includeArchived);
    return NextResponse.json({ groups: items });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createGroupSchema.parse(await request.json());
    const created = await createGroup(body);
    return NextResponse.json({ group: created }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
