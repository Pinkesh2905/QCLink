// ============================================================================
// GET /api/admin/module-settings?companyId= — a company's option lists and cut-offs
// PUT /api/admin/module-settings — save them (Vezapp admins only)
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAdmin } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { writeAuditLog } from '@/lib/audit';
import { connQ } from '@/lib/maintenance-server';
import { getBreakdownConfig } from '@/lib/breakdown-server';
import { OPTION_LISTS, mergeOptions } from '@/lib/breakdown';
import { breakdownSettingsSchema } from '@/validators/breakdown';
import { AppError, errorResponse, validationErrorResponse } from '@/lib/errors';

async function requireCompany(value: unknown): Promise<number> {
  const companyId = Number(value);
  if (!Number.isInteger(companyId) || companyId <= 0) throw new AppError('Choose a company', 400);
  const [company] = await query('SELECT CompanyID FROM Companies WHERE CompanyID = ?', [companyId]);
  if (!company) throw new AppError('Company not found', 404);
  return companyId;
}

export const GET = withAdmin(async (req: NextRequest) => {
  try {
    const companyId = await requireCompany(req.nextUrl.searchParams.get('companyId'));
    return NextResponse.json(await getBreakdownConfig(companyId));
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withAdmin(async (req: NextRequest, ctx) => {
  try {
    const body = await req.json();
    const companyId = await requireCompany(body?.companyId);
    const parsed = breakdownSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }
    const { cutoffs, lists } = parsed.data;

    await withTransaction(async (conn) => {
      const q = connQ(conn);
      const current = await getBreakdownConfig(companyId, q);

      for (const def of OPTION_LISTS) {
        const sent = lists[def.key];
        if (!sent) continue;
        const merged = mergeOptions(def, current.lists[def.key], sent);
        if ('error' in merged) throw new AppError(merged.error, 400, def.key);
        if (JSON.stringify(merged.options) === JSON.stringify(current.lists[def.key])) continue;

        await q('DELETE FROM ModuleOptions WHERE CompanyID = ? AND ListKey = ?', [companyId, def.key]);
        for (let i = 0; i < merged.options.length; i++) {
          await q('INSERT INTO ModuleOptions (CompanyID, ListKey, OptionKey, Label, SortOrder) VALUES (?, ?, ?, ?, ?)', [
            companyId,
            def.key,
            merged.options[i].key,
            merged.options[i].label,
            i,
          ]);
        }
        await writeAuditLog(conn, [
          {
            companyId,
            tableName: 'ModuleSettings',
            recordId: def.key,
            actionType: 'UPDATE',
            fieldName: def.key,
            oldValue: current.lists[def.key].map((o) => o.label).join('; '),
            newValue: merged.options.map((o) => o.label).join('; '),
            changedByUserID: ctx.user.userId,
          },
        ]);
      }

      for (const [settingKey, fieldName, value, before] of [
        ['bdRequestCutoff', 'Request cut-off', cutoffs.request, current.cutoffs.request],
        ['bdCompletionCutoff', 'Completion cut-off', cutoffs.completion, current.cutoffs.completion],
      ]) {
        if (value === before) continue;
        await q(
          `INSERT INTO ModuleSettings (CompanyID, SettingKey, SettingValue) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE SettingValue = VALUES(SettingValue)`,
          [companyId, settingKey, value]
        );
        await writeAuditLog(conn, [
          {
            companyId,
            tableName: 'ModuleSettings',
            recordId: settingKey,
            actionType: 'UPDATE',
            fieldName,
            oldValue: before,
            newValue: value,
            changedByUserID: ctx.user.userId,
          },
        ]);
      }
    });

    return NextResponse.json({ message: 'Settings saved' });
  } catch (error) {
    return errorResponse(error);
  }
});
