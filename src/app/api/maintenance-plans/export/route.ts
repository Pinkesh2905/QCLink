// ============================================================================
// GET /api/maintenance-plans/export — task plans as CSV
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/middleware';
import { query } from '@/lib/db';
import { generateCSV } from '@/lib/csv';
import { formatISTForExport } from '@/lib/datetime';
import { requireCompanyId } from '@/lib/tenant';
import { errorResponse } from '@/lib/errors';
import type { MaintTaskPlan } from '@/types/db';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const url = req.nextUrl;
    const search = url.searchParams.get('search') || '';
    const exportAll = url.searchParams.get('exportAll') === 'true';

    const conditions: string[] = ['p.CompanyID = ?'];
    const params: unknown[] = [companyId];
    if (search && !exportAll) {
      conditions.push('(p.MTPUID LIKE ? OR p.MachineName LIKE ? OR p.MachineIdNo LIKE ? OR p.CheckPointDescription LIKE ? OR p.AssignedToName LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const rows = await query<MaintTaskPlan & { OwnerName: string }>(
      `SELECT p.*, usr.Name AS OwnerName
       FROM MaintTaskPlans p
       LEFT JOIN Users usr ON p.OwnerUserID = usr.UserID
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.MTPUID ASC`,
      params
    );

    const headers = [
      'MTPUID', 'PlanDate', 'MUID', 'MachineName', 'MachineIdNo', 'Make', 'Department', 'CheckPointDescription',
      'MaxTimeMinutes', 'AssignedTo', 'TaskStatus', 'CompletedByReport', 'Owner', 'CreatedAt', 'UpdatedAt',
    ];
    const exportRows = rows.map((r) => ({
      MTPUID: r.MTPUID,
      PlanDate: r.PlanDate,
      MUID: r.MUID,
      MachineName: r.MachineName,
      MachineIdNo: r.MachineIdNo,
      Make: r.Make ?? '',
      Department: r.Department,
      CheckPointDescription: r.CheckPointDescription,
      MaxTimeMinutes: r.MaxTimeMinutes,
      AssignedTo: r.AssignedToName,
      TaskStatus: r.TaskStatus,
      CompletedByReport: r.CompletedByReportUID ?? '',
      Owner: r.OwnerName ?? '',
      CreatedAt: formatISTForExport(r.CreatedAt),
      UpdatedAt: formatISTForExport(r.UpdatedAt),
    }));

    return new NextResponse(generateCSV(headers, exportRows), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="qclink_maintenance_plans_${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
});
