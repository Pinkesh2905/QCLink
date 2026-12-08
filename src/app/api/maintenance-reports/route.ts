// ============================================================================
// GET /api/maintenance-reports — paginated list with search
// POST /api/maintenance-reports — report a planned task as done (MTR01, MTR02 …)
//
// Creating a report is what completes the planned task: in ONE transaction it
// locks the task, refuses a second report for it, copies the task's details onto
// the report, stores the spares used, and marks the task Completed.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { generateUID } from '@/lib/uid';
import { writeAuditLog, writeCreateAudit } from '@/lib/audit';
import { requireCompanyId } from '@/lib/tenant';
import { assertReportFitsPlan, connQ, getPickableEmployee, getSpareItem, poolQ, type SpareItemSnapshot } from '@/lib/maintenance-server';
import { createReportSchema } from '@/validators/maintenance-report';
import { errorResponse, validationErrorResponse, AppError } from '@/lib/errors';
import type { MaintTaskPlan, MaintTaskReport } from '@/types/db';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const url = req.nextUrl;
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(Math.max(1, parseInt(url.searchParams.get('pageSize') || '15', 10) || 15), 200);
    const search = url.searchParams.get('search') || '';
    const muid = url.searchParams.get('muid') || '';
    const sortBy = url.searchParams.get('sortBy') || 'CreatedAt';
    const sortOrder = url.searchParams.get('sortOrder') === 'asc' ? 'ASC' : 'DESC';

    const sortable: Record<string, string> = {
      MTRUID: 'r.MTRUID',
      ReportDate: 'r.ReportDate',
      MTPUID: 'r.MTPUID',
      MachineName: 'r.MachineName',
      CompletedByName: 'r.CompletedByName',
      TimeTakenMinutes: 'r.TimeTakenMinutes',
      CreatedAt: 'r.CreatedAt',
      UpdatedAt: 'r.UpdatedAt',
    };
    const orderCol = sortable[sortBy] || 'r.CreatedAt';

    const conditions: string[] = ['r.CompanyID = ?'];
    const params: unknown[] = [companyId];
    if (muid) {
      conditions.push('r.MUID = ?');
      params.push(muid);
    }
    if (search) {
      conditions.push(
        '(r.MTRUID LIKE ? OR r.MTPUID LIKE ? OR r.MachineName LIKE ? OR r.MachineIdNo LIKE ? OR r.CheckPointDescription LIKE ? OR r.CompletedByName LIKE ?)'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * pageSize;

    const rows = await query<MaintTaskReport & { OwnerName: string; SpareCount: number }>(
      `SELECT r.*, usr.Name AS OwnerName,
              (SELECT COUNT(*) FROM MaintReportSpares s WHERE s.CompanyID = r.CompanyID AND s.MTRUID = r.MTRUID) AS SpareCount
       FROM MaintTaskReports r
       LEFT JOIN Users usr ON r.OwnerUserID = usr.UserID
       ${where}
       ORDER BY ${orderCol} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    const [countRow] = await query<{ total: number }>(`SELECT COUNT(*) AS total FROM MaintTaskReports r ${where}`, params);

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
    const parsed = createReportSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const data = parsed.data;

    const completedBy = await getPickableEmployee(poolQ, companyId, data.CompletedByEmployeeUID, 'CompletedByEmployeeUID');
    const spares: { qty: number; item: SpareItemSnapshot }[] = [];
    for (let i = 0; i < data.Spares.length; i++) {
      spares.push({ qty: data.Spares[i].Qty as number, item: await getSpareItem(poolQ, companyId, data.Spares[i].ItemUID, `Spares.${i}.ItemUID`) });
    }

    const mtrUID = await withTransaction(async (conn) => {
      const q = connQ(conn);

      // Lock the planned task so two people cannot report it at the same moment
      const [plan] = (await q('SELECT * FROM MaintTaskPlans WHERE CompanyID = ? AND MTPUID = ? FOR UPDATE', [
        companyId,
        data.MTPUID,
      ])) as MaintTaskPlan[];
      if (!plan) {
        throw new AppError('The selected plan task was not found.', 400, 'MTPUID');
      }
      if (plan.CompletedByReportUID) {
        throw new AppError(`This task has already been reported (${plan.CompletedByReportUID}).`, 409, 'MTPUID');
      }
      if (plan.TaskStatus !== 'Pending') {
        throw new AppError(
          `This task is marked ${plan.TaskStatus}. Set it back to Pending in Maintenance Task Planning to report it.`,
          409,
          'MTPUID'
        );
      }

      assertReportFitsPlan(data, plan);

      const uid = await generateUID(conn, companyId, 'MTR');

      // The task's details are copied from the task as it is now, inside the lock
      await q(
        `INSERT INTO MaintTaskReports (
           CompanyID, MTRUID, ReportDate, TimeTakenMinutes, CompletedByEmployeeUID, CompletedByName,
           MTPUID, PlanDate, MUID, MachineName, MachineIdNo, Department,
           CheckPointDescription, MaxTimeMinutes, AssignedToName, Remark, OwnerUserID, CreatedAt, UpdatedAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          companyId,
          uid,
          data.ReportDate,
          data.TimeTakenMinutes,
          completedBy.EmployeeUID,
          completedBy.EmployeeName,
          plan.MTPUID,
          plan.PlanDate,
          plan.MUID,
          plan.MachineName,
          plan.MachineIdNo,
          plan.Department,
          plan.CheckPointDescription,
          plan.MaxTimeMinutes,
          plan.AssignedToName,
          data.Remark,
          ctx.user.userId,
        ]
      );

      for (let i = 0; i < spares.length; i++) {
        const s = spares[i];
        await q(
          `INSERT INTO MaintReportSpares (CompanyID, MTRUID, SrNo, ItemUID, ItemName, CategoryName, GroupName, UOMName, Qty, CreatedAt, UpdatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [companyId, uid, i + 1, s.item.ItemUID, s.item.ItemName, s.item.CategoryName, s.item.GroupName, s.item.UOMName, s.qty]
        );
      }

      // Reporting completes the task, and locks it
      await q(
        `UPDATE MaintTaskPlans SET TaskStatus = 'Completed', CompletedByReportUID = ?, UpdatedAt = NOW()
         WHERE CompanyID = ? AND MTPUID = ?`,
        [uid, companyId, plan.MTPUID]
      );

      await writeCreateAudit(conn, companyId, 'MaintTaskReports', uid, ctx.user.userId);
      await writeAuditLog(conn, [
        {
          companyId,
          tableName: 'MaintTaskPlans',
          recordId: plan.MTPUID,
          actionType: 'UPDATE',
          fieldName: 'TaskStatus',
          oldValue: 'Pending',
          newValue: `Completed (report ${uid})`,
          changedByUserID: ctx.user.userId,
        },
      ]);

      return uid;
    });

    return NextResponse.json(
      { message: 'Report saved and the task marked Completed', MTRUID: mtrUID },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error);
  }
});
