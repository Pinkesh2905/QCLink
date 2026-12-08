// ============================================================================
// GET /api/maintenance-checklists/[checklistUID] — checklist + its check points
// PUT /api/maintenance-checklists/[checklistUID] — update (header and check points together)
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { diffFields, writeAuditDiffs, writeAuditLog } from '@/lib/audit';
import { requireCompanyId } from '@/lib/tenant';
import { enforceFieldPermissions } from '@/lib/field-permissions';
import { computeDueDate } from '@/lib/maintenance';
import { connQ, getPickableEmployee, getSelectableMachine, poolQ } from '@/lib/maintenance-server';
import { updateChecklistSchema } from '@/validators/maintenance-checklist';
import { errorResponse, validationErrorResponse, AppError } from '@/lib/errors';
import type { MaintChecklist, MaintChecklistPoint } from '@/types/db';

const HEADER_FIELDS = [
  'MUID', 'MachineName', 'MachineIdNo', 'Make', 'Department',
  'ChecklistType', 'FrequencyDays', 'ChecklistName', 'RefNo', 'LastMaintenanceDate', 'DueDate',
  'SupervisorEmployeeUID', 'SupervisorName',
];

/** DECIMAL columns come back from MySQL as strings; the forms want numbers. */
function pointsForClient(points: MaintChecklistPoint[]) {
  return points.map((p) => ({
    SrNo: p.SrNo,
    CheckPoint: p.CheckPoint,
    Parameter: p.Parameter,
    DefinedValue: p.DefinedValue,
    DefinedMin: p.DefinedMin === null ? null : Number(p.DefinedMin),
    DefinedMax: p.DefinedMax === null ? null : Number(p.DefinedMax),
  }));
}

export const GET = withAuth(async (_req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { checklistUID } = await ctx.params;

    const [header] = await query<MaintChecklist & { OwnerName: string }>(
      `SELECT c.*, usr.Name AS OwnerName
       FROM MaintChecklists c
       LEFT JOIN Users usr ON c.OwnerUserID = usr.UserID
       WHERE c.CompanyID = ? AND c.ChecklistUID = ?`,
      [companyId, checklistUID]
    );
    if (!header) throw new AppError('Checklist not found', 404);

    const points = await query<MaintChecklistPoint>(
      'SELECT * FROM MaintChecklistPoints WHERE CompanyID = ? AND ChecklistUID = ? ORDER BY SrNo ASC',
      [companyId, checklistUID]
    );

    return NextResponse.json({ ...header, CheckPoints: pointsForClient(points) });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { checklistUID } = await ctx.params;

    const parsed = updateChecklistSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const data = parsed.data;

    const [current] = await query<MaintChecklist>(
      'SELECT * FROM MaintChecklists WHERE CompanyID = ? AND ChecklistUID = ?',
      [companyId, checklistUID]
    );
    if (!current) throw new AppError('Checklist not found', 404);

    // An existing record may keep a machine or supervisor that is now scrapped / inactive; a new pick may not
    const machine = await getSelectableMachine(poolQ, companyId, data.MUID, current.MUID);
    const supervisor = await getPickableEmployee(poolQ, companyId, data.SupervisorEmployeeUID, 'SupervisorEmployeeUID', current.SupervisorEmployeeUID);
    const dueDate = computeDueDate(data.LastMaintenanceDate, data.FrequencyDays);

    const next: Record<string, unknown> = {
      ...current,
      ...machine,
      ChecklistType: data.ChecklistType,
      FrequencyDays: data.FrequencyDays,
      ChecklistName: data.ChecklistName,
      RefNo: data.RefNo,
      LastMaintenanceDate: data.LastMaintenanceDate,
      DueDate: dueDate,
      SupervisorEmployeeUID: supervisor.EmployeeUID,
      SupervisorName: supervisor.EmployeeName,
    };
    const headerDiffs = diffFields(current as unknown as Record<string, unknown>, next, HEADER_FIELDS);

    const existingPoints = pointsForClient(
      await query<MaintChecklistPoint>(
        'SELECT * FROM MaintChecklistPoints WHERE CompanyID = ? AND ChecklistUID = ? ORDER BY SrNo ASC',
        [companyId, checklistUID]
      )
    );
    const newPoints = data.CheckPoints.map((p, i) => ({
      SrNo: i + 1,
      CheckPoint: p.CheckPoint,
      Parameter: p.Parameter,
      DefinedValue: p.DefinedValue,
      DefinedMin: p.DefinedMin,
      DefinedMax: p.DefinedMax,
    }));
    const pointsChanged = JSON.stringify(existingPoints) !== JSON.stringify(newPoints);

    if (headerDiffs.length === 0 && !pointsChanged) {
      return NextResponse.json({ message: 'No changes detected' });
    }
    await enforceFieldPermissions('MaintChecklists', headerDiffs.map((d) => d.field), ctx.user.role);

    await withTransaction(async (conn) => {
      const q = connQ(conn);

      if (headerDiffs.length > 0) {
        await q(
          `UPDATE MaintChecklists SET ${headerDiffs.map((d) => `${d.field} = ?`).join(', ')}, UpdatedAt = NOW()
           WHERE CompanyID = ? AND ChecklistUID = ?`,
          [...headerDiffs.map((d) => next[d.field] ?? null), companyId, checklistUID]
        );
        await writeAuditDiffs(conn, companyId, 'MaintChecklists', checklistUID, headerDiffs, ctx.user.userId);
      }

      if (pointsChanged) {
        await q('DELETE FROM MaintChecklistPoints WHERE CompanyID = ? AND ChecklistUID = ?', [companyId, checklistUID]);
        for (const p of newPoints) {
          await q(
            `INSERT INTO MaintChecklistPoints (CompanyID, ChecklistUID, SrNo, CheckPoint, Parameter, DefinedValue, DefinedMin, DefinedMax, CreatedAt, UpdatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [companyId, checklistUID, p.SrNo, p.CheckPoint, p.Parameter, p.DefinedValue, p.DefinedMin, p.DefinedMax]
          );
        }
        await q('UPDATE MaintChecklists SET UpdatedAt = NOW() WHERE CompanyID = ? AND ChecklistUID = ?', [companyId, checklistUID]);
        await writeAuditLog(conn, [
          {
            companyId,
            tableName: 'MaintChecklistPoints',
            recordId: checklistUID,
            actionType: 'UPDATE',
            fieldName: 'CheckPoints',
            oldValue: `${existingPoints.length} check point${existingPoints.length === 1 ? '' : 's'}`,
            newValue: `${newPoints.length} check point${newPoints.length === 1 ? '' : 's'} (edited)`,
            changedByUserID: ctx.user.userId,
          },
        ]);
      }
    });

    return NextResponse.json({ message: 'Checklist updated successfully' });
  } catch (error) {
    return errorResponse(error);
  }
});
