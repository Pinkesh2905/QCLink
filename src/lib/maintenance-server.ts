/* eslint-disable @typescript-eslint/no-explicit-any -- database rows are read as loosely-typed records and typed where they are used */
// ============================================================================
// QCLink — Maintenance modules: shared server-side helpers
// Looking up the machine / employee / item a record points at (always inside the
// caller's company), copying their details onto the record, and keeping those
// copies in step when a machine is edited.
// ============================================================================

import type { PoolConnection } from 'mysql2/promise';
import { query } from './db';
import { writeAuditLog, type AuditEntry } from './audit';
import { AppError } from './errors';
import { formatDateIST } from './datetime';
import { reportTimingErrors } from './maintenance';
import type { MachineSnapshot, MaintMachine } from '@/types/db';

/** Runs a query either on the pool or inside a transaction, so helpers work in both places. */
export type Q = (sql: string, params?: unknown[]) => Promise<any[]>;

export const poolQ: Q = (sql, params) => query(sql, params ?? []);

export function connQ(conn: PoolConnection): Q {
  return async (sql, params) => {
    const [rows] = await conn.execute(sql, (params ?? []) as any);
    return rows as any[];
  };
}

// ---------------------------------------------------------------------------
// Machines
// ---------------------------------------------------------------------------

/**
 * The machine a new record is attached to. It must exist in this company, and a scrapped machine
 * cannot be picked — except the one the record already has (so an old record can still be saved).
 */
export async function getSelectableMachine(
  q: Q,
  companyId: number,
  muid: string,
  currentMuid?: string | null
): Promise<MachineSnapshot> {
  const [machine] = (await q(
    `SELECT MUID, MachineName, MachineIdNo, Make, Department, MachineStatus
     FROM MaintMachines WHERE CompanyID = ? AND MUID = ?`,
    [companyId, muid]
  )) as Array<MachineSnapshot & { MachineStatus: string }>;

  if (!machine) {
    throw new AppError('The selected machine was not found.', 400, 'MUID');
  }
  if (machine.MachineStatus === 'Scrapped' && muid !== currentMuid) {
    throw new AppError('This machine is scrapped, so it cannot be selected.', 400, 'MUID');
  }
  return {
    MUID: machine.MUID,
    MachineName: machine.MachineName,
    MachineIdNo: machine.MachineIdNo,
    Make: machine.Make ?? null,
    Department: machine.Department,
  };
}

const SNAPSHOT_TARGETS: { table: string; uidCol: string; fields: (keyof MachineSnapshot)[] }[] = [
  { table: 'MaintChecklists', uidCol: 'ChecklistUID', fields: ['MachineName', 'MachineIdNo', 'Make', 'Department'] },
  { table: 'MaintTaskPlans', uidCol: 'MTPUID', fields: ['MachineName', 'MachineIdNo', 'Make', 'Department'] },
  { table: 'MaintTaskReports', uidCol: 'MTRUID', fields: ['MachineName', 'MachineIdNo', 'Department'] },
];

/**
 * A machine was edited: carry its new name / ID / make / department onto the checklists, plans and
 * reports that were made for it, so they never show a stale description. Each change is audited on
 * the record it touches. Returns how many records were updated.
 */
export async function cascadeMachineChange(
  conn: PoolConnection,
  companyId: number,
  before: MaintMachine,
  after: MaintMachine,
  userId: number
): Promise<number> {
  const q = connQ(conn);
  const audit: AuditEntry[] = [];
  let touched = 0;

  for (const target of SNAPSHOT_TARGETS) {
    const changed = target.fields.filter((f) => (before[f] ?? null) !== (after[f] ?? null));
    if (changed.length === 0) continue;

    const rows = (await q(`SELECT ${target.uidCol} AS uid FROM ${target.table} WHERE CompanyID = ? AND MUID = ?`, [
      companyId,
      before.MUID,
    ])) as Array<{ uid: string }>;
    if (rows.length === 0) continue;

    await q(
      `UPDATE ${target.table} SET ${changed.map((f) => `${f} = ?`).join(', ')}, UpdatedAt = NOW() WHERE CompanyID = ? AND MUID = ?`,
      [...changed.map((f) => after[f] ?? null), companyId, before.MUID]
    );
    touched += rows.length;

    for (const row of rows) {
      for (const field of changed) {
        audit.push({
          companyId,
          tableName: target.table,
          recordId: row.uid,
          actionType: 'UPDATE',
          fieldName: field,
          oldValue: before[field] == null ? null : String(before[field]),
          newValue: after[field] == null ? null : String(after[field]),
          changedByUserID: userId,
        });
      }
    }
  }

  await writeAuditLog(conn, audit);
  return touched;
}

