import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { objectIdSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { previewAiProgressUpdate } from "@/lib/services/ai-update";

const reqSchema = z.object({
  listId: objectIdSchema,
  rawText: z.string().min(1),
});

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = reqSchema.parse(await request.json());
    const preview = await previewAiProgressUpdate(body.listId, body.rawText);
    return NextResponse.json(preview);
  } catch (err) {
    return handleRouteError(err);
  }
}
