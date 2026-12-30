// ============================================================================
// GET /api/breakdown-requests/[uid] — one request
// PUT — update (refused once completed)
// DELETE — Vezapp admin only; refused while it has a completion
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { requireCompanyId } from '@/lib/tenant';
import { assertCanDelete, findRecord } from '@/lib/breakdown-server';
import { deleteRequest, updateRequest } from '@/lib/breakdown-records';
import { breakdownRequestSchema } from '@/validators/breakdown';
import { errorResponse, validationErrorResponse } from '@/lib/errors';
import type { BreakdownRequest } from '@/types/db';

export const GET = withAuth(async (_req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    return NextResponse.json(await findRecord<BreakdownRequest>('BreakdownRequests', 'BDRUID', companyId, uid, 'Breakdown request'));
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    const parsed = breakdownRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const changed = await updateRequest(companyId, ctx.user.userId, uid, parsed.data);
    return NextResponse.json({ message: changed ? 'Breakdown request updated' : 'No changes detected' });
  } catch (error) {
    return errorResponse(error);
  }
});

export const DELETE = withWriteAuth(async (_req: NextRequest, ctx) => {
  try {
    assertCanDelete(ctx.user.role);
    const companyId = requireCompanyId(ctx.user);
    const { uid } = await ctx.params;
    await deleteRequest(companyId, ctx.user.userId, uid);
    return NextResponse.json({ message: 'Breakdown request deleted' });
  } catch (error) {
    return errorResponse(error);
  }
});
