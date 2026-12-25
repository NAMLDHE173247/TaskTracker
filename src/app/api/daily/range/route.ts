import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { getTodayDateString } from "@/lib/domain/dates";
import { handleRouteError } from "@/lib/services/errors";
import { getDailyRangeView } from "@/lib/services/daily";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const sp = request.nextUrl.searchParams;
    const startDate = sp.get("startDate") || getTodayDateString();
    const endDate = sp.get("endDate") || startDate;
    const listId = sp.get("listId") || undefined;
    const data = await getDailyRangeView(startDate, endDate, { listId });
    return NextResponse.json(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
