// ============================================================================
// GET /api/maintenance-plans/[mtpUID] — task plan detail
// PUT /api/maintenance-plans/[mtpUID] — update; refused once a Task Report has completed it
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { diffFields, writeAuditDiffs } from '@/lib/audit';
import { requireCompanyId } from '@/lib/tenant';
import { enforceFieldPermissions } from '@/lib/field-permissions';
import { connQ, getPickableEmployee, getSelectableMachine, poolQ } from '@/lib/maintenance-server';
import { updatePlanSchema } from '@/validators/maintenance-plan';
import { errorResponse, validationErrorResponse, AppError } from '@/lib/errors';
import type { MaintTaskPlan } from '@/types/db';

const FIELDS = [
  'PlanDate', 'MUID', 'MachineName', 'MachineIdNo', 'Make', 'Department',
  'CheckPointDescription', 'MaxTimeMinutes', 'AssignedToEmployeeUID', 'AssignedToName', 'TaskStatus',
];

export const GET = withAuth(async (_req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { mtpUID } = await ctx.params;
    const [row] = await query<MaintTaskPlan & { OwnerName: string }>(
      `SELECT p.*, usr.Name AS OwnerName
       FROM MaintTaskPlans p
       LEFT JOIN Users usr ON p.OwnerUserID = usr.UserID
       WHERE p.CompanyID = ? AND p.MTPUID = ?`,
      [companyId, mtpUID]
    );
    if (!row) throw new AppError('Task plan not found', 404);
    return NextResponse.json(row);
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { mtpUID } = await ctx.params;

    const parsed = updatePlanSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const data = parsed.data;

    const [current] = await query<MaintTaskPlan>('SELECT * FROM MaintTaskPlans WHERE CompanyID = ? AND MTPUID = ?', [companyId, mtpUID]);
    if (!current) throw new AppError('Task plan not found', 404);

    if (current.CompletedByReportUID) {
      throw new AppError(
        `This task was completed by report ${current.CompletedByReportUID} and can no longer be changed.`,
        409
      );
    }

    const machine = await getSelectableMachine(poolQ, companyId, data.MUID, current.MUID);
    const assignee = await getPickableEmployee(poolQ, companyId, data.AssignedToEmployeeUID, 'AssignedToEmployeeUID', current.AssignedToEmployeeUID);

    const next: Record<string, unknown> = {
      ...current,
      ...machine,
      PlanDate: data.PlanDate,
      CheckPointDescription: data.CheckPointDescription,
      MaxTimeMinutes: data.MaxTimeMinutes,
      AssignedToEmployeeUID: assignee.EmployeeUID,
      AssignedToName: assignee.EmployeeName,
      TaskStatus: data.TaskStatus,
    };
    const diffs = diffFields(current as unknown as Record<string, unknown>, next, FIELDS);
    if (diffs.length === 0) {
      return NextResponse.json({ message: 'No changes detected' });
    }
    await enforceFieldPermissions('MaintTaskPlans', diffs.map((d) => d.field), ctx.user.role);

    await withTransaction(async (conn) => {
      const q = connQ(conn);
      // Lock the row and make sure no report completed it while this edit was being made
      const [locked] = await q('SELECT CompletedByReportUID FROM MaintTaskPlans WHERE CompanyID = ? AND MTPUID = ? FOR UPDATE', [companyId, mtpUID]);
      if (locked?.CompletedByReportUID) {
        throw new AppError(`This task was completed by report ${locked.CompletedByReportUID} and can no longer be changed.`, 409);
      }
      await q(
        `UPDATE MaintTaskPlans SET ${diffs.map((d) => `${d.field} = ?`).join(', ')}, UpdatedAt = NOW() WHERE CompanyID = ? AND MTPUID = ?`,
        [...diffs.map((d) => next[d.field] ?? null), companyId, mtpUID]
      );
      await writeAuditDiffs(conn, companyId, 'MaintTaskPlans', mtpUID, diffs, ctx.user.userId);
    });

    return NextResponse.json({ message: 'Task plan updated successfully' });
  } catch (error) {
    return errorResponse(error);
  }
});
