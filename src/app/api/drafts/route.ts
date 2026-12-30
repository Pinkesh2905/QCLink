import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { errorResponse, validationErrorResponse } from '@/lib/errors';
import { createDraft, listDrafts } from '@/lib/drafts-store';
import { draftOwner } from '@/lib/drafts-server';
import { draftContentSchema } from '@/validators/draft';

// GET /api/drafts?module=MachineMaster — the signed-in person's own drafts
export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const moduleCode = req.nextUrl.searchParams.get('module');
    const owner = draftOwner(ctx.user, moduleCode);
    return NextResponse.json({ data: await listDrafts(owner, moduleCode!) });
  } catch (error) {
    return errorResponse(error);
  }
});

// POST /api/drafts — keep a half-filled form
export const POST = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const body = await req.json().catch(() => null);
    const owner = draftOwner(ctx.user, body?.module);
    const parsed = draftContentSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error.issues);
    const id = await createDraft(owner, body.module, parsed.data);
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
