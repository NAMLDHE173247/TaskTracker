import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { objectIdSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  previewAiProgressUpdate,
  previewAiStructureUpdate,
} from "@/lib/services/ai-update";

const reqSchema = z.object({
  listId: objectIdSchema,
  rawText: z.string().min(1),
  mode: z.enum(["progress", "structure"]).optional(),
});

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = reqSchema.parse(await request.json());
    const preview =
      body.mode === "structure"
        ? await previewAiStructureUpdate(body.listId, body.rawText)
        : await previewAiProgressUpdate(body.listId, body.rawText);
    return NextResponse.json(preview);
  } catch (err) {
    return handleRouteError(err);
  }
}
