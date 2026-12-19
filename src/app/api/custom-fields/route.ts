import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createCustomFieldSchema } from "@/lib/domain/validation";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";
import { createCustomField, listCustomFields } from "@/lib/services/views";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const listId = request.nextUrl.searchParams.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const customFields = await listCustomFields(listId);
    return NextResponse.json({ customFields });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createCustomFieldSchema.parse(await request.json());
    const customField = await createCustomField(body);
    return NextResponse.json({ customField }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
