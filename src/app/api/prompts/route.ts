import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { handleRouteError } from "@/lib/services/errors";
import {
  createPromptTemplate,
  listPromptTemplates,
} from "@/lib/services/prompts";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  domain: z.string().trim().max(60).optional(),
  description: z.string().max(1000).optional(),
  systemPrompt: z.string().max(20000).optional(),
  startSessionPrompt: z.string().max(20000).optional(),
  endSessionPrompt: z.string().max(20000).optional(),
});

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const prompts = await listPromptTemplates();
    return NextResponse.json({ prompts });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createSchema.parse(await request.json());
    const prompt = await createPromptTemplate(body);
    return NextResponse.json({ prompt }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
