// ============================================================================
// GET /api/machines/export — the Machine Master as CSV
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/middleware';
import { query } from '@/lib/db';
import { generateCSV } from '@/lib/csv';
import { formatISTForExport } from '@/lib/datetime';
import { requireCompanyId } from '@/lib/tenant';
import { errorResponse } from '@/lib/errors';
import type { MaintMachine } from '@/types/db';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const url = req.nextUrl;
    const search = url.searchParams.get('search') || '';
    const exportAll = url.searchParams.get('exportAll') === 'true';

    const conditions: string[] = ['m.CompanyID = ?'];
    const params: unknown[] = [companyId];
    if (search && !exportAll) {
      conditions.push('(m.MachineName LIKE ? OR m.MachineIdNo LIKE ? OR m.MUID LIKE ? OR m.Make LIKE ? OR m.Department LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const rows = await query<MaintMachine & { OwnerName: string }>(
      `SELECT m.*, usr.Name AS OwnerName
       FROM MaintMachines m
       LEFT JOIN Users usr ON m.OwnerUserID = usr.UserID
       WHERE ${conditions.join(' AND ')}
       ORDER BY m.MUID ASC`,
      params
    );

    const headers = ['MUID', 'MachineName', 'MachineIdNo', 'Make', 'Department', 'InstallationDate', 'MachineStatus', 'Criticality', 'Remark', 'Owner', 'CreatedAt', 'UpdatedAt'];
    const exportRows = rows.map((r) => ({
      MUID: r.MUID,
      MachineName: r.MachineName,
      MachineIdNo: r.MachineIdNo,
      Make: r.Make ?? '',
      Department: r.Department,
      InstallationDate: r.InstallationDate ?? '',
      MachineStatus: r.MachineStatus,
      Criticality: r.Criticality,
      Remark: r.Remark ?? '',
      Owner: r.OwnerName ?? '',
      CreatedAt: formatISTForExport(r.CreatedAt),
      UpdatedAt: formatISTForExport(r.UpdatedAt),
    }));

    return new NextResponse(generateCSV(headers, exportRows), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="qclink_machines_${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
});
