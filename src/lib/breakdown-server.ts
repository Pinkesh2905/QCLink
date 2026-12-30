// ============================================================================
// QCLink — Breakdown modules: shared server-side helpers
// Each company's option lists and cut-offs, checking a chosen option, and
// keeping Store Master stock in step with the spares used.
// ============================================================================

import type { PoolConnection } from 'mysql2/promise';
import type { NextRequest } from 'next/server';
import { connQ, getSpareItem, poolQ, type Q, type SpareItemSnapshot } from './maintenance-server';
import { writeAuditLog, type AuditEntry } from './audit';
import { query } from './db';
import { AppError } from './errors';
import {
  DEFAULT_CUTOFFS,
  OPTION_LISTS,
  labelOf,
  planStock,
  type BreakdownConfig,
  type DeductedSpare,
  type ListKey,
  type Option,
  type OptionLists,
} from './breakdown';

// ---------------------------------------------------------------------------
// Per-company settings
// ---------------------------------------------------------------------------

export async function getBreakdownConfig(companyId: number, q: Q = poolQ): Promise<BreakdownConfig> {
  const rows = (await q(
    'SELECT ListKey, OptionKey, Label FROM ModuleOptions WHERE CompanyID = ? ORDER BY ListKey, SortOrder, OptionKey',
    [companyId]
  )) as Array<{ ListKey: string; OptionKey: string; Label: string }>;
  const settings = (await q('SELECT SettingKey, SettingValue FROM ModuleSettings WHERE CompanyID = ?', [companyId])) as Array<{
    SettingKey: string;
    SettingValue: string;
  }>;

  const lists = {} as OptionLists;
  for (const def of OPTION_LISTS) {
    const own: Option[] = rows.filter((r) => r.ListKey === def.key).map((r) => ({ key: r.OptionKey, label: r.Label }));
    if (own.length === 0) {
      lists[def.key] = def.defaults;
      continue;
    }
    // an option a rule depends on is always there, even if the stored list lost it
    const missing = def.defaults.filter((d) => def.system.includes(d.key) && !own.some((o) => o.key === d.key));
    lists[def.key] = [...own, ...missing];
  }

  const setting = (key: string) => settings.find((s) => s.SettingKey === key)?.SettingValue;
  return {
    lists,
    cutoffs: {
      request: setting('bdRequestCutoff') ?? DEFAULT_CUTOFFS.request,
      completion: setting('bdCompletionCutoff') ?? DEFAULT_CUTOFFS.completion,
    },
  };
}

/**
 * The option a user chose, with its name to keep on the record. It must be on the company's list —
 * or be the one the record already has, which keeps the name it was saved with.
 */
export function resolveOption(
  config: BreakdownConfig,
  listKey: ListKey,
  key: string,
  field: string,
  current?: { key: string | null; label: string | null }
): Option {
  if (current && current.key === key && current.label) return { key, label: current.label };
  const label = labelOf(config.lists[listKey], key);
  if (!label) throw new AppError('That option is no longer on the list. Please choose again.', 400, field);
  return { key, label };
}

// ---------------------------------------------------------------------------
// Spares and stock
// ---------------------------------------------------------------------------

export interface StoredSpare {
  SrNo: number;
  ItemUID: string;
  ItemName: string;
  UOMName: string | null;
  Qty: number;
  StockDeducted: number;
}

export async function getSpares(q: Q, companyId: number, bdcUID: string): Promise<StoredSpare[]> {
  const rows = (await q(
    'SELECT SrNo, ItemUID, ItemName, UOMName, Qty, StockDeducted FROM BreakdownSpares WHERE CompanyID = ? AND BDCUID = ? ORDER BY SrNo',
    [companyId, bdcUID]
  )) as StoredSpare[];
  return rows.map((r) => ({ ...r, Qty: Number(r.Qty) }));
}

