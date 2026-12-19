import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createListViewSchema } from "@/lib/domain/validation";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";
import { createListView, listListViews } from "@/lib/services/views";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const listId = request.nextUrl.searchParams.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const views = await listListViews(listId);
    return NextResponse.json({ views });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createListViewSchema.parse(await request.json());
    const view = await createListView(body);
    return NextResponse.json({ view }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
