// ============================================================================
// QCLink — A draft keeps what was typed. Details copied from other modules
// (machine, item, stock) are read again when it is opened, so an old draft does
// not show stale figures.
// ============================================================================

import { query } from './db';
import type { MaintMachine } from '@/types/db';

/** The machine a draft points at, unless it has since been scrapped or removed */
export async function draftMachine(companyId: number, muid: unknown): Promise<MaintMachine | null> {
  if (typeof muid !== 'string' || !muid) return null;
  const [machine] = await query<MaintMachine>(
    "SELECT * FROM MaintMachines WHERE CompanyID = ? AND MUID = ? AND MachineStatus <> 'Scrapped'",
    [companyId, muid]
  );
  return machine ?? null;
}

interface SpareRow {
  ItemUID: string;
  ItemName: string;
  CategoryName: string | null;
  GroupName: string | null;
  UOMName: string | null;
  Qty: number | null;
  CurrentStock?: number | null;
}

/** The spare rows of a draft with today's item names, units and stock */
export async function refreshSpares<T extends SpareRow>(companyId: number, spares: T[] | undefined): Promise<T[] | undefined> {
  if (!Array.isArray(spares)) return spares;
  const ids = [...new Set(spares.map((s) => s.ItemUID).filter((id) => typeof id === 'string' && id))].slice(0, 100);
  if (ids.length === 0) return spares;

  const items = await query<{
    ItemUID: string;
    ItemName: string;
    CategoryName: string | null;
    SubCategoryName: string | null;
    UOMName: string | null;
    CurrentStock: number | string | null;
  }>(
    `SELECT i.ItemUID, i.ItemName, c.CategoryName, sc.SubCategoryName, u.UOMName, i.CurrentStock
       FROM Items i
       LEFT JOIN Categories c ON i.CategoryID = c.CategoryID
       LEFT JOIN UnitOfStock u ON i.UOMID = u.UOMID
       LEFT JOIN SubCategories sc ON i.SubCategoryID = sc.SubCategoryID
      WHERE i.CompanyID = ? AND i.ItemUID IN (${ids.map(() => '?').join(',')})`,
    [companyId, ...ids]
  );
  const byId = new Map(items.map((i) => [i.ItemUID, i]));

  return spares.map((spare) => {
    const item = byId.get(spare.ItemUID);
    if (!item) return spare;
    return {
      ...spare,
      ItemName: item.ItemName,
      CategoryName: item.CategoryName,
      GroupName: item.SubCategoryName,
      UOMName: item.UOMName,
      CurrentStock: item.CurrentStock === null ? null : Number(item.CurrentStock),
    };
  });
}
