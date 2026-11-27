// ============================================================================
// POST /api/upload
// Multipart file upload handler.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withWriteAuth } from '@/lib/middleware';
import { saveUploadedFile, type UploadType } from '@/lib/upload';
import { requireCompanyId } from '@/lib/tenant';
import { getModule, hasModuleAccess } from '@/lib/modules';
import { errorResponse, AppError } from '@/lib/errors';

const VALID_TYPES: UploadType[] = ['qc-images', 'invoices'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

// Which module a kind of upload belongs to
const UPLOAD_MODULE: Record<UploadType, string> = { 'qc-images': 'QCMaster', invoices: 'InspectionReports' };

export const POST = withWriteAuth(async (req: NextRequest, ctx) => {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const type = formData.get('type') as string | null;

    if (!file) {
      throw new AppError('No file provided', 400);
    }

    if (!type || !VALID_TYPES.includes(type as UploadType)) {
      throw new AppError(
        `Invalid upload type. Must be one of: ${VALID_TYPES.join(', ')}`,
        400
      );
    }

    const moduleCode = UPLOAD_MODULE[type as UploadType];
    if (ctx.user.role !== 'Admin' && !hasModuleAccess(ctx.user.modules, moduleCode)) {
      throw new AppError(
        `You do not have access to ${getModule(moduleCode)?.label ?? 'this module'}. Please contact your Vezapp administrator.`,
        403
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new AppError('File size exceeds 10MB limit', 400);
    }

    const path = await saveUploadedFile(file, type as UploadType, requireCompanyId(ctx.user));

    return NextResponse.json({ path });
  } catch (error) {
    return errorResponse(error);
  }
});
