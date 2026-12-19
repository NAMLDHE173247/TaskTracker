import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createWorkspaceSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  createWorkspaceWithDefaults,
  listWorkspaces,
} from "@/lib/services/hierarchy";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const includeArchived =
      request.nextUrl.searchParams.get("includeArchived") === "true";
    const items = await listWorkspaces(includeArchived);
    return NextResponse.json({ workspaces: items });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createWorkspaceSchema.parse(await request.json());
    const created = await createWorkspaceWithDefaults(body);
    return NextResponse.json({ workspace: created }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