// ---------------------------------------------------------------------------
// Employees
// ---------------------------------------------------------------------------

export interface EmployeeSnapshot {
  EmployeeUID: string;
  EmployeeName: string;
}

/**
 * An employee picked for a role (supervisor, assignee, who completed a task). Must exist in this
 * company and be active — except the one the record already has.
 */
export async function getPickableEmployee(
  q: Q,
  companyId: number,
  employeeUID: string,
  field: string,
  currentUID?: string | null
): Promise<EmployeeSnapshot> {
  const [employee] = (await q(
    'SELECT EmployeeUID, EmployeeName, IsActive FROM Employees WHERE CompanyID = ? AND EmployeeUID = ?',
    [companyId, employeeUID]
  )) as Array<EmployeeSnapshot & { IsActive: number }>;

  if (!employee) {
    throw new AppError('The selected employee was not found.', 400, field);
  }
  if (!employee.IsActive && employeeUID !== currentUID) {
    throw new AppError('The selected employee is not active.', 400, field);
  }
  return { EmployeeUID: employee.EmployeeUID, EmployeeName: employee.EmployeeName };
}

// ---------------------------------------------------------------------------
// Store Master items (spares)
// ---------------------------------------------------------------------------

export interface SpareItemSnapshot {
  ItemUID: string;
  ItemName: string;
  CategoryName: string | null;
  GroupName: string | null;
  UOMName: string | null;
}

/** The item's details as they are in the Store Master right now ("Group" is its Sub Category). */
export async function getSpareItem(q: Q, companyId: number, itemUID: string, field: string): Promise<SpareItemSnapshot> {
  const [item] = (await q(
    `SELECT i.ItemUID, i.ItemName, c.CategoryName, sc.SubCategoryName AS GroupName, u.UOMName
     FROM Items i
     LEFT JOIN Categories c ON i.CategoryID = c.CategoryID
     LEFT JOIN SubCategories sc ON i.SubCategoryID = sc.SubCategoryID
     LEFT JOIN UnitOfStock u ON i.UOMID = u.UOMID
     WHERE i.CompanyID = ? AND i.ItemUID = ?`,
    [companyId, itemUID]
  )) as SpareItemSnapshot[];

  if (!item) {
    throw new AppError(`Item ${itemUID} was not found in the Store Master.`, 400, field);
  }
  return {
    ItemUID: item.ItemUID,
    ItemName: item.ItemName,
    CategoryName: item.CategoryName ?? null,
    GroupName: item.GroupName ?? null,
    UOMName: item.UOMName ?? null,
  };
}

// ---------------------------------------------------------------------------
// Task reports
// ---------------------------------------------------------------------------

/**
 * A report must fit the task it reports on: not dated before the plan date, and not longer than the
 * planned max time. The task's own values (as saved on the plan / the report) are used, never the browser's.
 */
export function assertReportFitsPlan(
  report: { ReportDate: string; TimeTakenMinutes: number },
  plan: { PlanDate: string; MaxTimeMinutes: number }
): void {
  const errors = reportTimingErrors({
    reportDate: report.ReportDate,
    timeTakenMinutes: report.TimeTakenMinutes,
    planDate: plan.PlanDate,
    maxTimeMinutes: plan.MaxTimeMinutes,
    formatDate: (ymd) => formatDateIST(ymd),
  });
  if (errors.ReportDate) throw new AppError(errors.ReportDate, 400, 'ReportDate');
  if (errors.TimeTakenMinutes) throw new AppError(errors.TimeTakenMinutes, 400, 'TimeTakenMinutes');
}
