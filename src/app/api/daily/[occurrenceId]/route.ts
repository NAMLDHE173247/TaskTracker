import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateOccurrenceSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { updateDailyOccurrence } from "@/lib/services/daily";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ occurrenceId: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { occurrenceId } = await context.params;
    const body = updateOccurrenceSchema.parse(await request.json());
    const occurrence = await updateDailyOccurrence(occurrenceId, body);
    return NextResponse.json({ occurrence });
  } catch (err) {
    return handleRouteError(err);
  }
}
