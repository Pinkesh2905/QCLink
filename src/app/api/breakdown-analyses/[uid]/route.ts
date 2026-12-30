// ============================================================================
// GET /api/breakdown-analyses/[uid] — one analysis with its preventive actions
// PUT — update (this is how an "In Progress" analysis gets finished)
// DELETE — Vezapp admin only; reopens the completion
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { requireCompanyId } from '@/lib/tenant';
import { assertCanDelete, findRecord } from '@/lib/breakdown-server';
import { poolQ } from '@/lib/maintenance-server';
import { deleteAnalysis, getPreventiveActions, updateAnalysis } from '@/lib/breakdown-records';
import { updateAnalysisSchema } from '@/validators/breakdown';
import { errorResponse, validationErrorResponse } from '@/lib/errors';
import type { BreakdownAnalysis } from '@/types/db';

export const GET = withAuth(async (_req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    const row = await findRecord<BreakdownAnalysis>('BreakdownAnalyses', 'BDAUID', companyId, uid, 'Breakdown analysis');
    return NextResponse.json({ ...row, actions: await getPreventiveActions(poolQ, companyId, uid) });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    const parsed = updateAnalysisSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const changed = await updateAnalysis(companyId, ctx.user.userId, uid, parsed.data);
    return NextResponse.json({ message: changed ? 'Breakdown analysis updated' : 'No changes detected' });
  } catch (error) {
    return errorResponse(error);
  }
});

export const DELETE = withWriteAuth(async (_req: NextRequest, ctx) => {
  try {
    assertCanDelete(ctx.user.role);
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    await deleteAnalysis(companyId, ctx.user.userId, uid);
    return NextResponse.json({ message: 'Breakdown analysis deleted' });
  } catch (error) {
    return errorResponse(error);
  }
});
