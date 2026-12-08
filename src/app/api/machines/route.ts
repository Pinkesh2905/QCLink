// ============================================================================
// GET /api/machines — paginated list with search / sort / status filter
//     (?selectable=true leaves out scrapped machines — what the machine pickers use)
// POST /api/machines — create a machine (MUID01, MUID02 …)
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, withWriteAuth } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { generateUID } from '@/lib/uid';
import { writeCreateAudit } from '@/lib/audit';
import { requireCompanyId } from '@/lib/tenant';
import { MACHINE_STATUSES } from '@/lib/maintenance';
import { createMachineSchema } from '@/validators/machine';
import { errorResponse, validationErrorResponse, AppError } from '@/lib/errors';
import type { MaintMachine } from '@/types/db';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const url = req.nextUrl;
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(Math.max(1, parseInt(url.searchParams.get('pageSize') || '15', 10) || 15), 200);
    const search = url.searchParams.get('search') || '';
    const status = url.searchParams.get('status') || '';
    const selectable = url.searchParams.get('selectable') === 'true';
    const sortBy = url.searchParams.get('sortBy') || 'CreatedAt';
    const sortOrder = url.searchParams.get('sortOrder') === 'asc' ? 'ASC' : 'DESC';

    const sortable: Record<string, string> = {
      MUID: 'm.MUID',
      MachineName: 'm.MachineName',
      MachineIdNo: 'm.MachineIdNo',
      Make: 'm.Make',
      Department: 'm.Department',
      MachineStatus: 'm.MachineStatus',
      Criticality: 'm.Criticality',
      InstallationDate: 'm.InstallationDate',
      CreatedAt: 'm.CreatedAt',
      UpdatedAt: 'm.UpdatedAt',
    };
    const orderCol = sortable[sortBy] || 'm.CreatedAt';

    const conditions: string[] = ['m.CompanyID = ?'];
    const params: unknown[] = [companyId];

    if (selectable) conditions.push("m.MachineStatus <> 'Scrapped'");
    if (status && (MACHINE_STATUSES as readonly string[]).includes(status)) {
      conditions.push('m.MachineStatus = ?');
      params.push(status);
    }
    if (search) {
      conditions.push('(m.MachineName LIKE ? OR m.MachineIdNo LIKE ? OR m.MUID LIKE ? OR m.Make LIKE ? OR m.Department LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * pageSize;

    const rows = await query<MaintMachine & { OwnerName: string }>(
      `SELECT m.*, usr.Name AS OwnerName
       FROM MaintMachines m
       LEFT JOIN Users usr ON m.OwnerUserID = usr.UserID
       ${where}
       ORDER BY ${orderCol} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    const [countRow] = await query<{ total: number }>(`SELECT COUNT(*) AS total FROM MaintMachines m ${where}`, params);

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
    const parsed = createMachineSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const data = parsed.data;

    const taken = new AppError(
      `A machine with the identification number "${data.MachineIdNo}" already exists.`,
      409,
      'MachineIdNo'
    );
    const [existing] = await query<{ MUID: string }>(
      'SELECT MUID FROM MaintMachines WHERE CompanyID = ? AND LOWER(MachineIdNo) = LOWER(?) LIMIT 1',
      [companyId, data.MachineIdNo]
    );
    if (existing) throw taken;

    const muid = await withTransaction(async (conn) => {
      // Check again inside the transaction; the (CompanyID, MachineIdNo) UNIQUE key is the final backstop
      const [recheck] = (await conn.execute(
        'SELECT MUID FROM MaintMachines WHERE CompanyID = ? AND LOWER(MachineIdNo) = LOWER(?) LIMIT 1',
        [companyId, data.MachineIdNo]
      )) as [Array<{ MUID: string }>, unknown];
      if (recheck.length > 0) throw taken;

      const uid = await generateUID(conn, companyId, 'MUID');
      await conn.execute(
        `INSERT INTO MaintMachines (CompanyID, MUID, MachineName, MachineIdNo, Make, Department, InstallationDate,
                                    MachineStatus, Criticality, Remark, OwnerUserID, CreatedAt, UpdatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          companyId,
          uid,
          data.MachineName,
          data.MachineIdNo,
          data.Make,
          data.Department,
          data.InstallationDate,
          data.MachineStatus,
          data.Criticality,
          data.Remark,
          ctx.user.userId,
        ]
      );
      await writeCreateAudit(conn, companyId, 'MaintMachines', uid, ctx.user.userId);
      return uid;
    });

    return NextResponse.json({ message: 'Machine created successfully', MUID: muid }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
