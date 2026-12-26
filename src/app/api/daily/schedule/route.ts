import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { handleRouteError } from "@/lib/services/errors";
import { runSchedule, scheduleSchema } from "@/lib/services/schedule";

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const parsed = scheduleSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const index = issue.path[1];
      const label = typeof index === "number" ? "Dòng " + (index + 1) + " · " : "";
      return NextResponse.json({
        error: label + "Kiểm tra " + String(issue.path.at(-1) || "dữ liệu") + " và định dạng JSON. Dùng ngày YYYY-MM-DD và giờ HH:mm.",
      }, { status: 400 });
    }
    return NextResponse.json(await runSchedule(parsed.data));
  } catch (err) {
    return handleRouteError(err);
  }
}
