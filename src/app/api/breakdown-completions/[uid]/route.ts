// ============================================================================
// GET /api/breakdown-completions/[uid] — one completion with its spares
// PUT — update (refused once analysed); stock moves by the difference only
// DELETE — Vezapp admin only; gives stock back and reopens the request
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { requireCompanyId } from '@/lib/tenant';
import { assertCanDelete, findRecord, getSpares } from '@/lib/breakdown-server';
import { poolQ } from '@/lib/maintenance-server';
import { deleteCompletion, updateCompletion } from '@/lib/breakdown-records';
import { updateCompletionSchema } from '@/validators/breakdown';
import { errorResponse, validationErrorResponse } from '@/lib/errors';
import type { BreakdownCompletion } from '@/types/db';

export const GET = withAuth(async (_req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    const row = await findRecord<BreakdownCompletion>('BreakdownCompletions', 'BDCUID', companyId, uid, 'Breakdown completion');
    return NextResponse.json({ ...row, spares: await getSpares(poolQ, companyId, uid) });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    const parsed = updateCompletionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const { changed, warnings } = await updateCompletion(companyId, ctx.user.userId, uid, parsed.data);
    return NextResponse.json({ message: changed ? 'Breakdown completion updated' : 'No changes detected', warnings });
  } catch (error) {
    return errorResponse(error);
  }
});

export const DELETE = withWriteAuth(async (_req: NextRequest, ctx) => {
  try {
    assertCanDelete(ctx.user.role);
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    await deleteCompletion(companyId, ctx.user.userId, uid);
    return NextResponse.json({ message: 'Breakdown completion deleted' });
  } catch (error) {
    return errorResponse(error);
  }
});
