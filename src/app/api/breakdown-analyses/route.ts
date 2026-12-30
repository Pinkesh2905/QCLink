// ============================================================================
// GET /api/breakdown-analyses — paginated list with search / status filter
// POST /api/breakdown-analyses — analyse a completed breakdown (BDA01 …)
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { requireCompanyId } from '@/lib/tenant';
import { listRecords } from '@/lib/breakdown-server';
import { createAnalysis } from '@/lib/breakdown-records';
import { createAnalysisSchema } from '@/validators/breakdown';
import { errorResponse, validationErrorResponse } from '@/lib/errors';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    return NextResponse.json(
      await listRecords({
        table: 'BreakdownAnalyses',
        companyId: requireCompanyId(ctx.user),
        req,
        sortable: {
          BDAUID: 't.BDAUID',
          CompletionDate: 't.CompletionDate',
          BDCUID: 't.BDCUID',
          MachineName: 't.MachineName',
          AnalysisStatusLabel: 't.AnalysisStatusLabel',
          FinalActionLabel: 't.FinalActionLabel',
        },
        searchColumns: ['t.BDAUID', 't.BDCUID', 't.BDRUID', 't.MachineName', 't.MachineIdNo', 't.BreakdownDescription', 't.RootCause'],
        statusColumn: 't.AnalysisStatusKey',
        statuses: ['IN_PROGRESS', 'ANALYSIS_DONE'],
      })
    );
  } catch (error) {
    return errorResponse(error);
  }
});

export const POST = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const parsed = createAnalysisSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const { BDCUID, ...data } = parsed.data;
    const uid = await createAnalysis(companyId, ctx.user.userId, BDCUID, data);
    return NextResponse.json({ message: 'Breakdown analysis saved', BDAUID: uid }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
