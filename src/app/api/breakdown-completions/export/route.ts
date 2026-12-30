// ============================================================================
// GET /api/breakdown-completions/export — completions as CSV, one row per spare used
// ============================================================================

import { NextRequest } from 'next/server';
import { withAuth } from '@/lib/middleware';
import { exportCsv, type CsvColumn } from '@/lib/breakdown-export';

const COLUMNS: CsvColumn[] = [
      ['BDCUID', (r) => r.BDCUID],
      ['BDRUID', (r) => r.BDRUID],
      ['Category', (r) => r.CategoryLabel],
      ['CompletionDate', (r) => r.CompletionDate],
      ['WorkStartTime', (r) => r.WorkStartTime],
      ['CompletionTime', (r) => r.CompletionTime],
      ['MachineName', (r) => r.MachineName],
      ['MachineIdNo', (r) => r.MachineIdNo],
      ['Department', (r) => r.Department],
      ['RequestDate', (r) => r.RequestDate],
      ['RequestStartTime', (r) => r.RequestStartTime],
      ['Shift', (r) => r.ShiftLabel],
      ['Criticality', (r) => r.CriticalityLabels],
      ['ArrivalDate', (r) => r.ArrivalDate],
      ['ArrivalTime', (r) => r.ArrivalTime],
      ['BreakdownDescription', (r) => r.BreakdownDescription],
      ['MaintenanceDoneBy', (r) => r.DoneByName],
      ['CompletionRemark', (r) => r.CompletionRemark],
      ['Remark', (r) => r.Remark],
      ['MachineCondition', (r) => r.MachineConditionLabel],
      ['CBDCompleteUDate', (r) => r.UnderDate],
      ['DurationMinutes', (r, h) => h!.num(r.DurationMinutes)],
      ['Status', (r, h) => h!.label(r.Status)],
      ['SpareSrNo', (r) => r.RowSrNo],
      ['ItemUID', (r) => r.RowItemUID],
      ['ItemName', (r) => r.RowItemName],
      ['Unit', (r) => r.RowUOMName],
      ['QtyUsed', (r, h) => h!.num(r.RowQty)],
      ['Owner', (r) => r.OwnerName],
      ['CreatedAt', (r, h) => h!.stamp(r.CreatedAt)],
      ['UpdatedAt', (r, h) => h!.stamp(r.UpdatedAt)],
];

export const GET = withAuth(async (req: NextRequest, ctx) =>
  exportCsv({
    req,
    user: ctx.user,
    sql: (where) =>
      `SELECT t.*, usr.Name AS OwnerName, c.SrNo AS RowSrNo, c.ItemUID AS RowItemUID, c.ItemName AS RowItemName, c.UOMName AS RowUOMName, c.Qty AS RowQty
       FROM BreakdownCompletions t
       LEFT JOIN BreakdownSpares c ON c.CompanyID = t.CompanyID AND c.BDCUID = t.BDCUID
       LEFT JOIN Users usr ON t.OwnerUserID = usr.UserID
       WHERE ${where} ORDER BY t.BDCUID ASC, c.SrNo ASC`,
    searchColumns: ['t.BDCUID', 't.BDRUID', 't.MachineName', 't.MachineIdNo', 't.CategoryLabel', 't.DoneByName', 't.BreakdownDescription'],
    columns: COLUMNS,
    filename: 'qclink_breakdown_completions',
  })
);
