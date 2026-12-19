import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createListSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  createListWithDefaultView,
  listLists,
} from "@/lib/services/hierarchy";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const workspaceId =
      request.nextUrl.searchParams.get("workspaceId") || undefined;
    const includeArchived =
      request.nextUrl.searchParams.get("includeArchived") === "true";
    const items = await listLists({ workspaceId, includeArchived });
    return NextResponse.json({ lists: items });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createListSchema.parse(await request.json());
    const created = await createListWithDefaultView(body);
    return NextResponse.json({ list: created }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
