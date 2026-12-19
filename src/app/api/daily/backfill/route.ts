import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { calendarDateSchema, objectIdSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { backfillDailyOccurrence } from "@/lib/services/daily";

const backfillSchema = z.object({
  taskId: objectIdSchema,
  date: calendarDateSchema,
});

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = backfillSchema.parse(await request.json());
    const occurrence = await backfillDailyOccurrence(body.taskId, body.date);
    return NextResponse.json({ occurrence }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
