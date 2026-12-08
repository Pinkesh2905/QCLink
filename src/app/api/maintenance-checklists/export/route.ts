/* eslint-disable @typescript-eslint/no-explicit-any -- CSV export rows are flat, mixed-type records */
// ============================================================================
// GET /api/maintenance-checklists/export — checklists as CSV, one row per check point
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

    const conditions: string[] = ['c.CompanyID = ?'];
    const params: unknown[] = [companyId];
    if (search && !exportAll) {
      conditions.push('(c.ChecklistName LIKE ? OR c.ChecklistUID LIKE ? OR c.MachineName LIKE ? OR c.MachineIdNo LIKE ? OR c.SupervisorName LIKE ? OR c.RefNo LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const rows = await query<Record<string, any>>(
      `SELECT c.*, usr.Name AS OwnerName, p.SrNo, p.CheckPoint, p.Parameter, p.DefinedValue, p.DefinedMin, p.DefinedMax
       FROM MaintChecklists c
       LEFT JOIN MaintChecklistPoints p ON p.CompanyID = c.CompanyID AND p.ChecklistUID = c.ChecklistUID
       LEFT JOIN Users usr ON c.OwnerUserID = usr.UserID
       WHERE ${conditions.join(' AND ')}
       ORDER BY c.ChecklistUID ASC, p.SrNo ASC`,
      params
    );

    const headers = [
      'ChecklistUID', 'MUID', 'MachineName', 'MachineIdNo', 'Make', 'Department', 'ChecklistType', 'FrequencyDays',
      'ChecklistName', 'RefNo', 'LastMaintenanceDate', 'DueDate', 'Supervisor',
      'SrNo', 'CheckPoint', 'Parameter', 'DefinedValue', 'DefinedMin', 'DefinedMax', 'Owner', 'CreatedAt', 'UpdatedAt',
    ];
    const num = (v: unknown) => (v === null || v === undefined ? '' : Number(v));
    const exportRows = rows.map((r) => ({
      ChecklistUID: r.ChecklistUID,
      MUID: r.MUID,
      MachineName: r.MachineName,
      MachineIdNo: r.MachineIdNo,
      Make: r.Make ?? '',
      Department: r.Department,
      ChecklistType: r.ChecklistType,
      FrequencyDays: r.FrequencyDays,
      ChecklistName: r.ChecklistName,
      RefNo: r.RefNo ?? '',
      LastMaintenanceDate: r.LastMaintenanceDate ?? '',
      DueDate: r.DueDate ?? '',
      Supervisor: r.SupervisorName,
      SrNo: r.SrNo ?? '',
      CheckPoint: r.CheckPoint ?? '',
      Parameter: r.Parameter ?? '',
      DefinedValue: r.DefinedValue ?? '',
      DefinedMin: num(r.DefinedMin),
      DefinedMax: num(r.DefinedMax),
      Owner: r.OwnerName ?? '',
      CreatedAt: formatISTForExport(r.CreatedAt),
      UpdatedAt: formatISTForExport(r.UpdatedAt),
    }));

    return new NextResponse(generateCSV(headers, exportRows), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="qclink_maintenance_checklists_${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
});
