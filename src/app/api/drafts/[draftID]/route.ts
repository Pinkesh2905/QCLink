import { NextRequest, NextResponse } from 'next/server';
import { withWriteAuth } from '@/lib/middleware';
import { AppError, errorResponse, validationErrorResponse } from '@/lib/errors';
import { deleteDraft, draftModule, updateDraft } from '@/lib/drafts-store';
import { draftOwner } from '@/lib/drafts-server';
import { parseDraftId } from '@/lib/drafts';
import { draftContentSchema } from '@/validators/draft';
import type { SessionUser } from '@/types/auth';

/** The draft and its owner; someone else's draft looks exactly like one that does not exist */
async function ownDraft(user: SessionUser, param: string) {
  const id = parseDraftId(param);
  if (id === null || !user.companyId) throw new AppError('Draft not found', 404);
  const moduleCode = await draftModule({ companyId: user.companyId, userId: user.userId }, id);
  if (!moduleCode) throw new AppError('Draft not found', 404);
  return { id, owner: draftOwner(user, moduleCode) };
}

export const PUT = withWriteAuth<{ draftID: string }>(async (req: NextRequest, ctx) => {
  try {
    const { id, owner } = await ownDraft(ctx.user, (await ctx.params).draftID);
    const parsed = draftContentSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return validationErrorResponse(parsed.error.issues);
    await updateDraft(owner, id, parsed.data);
    return NextResponse.json({ id });
  } catch (error) {
    return errorResponse(error);
  }
});

export const DELETE = withWriteAuth<{ draftID: string }>(async (_req: NextRequest, ctx) => {
  try {
    const { id, owner } = await ownDraft(ctx.user, (await ctx.params).draftID);
    await deleteDraft(owner, id);
    return NextResponse.json({ message: 'Draft deleted' });
  } catch (error) {
    return errorResponse(error);
  }
});
