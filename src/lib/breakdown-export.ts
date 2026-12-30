/* eslint-disable @typescript-eslint/no-explicit-any -- CSV export rows are flat, mixed-type records */
// ============================================================================
// QCLink — CSV export shared by the three Breakdown modules
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { query } from './db';
import { generateCSV } from './csv';
import { formatISTForExport } from './datetime';
import { requireCompanyId } from './tenant';
import { errorResponse } from './errors';
import { getBreakdownConfig } from './breakdown-server';
import { statusLabel } from './breakdown';
import type { SessionUser } from '@/types/auth';

interface CellHelpers {
  num: (v: any) => number | '';
  stamp: (v: any) => string;
  label: (status: string) => string;
}

/** [header, value]; the value function may use num / stamp / label through its second argument. */
export type CsvColumn = [string, (r: Record<string, any>, h?: CellHelpers) => unknown];

export async function exportCsv(input: {
  req: NextRequest;
  user: SessionUser;
  sql: (where: string) => string;
  searchColumns: string[];
  columns: CsvColumn[];
  filename: string;
}): Promise<NextResponse> {
  try {
    const companyId = requireCompanyId(input.user);
    const search = input.req.nextUrl.searchParams.get('search') || '';
    const exportAll = input.req.nextUrl.searchParams.get('exportAll') === 'true';

    const conditions = ['t.CompanyID = ?'];
    const params: unknown[] = [companyId];
    if (search && !exportAll) {
      conditions.push(`(${input.searchColumns.map((c) => `${c} LIKE ?`).join(' OR ')})`);
      params.push(...input.searchColumns.map(() => `%${search}%`));
    }
    const rows = await query<Record<string, any>>(input.sql(conditions.join(' AND ')), params);
    const { lists } = await getBreakdownConfig(companyId);
    const helpers: CellHelpers = {
      num: (v) => (v === null || v === undefined ? '' : Number(v)),
      stamp: (v) => formatISTForExport(v),
      label: (status) => statusLabel(status, lists),
    };

    const headers = input.columns.map(([header]) => header);
    const data = rows.map((r) => input.columns.map(([, value]) => value(r, helpers) ?? ''));
    return new NextResponse(generateCSV(headers, data), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${input.filename}_${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
