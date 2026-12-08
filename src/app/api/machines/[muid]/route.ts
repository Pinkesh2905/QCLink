// ============================================================================
// GET /api/machines/[muid] — machine detail (caller's company only)
// PUT /api/machines/[muid] — update the machine; its new name / ID / make / department
//     is carried onto the checklists, task plans and task reports made for it
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { diffFields, writeAuditDiffs } from '@/lib/audit';
import { requireCompanyId } from '@/lib/tenant';
import { enforceFieldPermissions } from '@/lib/field-permissions';
import { cascadeMachineChange } from '@/lib/maintenance-server';
import { updateMachineSchema } from '@/validators/machine';
import { errorResponse, validationErrorResponse, AppError } from '@/lib/errors';
import type { MaintMachine } from '@/types/db';

const EDITABLE = ['MachineName', 'MachineIdNo', 'Make', 'Department', 'InstallationDate', 'MachineStatus', 'Criticality', 'Remark'];

export const GET = withAuth(async (_req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { muid } = await ctx.params;
    const [row] = await query<MaintMachine & { OwnerName: string }>(
      `SELECT m.*, usr.Name AS OwnerName
       FROM MaintMachines m
       LEFT JOIN Users usr ON m.OwnerUserID = usr.UserID
       WHERE m.CompanyID = ? AND m.MUID = ?`,
      [companyId, muid]
    );
    if (!row) throw new AppError('Machine not found', 404);
    return NextResponse.json(row);
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const { muid } = await ctx.params;

    const parsed = updateMachineSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const data = parsed.data;

    const [current] = await query<MaintMachine>('SELECT * FROM MaintMachines WHERE CompanyID = ? AND MUID = ?', [companyId, muid]);
    if (!current) throw new AppError('Machine not found', 404);

    const next: Record<string, unknown> = { ...current };
    for (const field of EDITABLE) next[field] = (data as Record<string, unknown>)[field] ?? null;

    const diffs = diffFields(current as unknown as Record<string, unknown>, next, EDITABLE);
    if (diffs.length === 0) {
      return NextResponse.json({ message: 'No changes detected' });
    }
    await enforceFieldPermissions('MaintMachines', diffs.map((d) => d.field), ctx.user.role);

    const taken = new AppError(
      `A machine with the identification number "${data.MachineIdNo}" already exists.`,
      409,
      'MachineIdNo'
    );

    let updatedRecords = 0;
    await withTransaction(async (conn) => {
      if (diffs.some((d) => d.field === 'MachineIdNo')) {
        const [dupes] = (await conn.execute(
          'SELECT MUID FROM MaintMachines WHERE CompanyID = ? AND LOWER(MachineIdNo) = LOWER(?) AND MUID <> ? LIMIT 1',
          [companyId, data.MachineIdNo, muid]
        )) as [Array<{ MUID: string }>, unknown];
        if (dupes.length > 0) throw taken;
      }

      await conn.execute(
        `UPDATE MaintMachines SET ${diffs.map((d) => `${d.field} = ?`).join(', ')}, UpdatedAt = NOW()
         WHERE CompanyID = ? AND MUID = ?`,
        [...diffs.map((d) => next[d.field] ?? null), companyId, muid] as (string | number | null)[]
      );
      await writeAuditDiffs(conn, companyId, 'MaintMachines', muid, diffs, ctx.user.userId);

      updatedRecords = await cascadeMachineChange(conn, companyId, current, next as unknown as MaintMachine, ctx.user.userId);
    });

    return NextResponse.json({
      message:
        updatedRecords > 0
          ? `Machine updated (${updatedRecords} checklist / plan / report record${updatedRecords === 1 ? '' : 's'} refreshed)`
          : 'Machine updated successfully',
    });
  } catch (error) {
    return errorResponse(error);
  }
});
