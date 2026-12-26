import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { DailyDraft } from "@/lib/db/models/DailyDraft";
import { connectDB } from "@/lib/db/mongoose";
import { calendarDateSchema } from "@/lib/domain/validation";
import { ConflictError, handleRouteError } from "@/lib/services/errors";

const draftSchema = z.object({
  date: calendarDateSchema,
  content: z.string().max(100_000),
  revision: z.number().int().nonnegative(),
});

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const date = calendarDateSchema.parse(request.nextUrl.searchParams.get("date"));
    await connectDB();
    const draft = await DailyDraft.findById(date).lean();
    return NextResponse.json(
      { date, content: draft?.content ?? "", revision: draft?.revision ?? 0 },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PUT(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { date, content, revision } = draftSchema.parse(await request.json().catch(() => null));
    await connectDB();
    // An existing date with a different revision must never be overwritten.
    const result = await DailyDraft.updateOne(
      { _id: date, revision },
      { $set: { content }, $inc: { revision: 1 } },
      { upsert: revision === 0 }
    );
    if (!result.matchedCount && !result.upsertedCount) {
      throw new ConflictError("Nháp đã được chỉnh sửa ở nơi khác.");
    }
    return NextResponse.json({ date, revision: revision + 1 });
  } catch (err) {
    return handleRouteError(err);
  }
}
