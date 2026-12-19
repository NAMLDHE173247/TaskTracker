import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { getTodayDateString } from "@/lib/domain/dates";
import { calendarDateSchema, objectIdSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { getDailyView, materializeDailyOccurrences } from "@/lib/services/daily";

const materializeSchema = z.object({
  date: calendarDateSchema.optional(),
  listId: objectIdSchema.optional(),
  includeView: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = materializeSchema.parse(await request.json().catch(() => ({})));
    const date = body.date || getTodayDateString();
    const result = await materializeDailyOccurrences(date, {
      listId: body.listId,
    });
    if (body.includeView) {
      const dailyView = await getDailyView(date, { listId: body.listId });
      return NextResponse.json({ ...result, dailyView });
    }
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
