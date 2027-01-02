import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { objectIdSchema } from "@/lib/domain/validation";
import { previewAiStructureUpdate } from "@/lib/services/ai-structure-update";
import { handleRouteError } from "@/lib/services/errors";

const reqSchema = z
  .object({
    listId: objectIdSchema,
    rawText: z.string().min(1),
  })
  .strict();

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = reqSchema.parse(await request.json());
    const preview = await previewAiStructureUpdate(body.listId, body.rawText);
    return NextResponse.json(preview);
  } catch (err) {
    return handleRouteError(err);
  }
}
