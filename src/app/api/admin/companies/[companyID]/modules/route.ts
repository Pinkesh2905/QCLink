// ============================================================================
// GET /api/admin/companies/[companyID]/modules — which modules the company has,
//     for all of its users or only picked ones, plus the company's users
// PUT /api/admin/companies/[companyID]/modules — change those settings
// Vezapp platform admins only.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/middleware';
import { query, withTransaction } from '@/lib/db';
import { getCompanyModuleSettings, saveCompanyModuleSettings } from '@/lib/module-access';
import { MODULE_ACCESS_MODES } from '@/lib/modules';
import { errorResponse, validationErrorResponse, AppError } from '@/lib/errors';

function parseCompanyId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('Invalid company ID', 400);
  }
  return id;
}

const updateSchema = z.object({
  modules: z
    .array(
      z.object({
        code: z.string().min(1).max(40),
        enabled: z.boolean(),
        mode: z.enum(MODULE_ACCESS_MODES as unknown as [string, ...string[]]),
        userIds: z.array(z.number().int().positive()).max(5000),
      })
    )
    .min(1)
    .max(50),
});

export const GET = withAdmin(async (_req: NextRequest, ctx) => {
  try {
    const { companyID } = await ctx.params;
    const companyId = parseCompanyId(companyID);

    const [company] = await query<{ CompanyID: number }>('SELECT CompanyID FROM Companies WHERE CompanyID = ?', [companyId]);
    if (!company) {
      throw new AppError('Company not found', 404);
    }

    return NextResponse.json(await getCompanyModuleSettings(companyId));
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withAdmin(async (req: NextRequest, ctx) => {
  try {
    const { companyID } = await ctx.params;
    const companyId = parseCompanyId(companyID);

    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return validationErrorResponse(parsed.error.issues);
    }

    const [company] = await query<{ CompanyID: number }>('SELECT CompanyID FROM Companies WHERE CompanyID = ?', [companyId]);
    if (!company) {
      throw new AppError('Company not found', 404);
    }

    try {
      await withTransaction(async (conn) => {
        await saveCompanyModuleSettings(
          conn,
          companyId,
          parsed.data.modules.map((m) => ({
            code: m.code,
            enabled: m.enabled,
            mode: m.mode as 'AllUsers' | 'SelectedUsers',
            userIds: m.userIds,
          })),
          ctx.user.userId
        );
      });
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'ER_NO_SUCH_TABLE') {
        throw new AppError('Module access is not set up in the database yet. Run migration 004 first.', 409);
      }
      throw error;
    }

    return NextResponse.json({
      message: 'Module access saved. It applies to each person from their next page load.',
      ...(await getCompanyModuleSettings(companyId)),
    });
  } catch (error) {
    return errorResponse(error);
  }
});
