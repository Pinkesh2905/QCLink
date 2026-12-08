/* eslint-disable @typescript-eslint/no-explicit-any -- CSV export rows are flat, mixed-type records */
// ============================================================================
// GET /api/maintenance-reports/export — task reports as CSV, one row per spare used
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/middleware';
import { query } from '@/lib/db';
import { generateCSV } from '@/lib/csv';
import { formatISTForExport } from '@/lib/datetime';
import { requireCompanyId } from '@/lib/tenant';
import { errorResponse } from '@/lib/errors';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const url = req.nextUrl;
    const search = url.searchParams.get('search') || '';
    const exportAll = url.searchParams.get('exportAll') === 'true';

    const conditions: string[] = ['r.CompanyID = ?'];
    const params: unknown[] = [companyId];
    if (search && !exportAll) {
      conditions.push('(r.MTRUID LIKE ? OR r.MTPUID LIKE ? OR r.MachineName LIKE ? OR r.MachineIdNo LIKE ? OR r.CheckPointDescription LIKE ? OR r.CompletedByName LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const rows = await query<Record<string, any>>(
      `SELECT r.*, usr.Name AS OwnerName, s.SrNo, s.ItemUID, s.ItemName, s.CategoryName, s.GroupName, s.UOMName, s.Qty
       FROM MaintTaskReports r
       LEFT JOIN MaintReportSpares s ON s.CompanyID = r.CompanyID AND s.MTRUID = r.MTRUID
       LEFT JOIN Users usr ON r.OwnerUserID = usr.UserID
       WHERE ${conditions.join(' AND ')}
       ORDER BY r.MTRUID ASC, s.SrNo ASC`,
      params
    );

    const headers = [
      'MTRUID', 'ReportDate', 'TimeTakenMinutes', 'CompletedBy', 'MTPUID', 'PlanDate', 'MUID', 'MachineName', 'MachineIdNo',
      'Department', 'CheckPointDescription', 'MaxTimeMinutes', 'AssignedTo', 'Remark',
      'SpareSrNo', 'ItemUID', 'ItemName', 'Category', 'Group', 'Unit', 'Qty', 'Owner', 'CreatedAt', 'UpdatedAt',
    ];
    const exportRows = rows.map((r) => ({
      MTRUID: r.MTRUID,
      ReportDate: r.ReportDate,
      TimeTakenMinutes: r.TimeTakenMinutes,
      CompletedBy: r.CompletedByName,
      MTPUID: r.MTPUID,
      PlanDate: r.PlanDate,
      MUID: r.MUID,
      MachineName: r.MachineName,
      MachineIdNo: r.MachineIdNo,
      Department: r.Department,
      CheckPointDescription: r.CheckPointDescription,
      MaxTimeMinutes: r.MaxTimeMinutes,
      AssignedTo: r.AssignedToName,
      Remark: r.Remark ?? '',
      SpareSrNo: r.SrNo ?? '',
      ItemUID: r.ItemUID ?? '',
      ItemName: r.ItemName ?? '',
      Category: r.CategoryName ?? '',
      Group: r.GroupName ?? '',
      Unit: r.UOMName ?? '',
      Qty: r.Qty === null || r.Qty === undefined ? '' : Number(r.Qty),
      Owner: r.OwnerName ?? '',
      CreatedAt: formatISTForExport(r.CreatedAt),
      UpdatedAt: formatISTForExport(r.UpdatedAt),
    }));

    return new NextResponse(generateCSV(headers, exportRows), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="qclink_maintenance_reports_${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
});
