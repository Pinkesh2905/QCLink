// ============================================================================
// QCLink — Module access (database side)
// Which modules a signed-in user may use, and the admin's read / write of the
// per-company and per-user settings behind it.
// ============================================================================

import type { PoolConnection } from 'mysql2/promise';
import { query } from './db';
import { writeAuditLog, type AuditEntry } from './audit';
import { AppError } from './errors';
import {
  LEGACY_MODULE_CODES,
  MODULES,
  MODULE_ACCESS_MODES,
  MODULE_CODES,
  type ModuleAccessMode,
} from './modules';

interface CompanyModuleRow {
  ModuleCode: string;
  AccessMode: string;
  HasUser: number | null;
}

let warnedMissingTables = false;

function isMissingTable(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ER_NO_SUCH_TABLE';
}

/**
 * The module codes this user may use.
 *  - Vezapp platform admins: everything.
 *  - Company users: the company's modules, narrowed to the picked users where a module is set to
 *    "selected users".
 *  - If the module tables do not exist yet (the app was deployed before migration 004 was run),
 *    fall back to what every company had before: all current modules. That keeps a live app
 *    working through a deployment-order slip; it must not be relied on.
 */
export async function resolveUserModules(user: {
  userId: number;
  role: 'Admin' | 'User';
  companyId: number | null;
}): Promise<string[]> {
  if (user.role === 'Admin') return [...MODULE_CODES];
  if (!user.companyId) return [];

  try {
    const rows = await query<CompanyModuleRow>(
      `SELECT cm.ModuleCode, cm.AccessMode, um.UserID AS HasUser
       FROM CompanyModules cm
       LEFT JOIN UserModules um ON um.UserID = ? AND um.ModuleCode = cm.ModuleCode
       WHERE cm.CompanyID = ?`,
      [user.userId, user.companyId]
    );
    return rows
      .filter((r) => MODULE_CODES.includes(r.ModuleCode) && (r.AccessMode !== 'SelectedUsers' || r.HasUser != null))
      .map((r) => r.ModuleCode);
  } catch (error) {
    if (isMissingTable(error)) {
      if (!warnedMissingTables) {
        warnedMissingTables = true;
        console.error('CompanyModules / UserModules tables are missing — run migration 004. Falling back to all modules.');
      }
      return [...LEGACY_MODULE_CODES];
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Admin: one company's module settings
// ---------------------------------------------------------------------------

export interface CompanyModuleSetting {
  code: string;
  label: string;
  description: string;
  enabled: boolean;
  mode: ModuleAccessMode;
  /** Users picked for the module (only meaningful when mode is 'SelectedUsers') */
  userIds: number[];
}

export interface CompanyModulesResponse {
  modules: CompanyModuleSetting[];
  users: { UserID: number; Name: string; Email: string; Status: string }[];
  /** False when migration 004 has not been run, so the screen can say so instead of failing */
  tablesReady: boolean;
}

export async function getCompanyModuleSettings(companyId: number): Promise<CompanyModulesResponse> {
  const users = await query<{ UserID: number; Name: string; Email: string; Status: string }>(
    `SELECT UserID, Name, Email, Status FROM Users WHERE CompanyID = ? AND Role = 'User' ORDER BY Name ASC`,
    [companyId]
  );

  let companyRows: { ModuleCode: string; AccessMode: string }[] = [];
  let userRows: { ModuleCode: string; UserID: number }[] = [];
  let tablesReady = true;
  try {
    companyRows = await query('SELECT ModuleCode, AccessMode FROM CompanyModules WHERE CompanyID = ?', [companyId]);
    userRows = await query('SELECT ModuleCode, UserID FROM UserModules WHERE CompanyID = ?', [companyId]);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    tablesReady = false;
  }

  const modules: CompanyModuleSetting[] = MODULES.map((m) => {
    // Before the tables exist every company has the original modules only (see resolveUserModules)
    const row = companyRows.find((r) => r.ModuleCode === m.code);
    const enabled = tablesReady ? !!row : LEGACY_MODULE_CODES.includes(m.code);
    const mode: ModuleAccessMode = row?.AccessMode === 'SelectedUsers' ? 'SelectedUsers' : 'AllUsers';
    return {
      code: m.code,
      label: m.label,
      description: m.description,
      enabled,
      mode,
      userIds: userRows.filter((r) => r.ModuleCode === m.code).map((r) => Number(r.UserID)),
    };
  });

  return { modules, users, tablesReady };
}

export interface ModuleSettingInput {
  code: string;
  enabled: boolean;
  mode: ModuleAccessMode;
  userIds: number[];
}

function describe(enabled: boolean, mode: string, userCount: number): string {
  if (!enabled) return 'Off';
  return mode === 'SelectedUsers' ? `Selected users (${userCount})` : 'All users';
}

/**
 * Saves the settings for the given modules of one company (modules not mentioned are left alone).
 * Every change is written to the audit log.
 */
export async function saveCompanyModuleSettings(
  conn: PoolConnection,
  companyId: number,
  settings: ModuleSettingInput[],
  adminUserId: number
): Promise<void> {
  // The picked users must really be users of this company
  const [companyUsers] = (await conn.execute(
    `SELECT UserID FROM Users WHERE CompanyID = ? AND Role = 'User'`,
    [companyId]
  )) as [Array<{ UserID: number }>, unknown];
  const validUsers = new Set(companyUsers.map((u) => Number(u.UserID)));

  const audit: AuditEntry[] = [];

  for (const s of settings) {
    if (!MODULE_CODES.includes(s.code)) throw new AppError(`Unknown module "${s.code}"`, 400);
    if (!MODULE_ACCESS_MODES.includes(s.mode)) throw new AppError(`Unknown access mode "${s.mode}"`, 400);
    const picked = Array.from(new Set(s.userIds));
    const stranger = picked.find((id) => !validUsers.has(id));
    if (stranger !== undefined) {
      throw new AppError('A selected user does not belong to this company.', 400);
    }

    const [[existing]] = (await conn.execute(
      'SELECT AccessMode FROM CompanyModules WHERE CompanyID = ? AND ModuleCode = ?',
      [companyId, s.code]
    )) as [Array<{ AccessMode: string }>, unknown];
    const [existingUsers] = (await conn.execute(
      'SELECT UserID FROM UserModules WHERE CompanyID = ? AND ModuleCode = ?',
      [companyId, s.code]
    )) as [Array<{ UserID: number }>, unknown];

    const before = describe(!!existing, existing?.AccessMode ?? 'AllUsers', existingUsers.length);
    const after = describe(s.enabled, s.mode, picked.length);

    if (!s.enabled) {
      await conn.execute('DELETE FROM CompanyModules WHERE CompanyID = ? AND ModuleCode = ?', [companyId, s.code]);
      await conn.execute('DELETE FROM UserModules WHERE CompanyID = ? AND ModuleCode = ?', [companyId, s.code]);
    } else {
      await conn.execute(
        `INSERT INTO CompanyModules (CompanyID, ModuleCode, AccessMode, GrantedByUserID)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE AccessMode = VALUES(AccessMode), GrantedByUserID = VALUES(GrantedByUserID)`,
        [companyId, s.code, s.mode, adminUserId]
      );
      await conn.execute('DELETE FROM UserModules WHERE CompanyID = ? AND ModuleCode = ?', [companyId, s.code]);
      if (s.mode === 'SelectedUsers') {
        for (const userId of picked) {
          await conn.execute(
            'INSERT INTO UserModules (UserID, ModuleCode, CompanyID, GrantedByUserID) VALUES (?, ?, ?, ?)',
            [userId, s.code, companyId, adminUserId]
          );
        }
      }
    }

    const pickedBefore = existingUsers.map((u) => Number(u.UserID)).sort((a, b) => a - b);
    const pickedAfter = s.enabled && s.mode === 'SelectedUsers' ? [...picked].sort((a, b) => a - b) : [];
    const sameUsers = pickedBefore.length === pickedAfter.length && pickedBefore.every((id, i) => id === pickedAfter[i]);

    if (before !== after || !sameUsers) {
      audit.push({
        companyId,
        tableName: 'CompanyModules',
        recordId: `${companyId}:${s.code}`,
        actionType: 'UPDATE',
        fieldName: 'Access',
        oldValue: before,
        newValue: after,
        changedByUserID: adminUserId,
      });
    }
  }

  await writeAuditLog(conn, audit);
}

/** Gives a newly created company the modules marked `defaultForNewCompanies`, for all of its users. */
export async function grantDefaultModules(conn: PoolConnection, companyId: number, adminUserId: number): Promise<void> {
  for (const m of MODULES) {
    if (!m.defaultForNewCompanies) continue;
    try {
      await conn.execute(
        `INSERT IGNORE INTO CompanyModules (CompanyID, ModuleCode, AccessMode, GrantedByUserID)
         VALUES (?, ?, 'AllUsers', ?)`,
        [companyId, m.code, adminUserId]
      );
    } catch (error) {
      // Tables not created yet (migration 004 pending): the fallback in resolveUserModules covers it
      if (isMissingTable(error)) return;
      throw error;
    }
  }
}
