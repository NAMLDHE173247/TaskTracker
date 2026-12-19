import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { objectIdSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { applyAiProgressUpdate } from "@/lib/services/ai-update";

const applySchema = z.object({
  listId: objectIdSchema,
  payload: z.any(),
});

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = applySchema.parse(await request.json());
    const result = await applyAiProgressUpdate(body.listId, body.payload);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
