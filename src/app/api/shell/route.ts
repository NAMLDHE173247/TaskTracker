import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { getDailySummaries } from "@/lib/services/daily";
import { connectDB } from "@/lib/db/mongoose";
import { getTodayDateString } from "@/lib/domain/dates";
import { handleRouteError } from "@/lib/services/errors";
import {
  listLists,
  listMasteryLevels,
  listWorkspaces,
} from "@/lib/services/hierarchy";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    await connectDB();
    const today = getTodayDateString();
    const [workspaces, lists, masteryLevels, counts] =
      await Promise.all([
        listWorkspaces(true),
        listLists({ includeArchived: true }),
        listMasteryLevels(),
        getDailySummaries(today, today),
      ]);

    return NextResponse.json({
      workspaces,
      lists,
      masteryLevels,
      todaySummary: counts[today] ?? { completedCount: 0, totalCount: 0 },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
