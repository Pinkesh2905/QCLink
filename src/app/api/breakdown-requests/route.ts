// ============================================================================
// GET /api/breakdown-requests — paginated list with search / status filter
//     (?forCompletion=true: only breakdowns still waiting for a completion)
// POST /api/breakdown-requests — raise a request (BDREQ01, BDREQ02 …)
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { requireCompanyId } from '@/lib/tenant';
import { listRecords } from '@/lib/breakdown-server';
import { createRequest } from '@/lib/breakdown-records';
import { ENTRY_BREAKDOWN, STATUS_COMPLETED, STATUS_SUBMITTED } from '@/lib/breakdown';
import { breakdownRequestSchema } from '@/validators/breakdown';
import { errorResponse, validationErrorResponse } from '@/lib/errors';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const forCompletion = req.nextUrl.searchParams.get('forCompletion') === 'true';
    return NextResponse.json(
      await listRecords({
        table: 'BreakdownRequests',
        companyId: requireCompanyId(ctx.user),
        req,
        sortable: {
          BDRUID: 't.BDRUID',
          BDDate: 't.BDDate',
          EntryOfLabel: 't.EntryOfLabel',
          MachineName: 't.MachineName',
          Department: 't.Department',
          ShiftLabel: 't.ShiftLabel',
          CriticalityLabels: 't.CriticalityLabels',
          RaisedByName: 't.RaisedByName',
          Status: 't.Status',
        },
        searchColumns: ['t.BDRUID', 't.EntryOfLabel', 't.MachineName', 't.MachineIdNo', 't.Department', 't.RaisedByName', 't.Nature'],
        statusColumn: 't.Status',
        statuses: [STATUS_SUBMITTED, STATUS_COMPLETED],
        extra: forCompletion ? [`t.EntryOfKey = '${ENTRY_BREAKDOWN}'`, `t.Status = '${STATUS_SUBMITTED}'`] : [],
      })
    );
  } catch (error) {
    return errorResponse(error);
  }
});

export const POST = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const parsed = breakdownRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const uid = await createRequest(companyId, ctx.user.userId, parsed.data);
    return NextResponse.json({ message: 'Breakdown request saved', BDRUID: uid }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
