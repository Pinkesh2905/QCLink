// ============================================================================
// QCLink — Who may use a module's drafts, and opening one on a "new" page
// ============================================================================

import { getCurrentUser } from './session';
import { hasModuleAccess, isModuleCode } from './modules';
import { getDraft, type DraftOwner } from './drafts-store';
import { parseDraftId, type LoadedDraft } from './drafts';
import { AppError } from './errors';
import type { SessionUser } from '@/types/auth';
import type { ModuleCode } from './modules';

/** The signed-in person as a draft owner, only if they may use the module */
export function draftOwner(user: SessionUser, moduleCode: unknown): DraftOwner {
  if (!isModuleCode(moduleCode)) throw new AppError('Unknown module', 400);
  if (!user.companyId) throw new AppError('No company is assigned to your account.', 403);
  if (user.role !== 'Admin' && !hasModuleAccess(user.modules, moduleCode)) {
    throw new AppError('You do not have access to this module. Please contact your Vezapp administrator.', 403);
  }
  return { companyId: user.companyId, userId: user.userId };
}

export interface OpenedDraft<T> {
  draft: LoadedDraft<T> | null;
  /** The address asked for a draft that is no longer there (submitted or deleted) */
  gone: boolean;
}

/** For a "new" page opened as ?draft=12 */
export async function openDraft<T>(moduleCode: ModuleCode, param: string | string[] | undefined): Promise<OpenedDraft<T>> {
  const id = parseDraftId(param);
  if (id === null) return { draft: null, gone: false };
  const user = await getCurrentUser();
  if (!user?.companyId || (user.role !== 'Admin' && !hasModuleAccess(user.modules, moduleCode))) return { draft: null, gone: false };
  const draft = await getDraft<T>({ companyId: user.companyId, userId: user.userId }, moduleCode, id);
  return { draft, gone: !draft };
}
