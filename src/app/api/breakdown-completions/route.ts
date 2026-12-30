// ============================================================================
// GET /api/breakdown-completions — paginated list with search / status filter
//     (?forAnalysis=true: only completions still waiting for an analysis)
// POST /api/breakdown-completions — complete a breakdown (BDC01 …); takes spares out of stock
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { requireCompanyId } from '@/lib/tenant';
import { listRecords } from '@/lib/breakdown-server';
import { createCompletion } from '@/lib/breakdown-records';
import { STATUS_SUBMITTED } from '@/lib/breakdown';
import { createCompletionSchema } from '@/validators/breakdown';
import { errorResponse, validationErrorResponse } from '@/lib/errors';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const forAnalysis = req.nextUrl.searchParams.get('forAnalysis') === 'true';
    return NextResponse.json(
      await listRecords({
        table: 'BreakdownCompletions',
        companyId: requireCompanyId(ctx.user),
        req,
        sortable: {
          BDCUID: 't.BDCUID',
          CompletionDate: 't.CompletionDate',
          BDRUID: 't.BDRUID',
          MachineName: 't.MachineName',
          CategoryLabel: 't.CategoryLabel',
          DoneByName: 't.DoneByName',
          DurationMinutes: 't.DurationMinutes',
          Status: 't.Status',
        },
        searchColumns: ['t.BDCUID', 't.BDRUID', 't.MachineName', 't.MachineIdNo', 't.CategoryLabel', 't.DoneByName', 't.BreakdownDescription'],
        statusColumn: 't.Status',
        statuses: [STATUS_SUBMITTED, 'IN_PROGRESS', 'ANALYSIS_DONE'],
        extra: forAnalysis ? [`t.Status = '${STATUS_SUBMITTED}'`] : [],
      })
    );
  } catch (error) {
    return errorResponse(error);
  }
});

export const POST = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const parsed = createCompletionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const { BDRUID, ...data } = parsed.data;
    const { uid, warnings } = await createCompletion(companyId, ctx.user.userId, BDRUID, data);
    return NextResponse.json({ message: 'Breakdown completion saved', BDCUID: uid, warnings }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