/**
 * Replaces a completion's spare rows and moves the difference in or out of Store Master stock, all
 * inside the caller's transaction. `rows` empty = remove everything and give the quantities back.
 * Returns a warning for every item whose stock is now below zero.
 */
export async function replaceSpares(
  conn: PoolConnection,
  companyId: number,
  bdcUID: string,
  rows: { ItemUID: string; Qty: number }[],
  userId: number
): Promise<{ changed: boolean; warnings: string[] }> {
  const q = connQ(conn);
  const before = await getSpares(q, companyId, bdcUID);

  const same =
    JSON.stringify(before.map((r) => [r.ItemUID, r.Qty])) === JSON.stringify(rows.map((r) => [r.ItemUID, r.Qty]));
  if (same) return { changed: false, warnings: [] };

  // Lock the items involved, always in the same order, so two saves cannot deadlock or lose a change
  const itemUIDs = [...new Set([...before.map((r) => r.ItemUID), ...rows.map((r) => r.ItemUID)])].sort();
  const stock = new Map<string, number | null>();
  for (const itemUID of itemUIDs) {
    const [item] = await q('SELECT CurrentStock FROM Items WHERE CompanyID = ? AND ItemUID = ? FOR UPDATE', [companyId, itemUID]);
    if (item) stock.set(itemUID, item.CurrentStock === null ? null : Number(item.CurrentStock));
  }

  // A spare already on the record keeps the name and unit it was saved with; a new one is pulled now
  const snapshots: SpareItemSnapshot[] = [];
  for (let i = 0; i < rows.length; i++) {
    const kept = before.find((b) => b.ItemUID === rows[i].ItemUID);
    snapshots.push(
      kept
        ? { ItemUID: kept.ItemUID, ItemName: kept.ItemName, UOMName: kept.UOMName, CategoryName: null, GroupName: null }
        : await getSpareItem(q, companyId, rows[i].ItemUID, `Spares.${i}.ItemUID`)
    );
  }

  const old: DeductedSpare[] = before.map((r) => ({ itemUID: r.ItemUID, qty: r.Qty, deducted: !!r.StockDeducted }));
  const plan = planStock(
    old,
    rows.map((r) => ({ itemUID: r.ItemUID, qty: r.Qty })),
    (itemUID) => stock.get(itemUID) != null
  );

  await q('DELETE FROM BreakdownSpares WHERE CompanyID = ? AND BDCUID = ?', [companyId, bdcUID]);
  for (let i = 0; i < rows.length; i++) {
    const s = snapshots[i];
    await q(
      `INSERT INTO BreakdownSpares (CompanyID, BDCUID, SrNo, ItemUID, ItemName, UOMName, Qty, StockDeducted, CreatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [companyId, bdcUID, i + 1, s.ItemUID, s.ItemName, s.UOMName, rows[i].Qty, plan.deducted[s.ItemUID] ? 1 : 0]
    );
  }

  const describe = (list: { ItemName: string; Qty: number }[]) => list.map((r) => `${r.ItemName} x ${r.Qty}`).join('; ') || null;
  const audit: AuditEntry[] = [
    {
      companyId,
      tableName: 'BreakdownCompletions',
      recordId: bdcUID,
      actionType: 'UPDATE',
      fieldName: 'Spares',
      oldValue: describe(before),
      newValue: describe(rows.map((r, i) => ({ ItemName: snapshots[i].ItemName, Qty: r.Qty }))),
      changedByUserID: userId,
    },
  ];
  const warnings: string[] = [];
  for (const { itemUID, delta } of plan.changes) {
    const current = stock.get(itemUID);
    if (current == null) continue; // the item's stock was blanked since: nothing to move
    await q('UPDATE Items SET CurrentStock = CurrentStock - ?, UpdatedAt = NOW() WHERE CompanyID = ? AND ItemUID = ?', [delta, companyId, itemUID]);
    const next = Math.round((current - delta) * 1e4) / 1e4;
    audit.push({
      companyId,
      tableName: 'Items',
      recordId: itemUID,
      actionType: 'UPDATE',
      fieldName: 'CurrentStock',
      oldValue: String(current),
      newValue: `${next} (breakdown ${bdcUID})`,
      changedByUserID: userId,
    });
    if (next < 0 && delta > 0) {
      const name = snapshots.find((s) => s.ItemUID === itemUID)?.ItemName ?? itemUID;
      warnings.push(`Stock of ${name} is now ${next}. Please check the Store Master.`);
    }
  }
  await writeAuditLog(conn, audit);
  return { changed: true, warnings };
}

// ---------------------------------------------------------------------------
// Deleting
// ---------------------------------------------------------------------------

/** Only Vezapp admins may delete breakdown records. */
export function assertCanDelete(role: string): void {
  if (role !== 'Admin') {
    throw new AppError('Only a Vezapp admin can delete this record.', 403);
  }
}

/**
 * Writes the "who deleted what" line that survives the record itself. It is logged as a change of the
 * record to "Deleted", which needs nothing new from the shared AuditLog table.
 */
export async function writeDeleteAudit(
  conn: PoolConnection,
  companyId: number,
  tableName: string,
  recordId: string,
  summary: string,
  userId: number
): Promise<void> {
  await writeAuditLog(conn, [
    { companyId, tableName, recordId, actionType: 'UPDATE', fieldName: 'Record', oldValue: summary, newValue: 'Deleted', changedByUserID: userId },
  ]);
}

// ---------------------------------------------------------------------------
// List pages
// ---------------------------------------------------------------------------

interface ListQuery {
  table: string;
  companyId: number;
  req: NextRequest;
  /** sortBy value → column */
  sortable: Record<string, string>;
  searchColumns: string[];
  statusColumn: string;
  statuses: string[];
  /** Fixed conditions of this request, e.g. only records still waiting for the next step */
  extra?: string[];
}

/** The paginated, searchable, sortable list every module page asks for. Table alias: t. */
export async function listRecords<T>({ table, companyId, req, sortable, searchColumns, statusColumn, statuses, extra = [] }: ListQuery) {
  const url = req.nextUrl;
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.min(Math.max(1, parseInt(url.searchParams.get('pageSize') || '15', 10) || 15), 200);
  const search = url.searchParams.get('search') || '';
  const status = url.searchParams.get('status') || '';
  const orderCol = sortable[url.searchParams.get('sortBy') || ''] || 't.CreatedAt';
  const sortOrder = url.searchParams.get('sortOrder') === 'asc' ? 'ASC' : 'DESC';

  const conditions = ['t.CompanyID = ?', ...extra];
  const params: unknown[] = [companyId];
  if (status && statuses.includes(status)) {
    conditions.push(`${statusColumn} = ?`);
    params.push(status);
  }
  if (search) {
    conditions.push(`(${searchColumns.map((c) => `${c} LIKE ?`).join(' OR ')})`);
    params.push(...searchColumns.map(() => `%${search}%`));
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const rows = await query<T>(
    `SELECT t.*, usr.Name AS OwnerName FROM ${table} t
     LEFT JOIN Users usr ON t.OwnerUserID = usr.UserID
     ${where} ORDER BY ${orderCol} ${sortOrder}, t.CreatedAt DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize]
  );
  const [count] = await query<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table} t ${where}`, params);
  return { data: rows, total: count.total, page, pageSize, totalPages: Math.ceil(count.total / pageSize) };
}

/** One record with its owner's name, or a 404. `key` is the table's ID column. */
export async function findRecord<T>(table: string, key: string, companyId: number, id: string, label: string): Promise<T> {
  const [row] = await query<T>(
    `SELECT t.*, usr.Name AS OwnerName FROM ${table} t
     LEFT JOIN Users usr ON t.OwnerUserID = usr.UserID
     WHERE t.CompanyID = ? AND t.${key} = ?`,
    [companyId, id]
  );
  if (!row) throw new AppError(`${label} not found`, 404);
  return row;
}
