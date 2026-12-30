// ============================================================================
// GET /api/breakdown-config — this company's option lists and cut-off times
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/middleware';
import { requireCompanyId } from '@/lib/tenant';
import { getBreakdownConfig } from '@/lib/breakdown-server';
import { errorResponse } from '@/lib/errors';

export const GET = withAuth(async (_req: NextRequest, ctx) => {
  try {
    return NextResponse.json(await getBreakdownConfig(requireCompanyId(ctx.user)));
  } catch (error) {
    return errorResponse(error);
  }
});
