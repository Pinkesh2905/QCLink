// ============================================================================
// GET /api/maintenance-reports/[mtrUID] — report with its spares used
// PUT /api/maintenance-reports/[mtrUID] — update the report (the plan task it
//     belongs to cannot be changed)
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { diffFields, writeAuditDiffs, writeAuditLog } from '@/lib/audit';
import { requireCompanyId } from '@/lib/tenant';
import { enforceFieldPermissions } from '@/lib/field-permissions';
import { assertReportFitsPlan, connQ, getPickableEmployee, getSpareItem, poolQ, type SpareItemSnapshot } from '@/lib/maintenance-server';
import { updateReportSchema } from '@/validators/maintenance-report';
import { errorResponse, validationErrorResponse, AppError } from '@/lib/errors';
import type { MaintReportSpare, MaintTaskReport } from '@/types/db';

const FIELDS = ['ReportDate', 'TimeTakenMinutes', 'CompletedByEmployeeUID', 'CompletedByName', 'Remark'];

function sparesForClient(spares: MaintReportSpare[]) {
  return spares.map((s) => ({
    SrNo: s.SrNo,
    ItemUID: s.ItemUID,
    ItemName: s.ItemName,
    CategoryName: s.CategoryName,
    GroupName: s.GroupName,
    UOMName: s.UOMName,
    Qty: Number(s.Qty),
  }));
}

export const GET = withAuth(async (_req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { mtrUID } = await ctx.params;

    const [header] = await query<MaintTaskReport & { OwnerName: string }>(
      `SELECT r.*, usr.Name AS OwnerName
       FROM MaintTaskReports r
       LEFT JOIN Users usr ON r.OwnerUserID = usr.UserID
       WHERE r.CompanyID = ? AND r.MTRUID = ?`,
      [companyId, mtrUID]
    );
    if (!header) throw new AppError('Report not found', 404);

    const spares = await query<MaintReportSpare>(
      'SELECT * FROM MaintReportSpares WHERE CompanyID = ? AND MTRUID = ? ORDER BY SrNo ASC',
      [companyId, mtrUID]
    );
    return NextResponse.json({ ...header, Spares: sparesForClient(spares) });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { mtrUID } = await ctx.params;

    const parsed = updateReportSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const data = parsed.data;

    const [current] = await query<MaintTaskReport>('SELECT * FROM MaintTaskReports WHERE CompanyID = ? AND MTRUID = ?', [companyId, mtrUID]);
    if (!current) throw new AppError('Report not found', 404);

    // measured against the task as it was when the report was saved
    assertReportFitsPlan(data, current);

    const completedBy = await getPickableEmployee(poolQ, companyId, data.CompletedByEmployeeUID, 'CompletedByEmployeeUID', current.CompletedByEmployeeUID);

    const existing = sparesForClient(
      await query<MaintReportSpare>('SELECT * FROM MaintReportSpares WHERE CompanyID = ? AND MTRUID = ? ORDER BY SrNo ASC', [companyId, mtrUID])
    );

    // A spare that was already on the report keeps the details it was saved with; a newly added one is pulled now
    const snapshots: SpareItemSnapshot[] = [];
    for (let i = 0; i < data.Spares.length; i++) {
      const row = data.Spares[i];
      const kept = existing.find((e) => e.ItemUID === row.ItemUID);
      snapshots.push(
        kept
          ? { ItemUID: kept.ItemUID, ItemName: kept.ItemName, CategoryName: kept.CategoryName, GroupName: kept.GroupName, UOMName: kept.UOMName }
          : await getSpareItem(poolQ, companyId, row.ItemUID, `Spares.${i}.ItemUID`)
      );
    }
    const newSpares = data.Spares.map((row, i) => ({ SrNo: i + 1, ...snapshots[i], Qty: row.Qty as number }));
    const sparesChanged =
      JSON.stringify(existing.map((s) => ({ SrNo: s.SrNo, ItemUID: s.ItemUID, Qty: s.Qty }))) !==
      JSON.stringify(newSpares.map((s) => ({ SrNo: s.SrNo, ItemUID: s.ItemUID, Qty: s.Qty })));

    const next: Record<string, unknown> = {
      ...current,
      ReportDate: data.ReportDate,
      TimeTakenMinutes: data.TimeTakenMinutes,
      CompletedByEmployeeUID: completedBy.EmployeeUID,
      CompletedByName: completedBy.EmployeeName,
      Remark: data.Remark,
    };
    const diffs = diffFields(current as unknown as Record<string, unknown>, next, FIELDS);

    if (diffs.length === 0 && !sparesChanged) {
      return NextResponse.json({ message: 'No changes detected' });
    }
    await enforceFieldPermissions('MaintTaskReports', diffs.map((d) => d.field), ctx.user.role);

    await withTransaction(async (conn) => {
      const q = connQ(conn);

      if (diffs.length > 0) {
        await q(
          `UPDATE MaintTaskReports SET ${diffs.map((d) => `${d.field} = ?`).join(', ')}, UpdatedAt = NOW() WHERE CompanyID = ? AND MTRUID = ?`,
          [...diffs.map((d) => next[d.field] ?? null), companyId, mtrUID]
        );
        await writeAuditDiffs(conn, companyId, 'MaintTaskReports', mtrUID, diffs, ctx.user.userId);
      }

      if (sparesChanged) {
        await q('DELETE FROM MaintReportSpares WHERE CompanyID = ? AND MTRUID = ?', [companyId, mtrUID]);
        for (const s of newSpares) {
          await q(
            `INSERT INTO MaintReportSpares (CompanyID, MTRUID, SrNo, ItemUID, ItemName, CategoryName, GroupName, UOMName, Qty, CreatedAt, UpdatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [companyId, mtrUID, s.SrNo, s.ItemUID, s.ItemName, s.CategoryName, s.GroupName, s.UOMName, s.Qty]
          );
        }
        await q('UPDATE MaintTaskReports SET UpdatedAt = NOW() WHERE CompanyID = ? AND MTRUID = ?', [companyId, mtrUID]);
        await writeAuditLog(conn, [
          {
            companyId,
            tableName: 'MaintReportSpares',
            recordId: mtrUID,
            actionType: 'UPDATE',
            fieldName: 'Spares',
            oldValue: `${existing.length} spare${existing.length === 1 ? '' : 's'}`,
            newValue: `${newSpares.length} spare${newSpares.length === 1 ? '' : 's'} (edited)`,
            changedByUserID: ctx.user.userId,
          },
        ]);
      }
    });

    return NextResponse.json({ message: 'Report updated successfully' });
  } catch (error) {
    return errorResponse(error);
  }
});
