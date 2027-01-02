import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { objectIdSchema } from "@/lib/domain/validation";
import {
  applyAiProgressUpdate,
  progressApplyBodySchema,
} from "@/lib/services/ai-progress-update";
import { handleRouteError } from "@/lib/services/errors";

const reqSchema = progressApplyBodySchema
  .extend({
    listId: objectIdSchema,
  })
  .strict();

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = reqSchema.parse(await request.json());
    const result = await applyAiProgressUpdate(body.listId, body.payload, {
      overrides: body.overrides,
      allowDuplicateSession: body.allowDuplicateSession,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
