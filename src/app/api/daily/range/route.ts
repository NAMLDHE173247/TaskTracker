import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { getTodayDateString } from "@/lib/domain/dates";
import { handleRouteError } from "@/lib/services/errors";
import { z } from "zod";
import { calendarDateSchema, objectIdSchema } from "@/lib/domain/validation";
import { getDailyRangeView, getDailySummaries, prepareDailyRange } from "@/lib/services/daily";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const sp = request.nextUrl.searchParams;
    const startDate = sp.get("startDate") || getTodayDateString();
    const endDate = sp.get("endDate") || startDate;
    const listId = sp.get("listId") || undefined;
    if (sp.get("summary") === "true") {
      const summaries = await getDailySummaries(startDate, endDate, listId);
      return NextResponse.json({ summaries });
    }
    const data = await getDailyRangeView(startDate, endDate, { listId });
    return NextResponse.json(data);
  } catch (err) {
    return handleRouteError(err);
  }
}

const rangeSchema = z.object({
  startDate: calendarDateSchema,
  endDate: calendarDateSchema,
  listId: objectIdSchema.optional(),
});

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { startDate, endDate, listId } = rangeSchema.parse(
      await request.json().catch(() => null)
    );
    const data = await prepareDailyRange(startDate, endDate, { listId });
    return NextResponse.json(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
