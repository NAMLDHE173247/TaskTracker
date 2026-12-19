import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { TaskOccurrence } from "@/lib/db/models";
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
    const [workspaces, lists, masteryLevels, totalCount, completedCount] =
      await Promise.all([
        listWorkspaces(true),
        listLists({ includeArchived: true }),
        listMasteryLevels(),
        TaskOccurrence.countDocuments({ occurrenceDate: today }),
        TaskOccurrence.countDocuments({
          occurrenceDate: today,
          isCompleted: true,
        }),
      ]);

    return NextResponse.json({
      workspaces,
      lists,
      masteryLevels,
      todaySummary: {
        completedCount,
        totalCount,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
