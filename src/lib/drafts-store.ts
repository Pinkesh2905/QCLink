// ============================================================================
// QCLink — Drafts in the database. Every query is limited to one person's own
// drafts in their own company.
// ============================================================================

import type { ResultSetHeader } from 'mysql2';
import { getPool, query } from './db';
import { AppError } from './errors';
import { MAX_DRAFTS_PER_MODULE, type DraftSummary, type LoadedDraft } from './drafts';

export interface DraftOwner {
  companyId: number;
  userId: number;
}

export interface DraftContent {
  title: string;
  data: Record<string, unknown>;
}

const NOT_SET_UP = 'Saving drafts is not switched on yet. Please contact your Vezapp administrator.';

/** True until migration 007 has been run */
function tableMissing(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'ER_NO_SUCH_TABLE';
}

export async function listDrafts(owner: DraftOwner, moduleCode: string): Promise<DraftSummary[]> {
  try {
    return await query<DraftSummary>(
      `SELECT DraftID AS id, Title AS title, UpdatedAt AS updatedAt FROM FormDrafts
        WHERE CompanyID = ? AND UserID = ? AND ModuleCode = ? ORDER BY UpdatedAt DESC, DraftID DESC`,
      [owner.companyId, owner.userId, moduleCode]
    );
  } catch (error) {
    if (tableMissing(error)) return [];
    throw error;
  }
}

export async function getDraft<T>(owner: DraftOwner, moduleCode: string, id: number): Promise<LoadedDraft<T> | null> {
  try {
    const [row] = await query<{ id: number; updatedAt: string; FormData: string }>(
      `SELECT DraftID AS id, UpdatedAt AS updatedAt, FormData FROM FormDrafts
        WHERE CompanyID = ? AND UserID = ? AND ModuleCode = ? AND DraftID = ?`,
      [owner.companyId, owner.userId, moduleCode, id]
    );
    return row ? { id: row.id, updatedAt: row.updatedAt, data: JSON.parse(row.FormData) } : null;
  } catch (error) {
    if (tableMissing(error)) return null;
    throw error;
  }
}

/** Which module a person's draft belongs to, or null when it is not theirs or is gone */
export async function draftModule(owner: DraftOwner, id: number): Promise<string | null> {
  try {
    const [row] = await query<{ ModuleCode: string }>(
      'SELECT ModuleCode FROM FormDrafts WHERE CompanyID = ? AND UserID = ? AND DraftID = ?',
      [owner.companyId, owner.userId, id]
    );
    return row?.ModuleCode ?? null;
  } catch (error) {
    if (tableMissing(error)) return null;
    throw error;
  }
}

export async function createDraft(owner: DraftOwner, moduleCode: string, content: DraftContent): Promise<number> {
  try {
    const [{ total }] = await query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM FormDrafts WHERE CompanyID = ? AND UserID = ? AND ModuleCode = ?',
      [owner.companyId, owner.userId, moduleCode]
    );
    if (Number(total) >= MAX_DRAFTS_PER_MODULE) {
      throw new AppError(`You already have ${MAX_DRAFTS_PER_MODULE} drafts here. Submit or delete one before saving another.`, 409);
    }
    const [result] = await getPool().execute<ResultSetHeader>(
      'INSERT INTO FormDrafts (CompanyID, UserID, ModuleCode, Title, FormData) VALUES (?, ?, ?, ?, ?)',
      [owner.companyId, owner.userId, moduleCode, content.title, JSON.stringify(content.data)]
    );
    return result.insertId;
  } catch (error) {
    if (tableMissing(error)) throw new AppError(NOT_SET_UP, 503);
    throw error;
  }
}

export async function updateDraft(owner: DraftOwner, id: number, content: DraftContent): Promise<void> {
  // UpdatedAt is set by hand so that saving an unchanged draft still moves it to the top
  await query(
    `UPDATE FormDrafts SET Title = ?, FormData = ?, UpdatedAt = CURRENT_TIMESTAMP
      WHERE CompanyID = ? AND UserID = ? AND DraftID = ?`,
    [content.title, JSON.stringify(content.data), owner.companyId, owner.userId, id]
  );
}

export async function deleteDraft(owner: DraftOwner, id: number): Promise<void> {
  try {
    await query('DELETE FROM FormDrafts WHERE CompanyID = ? AND UserID = ? AND DraftID = ?', [owner.companyId, owner.userId, id]);
  } catch (error) {
    if (!tableMissing(error)) throw error;
  }
}
