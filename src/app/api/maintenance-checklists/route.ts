// ============================================================================
// GET /api/maintenance-checklists — paginated list with search / filters
// POST /api/maintenance-checklists — create a checklist with its check points (CH01, CH02 …)
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { generateUID } from '@/lib/uid';
import { writeCreateAudit } from '@/lib/audit';
import { requireCompanyId } from '@/lib/tenant';
import { todayIST } from '@/lib/plans';
import { CHECKLIST_TYPES, computeDueDate } from '@/lib/maintenance';
import { connQ, getPickableEmployee, getSelectableMachine, poolQ } from '@/lib/maintenance-server';
import { createChecklistSchema } from '@/validators/maintenance-checklist';
import { errorResponse, validationErrorResponse } from '@/lib/errors';
import type { MaintChecklist } from '@/types/db';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const url = req.nextUrl;
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(Math.max(1, parseInt(url.searchParams.get('pageSize') || '15', 10) || 15), 200);
    const search = url.searchParams.get('search') || '';
    const type = url.searchParams.get('type') || '';
    const muid = url.searchParams.get('muid') || '';
    const due = url.searchParams.get('due') || '';
    const sortBy = url.searchParams.get('sortBy') || 'CreatedAt';
    const sortOrder = url.searchParams.get('sortOrder') === 'asc' ? 'ASC' : 'DESC';

    const sortable: Record<string, string> = {
      ChecklistUID: 'c.ChecklistUID',
      ChecklistName: 'c.ChecklistName',
      MachineName: 'c.MachineName',
      ChecklistType: 'c.ChecklistType',
      FrequencyDays: 'c.FrequencyDays',
      DueDate: 'c.DueDate',
      SupervisorName: 'c.SupervisorName',
      CreatedAt: 'c.CreatedAt',
      UpdatedAt: 'c.UpdatedAt',
    };
    const orderCol = sortable[sortBy] || 'c.CreatedAt';

    const conditions: string[] = ['c.CompanyID = ?'];
    const params: unknown[] = [companyId];

    if (type && (CHECKLIST_TYPES as readonly string[]).includes(type)) {
      conditions.push('c.ChecklistType = ?');
      params.push(type);
    }
    if (muid) {
      conditions.push('c.MUID = ?');
      params.push(muid);
    }
    if (due === 'overdue') {
      conditions.push('c.DueDate IS NOT NULL AND c.DueDate < ?');
      params.push(todayIST());
    }
    if (search) {
      conditions.push(
        '(c.ChecklistName LIKE ? OR c.ChecklistUID LIKE ? OR c.MachineName LIKE ? OR c.MachineIdNo LIKE ? OR c.SupervisorName LIKE ? OR c.RefNo LIKE ?)'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * pageSize;

    const rows = await query<MaintChecklist & { OwnerName: string; PointCount: number }>(
      `SELECT c.*, usr.Name AS OwnerName,
              (SELECT COUNT(*) FROM MaintChecklistPoints p WHERE p.CompanyID = c.CompanyID AND p.ChecklistUID = c.ChecklistUID) AS PointCount
       FROM MaintChecklists c
       LEFT JOIN Users usr ON c.OwnerUserID = usr.UserID
       ${where}
       ORDER BY ${orderCol} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    const [countRow] = await query<{ total: number }>(`SELECT COUNT(*) AS total FROM MaintChecklists c ${where}`, params);

    return NextResponse.json({
      data: rows,
      total: countRow.total,
      page,
      pageSize,
      totalPages: Math.ceil(countRow.total / pageSize),
    });
  } catch (error) {
    return errorResponse(error);
  }
});

export const POST = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const parsed = createChecklistSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const data = parsed.data;

    // The pulled fields come from the Machine Master / Employee Master, never from the browser
    const machine = await getSelectableMachine(poolQ, companyId, data.MUID);
    const supervisor = await getPickableEmployee(poolQ, companyId, data.SupervisorEmployeeUID, 'SupervisorEmployeeUID');
    const dueDate = computeDueDate(data.LastMaintenanceDate, data.FrequencyDays);

    const checklistUID = await withTransaction(async (conn) => {
      const uid = await generateUID(conn, companyId, 'CH');
      const q = connQ(conn);

      await q(
        `INSERT INTO MaintChecklists (
           CompanyID, ChecklistUID, MUID, MachineName, MachineIdNo, Make, Department,
           ChecklistType, FrequencyDays, ChecklistName, RefNo, LastMaintenanceDate, DueDate,
           SupervisorEmployeeUID, SupervisorName, OwnerUserID, CreatedAt, UpdatedAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          companyId,
          uid,
          machine.MUID,
          machine.MachineName,
          machine.MachineIdNo,
          machine.Make,
          machine.Department,
          data.ChecklistType,
          data.FrequencyDays,
          data.ChecklistName,
          data.RefNo,
          data.LastMaintenanceDate,
          dueDate,
          supervisor.EmployeeUID,
          supervisor.EmployeeName,
          ctx.user.userId,
        ]
      );

      for (let i = 0; i < data.CheckPoints.length; i++) {
        const p = data.CheckPoints[i];
        await q(
          `INSERT INTO MaintChecklistPoints (CompanyID, ChecklistUID, SrNo, CheckPoint, Parameter, DefinedValue, DefinedMin, DefinedMax, CreatedAt, UpdatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [companyId, uid, i + 1, p.CheckPoint, p.Parameter, p.DefinedValue, p.DefinedMin, p.DefinedMax]
        );
      }

      await writeCreateAudit(conn, companyId, 'MaintChecklists', uid, ctx.user.userId);
      return uid;
    });

    return NextResponse.json({ message: 'Checklist created successfully', ChecklistUID: checklistUID }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
