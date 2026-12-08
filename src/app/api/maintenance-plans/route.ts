// ============================================================================
// GET /api/maintenance-plans — paginated list with search / filters
//     (?forReport=true: only tasks still waiting to be reported — what the report form picks from)
// POST /api/maintenance-plans — plan a maintenance task (MTP01, MTP02 …)
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { generateUID } from '@/lib/uid';
import { writeCreateAudit } from '@/lib/audit';
import { requireCompanyId } from '@/lib/tenant';
import { TASK_STATUSES } from '@/lib/maintenance';
import { connQ, getPickableEmployee, getSelectableMachine, poolQ } from '@/lib/maintenance-server';
import { createPlanSchema } from '@/validators/maintenance-plan';
import { errorResponse, validationErrorResponse } from '@/lib/errors';
import type { MaintTaskPlan } from '@/types/db';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const url = req.nextUrl;
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(Math.max(1, parseInt(url.searchParams.get('pageSize') || '15', 10) || 15), 200);
    const search = url.searchParams.get('search') || '';
    const status = url.searchParams.get('status') || '';
    const muid = url.searchParams.get('muid') || '';
    const forReport = url.searchParams.get('forReport') === 'true';
    const sortBy = url.searchParams.get('sortBy') || 'CreatedAt';
    const sortOrder = url.searchParams.get('sortOrder') === 'asc' ? 'ASC' : 'DESC';

    const sortable: Record<string, string> = {
      MTPUID: 'p.MTPUID',
      PlanDate: 'p.PlanDate',
      MachineName: 'p.MachineName',
      AssignedToName: 'p.AssignedToName',
      MaxTimeMinutes: 'p.MaxTimeMinutes',
      TaskStatus: 'p.TaskStatus',
      CreatedAt: 'p.CreatedAt',
      UpdatedAt: 'p.UpdatedAt',
    };
    const orderCol = sortable[sortBy] || 'p.CreatedAt';

    const conditions: string[] = ['p.CompanyID = ?'];
    const params: unknown[] = [companyId];

    if (forReport) {
      conditions.push("p.TaskStatus = 'Pending' AND p.CompletedByReportUID IS NULL");
    } else if (status && (TASK_STATUSES as readonly string[]).includes(status)) {
      conditions.push('p.TaskStatus = ?');
      params.push(status);
    }
    if (muid) {
      conditions.push('p.MUID = ?');
      params.push(muid);
    }
    if (search) {
      conditions.push(
        '(p.MTPUID LIKE ? OR p.MachineName LIKE ? OR p.MachineIdNo LIKE ? OR p.CheckPointDescription LIKE ? OR p.AssignedToName LIKE ?)'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * pageSize;

    const rows = await query<MaintTaskPlan & { OwnerName: string }>(
      `SELECT p.*, usr.Name AS OwnerName
       FROM MaintTaskPlans p
       LEFT JOIN Users usr ON p.OwnerUserID = usr.UserID
       ${where}
       ORDER BY ${orderCol} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    const [countRow] = await query<{ total: number }>(`SELECT COUNT(*) AS total FROM MaintTaskPlans p ${where}`, params);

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
    const parsed = createPlanSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const data = parsed.data;

    const machine = await getSelectableMachine(poolQ, companyId, data.MUID);
    const assignee = await getPickableEmployee(poolQ, companyId, data.AssignedToEmployeeUID, 'AssignedToEmployeeUID');

    const mtpUID = await withTransaction(async (conn) => {
      const uid = await generateUID(conn, companyId, 'MTP');
      await connQ(conn)(
        `INSERT INTO MaintTaskPlans (
           CompanyID, MTPUID, PlanDate, MUID, MachineName, MachineIdNo, Make, Department,
           CheckPointDescription, MaxTimeMinutes, AssignedToEmployeeUID, AssignedToName,
           TaskStatus, OwnerUserID, CreatedAt, UpdatedAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          companyId,
          uid,
          data.PlanDate,
          machine.MUID,
          machine.MachineName,
          machine.MachineIdNo,
          machine.Make,
          machine.Department,
          data.CheckPointDescription,
          data.MaxTimeMinutes,
          assignee.EmployeeUID,
          assignee.EmployeeName,
          data.TaskStatus,
          ctx.user.userId,
        ]
      );
      await writeCreateAudit(conn, companyId, 'MaintTaskPlans', uid, ctx.user.userId);
      return uid;
    });

    return NextResponse.json({ message: 'Task planned successfully', MTPUID: mtpUID }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
