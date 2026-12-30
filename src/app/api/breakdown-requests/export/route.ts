// ============================================================================
// GET /api/breakdown-requests/export — requests as CSV
// ============================================================================

import { NextRequest } from 'next/server';
import { withAuth } from '@/lib/middleware';
import { exportCsv, type CsvColumn } from '@/lib/breakdown-export';

const COLUMNS: CsvColumn[] = [
      ['BDRUID', (r) => r.BDRUID],
      ['EntryOf', (r) => r.EntryOfLabel],
      ['BDDate', (r) => r.BDDate],
      ['StartTime', (r) => r.StartTime],
      ['Shift', (r) => r.ShiftLabel],
      ['EndTime', (r) => r.EndTime],
      ['MUID', (r) => r.MUID],
      ['MachineName', (r) => r.MachineName],
      ['MachineIdNo', (r) => r.MachineIdNo],
      ['Department', (r) => r.Department],
      ['Criticality', (r) => r.CriticalityLabels],
      ['ArrivalDate', (r) => r.ArrivalDate],
      ['ArrivalTime', (r) => r.ArrivalTime],
      ['Reason', (r) => r.ReasonLabel],
      ['OtherReason', (r) => r.OtherReason],
      ['Nature', (r) => r.Nature],
      ['RaisedBy', (r) => r.RaisedByName],
      ['UnderDate', (r) => r.UnderDate],
      ['DurationMinutes', (r, h) => h!.num(r.DurationMinutes)],
      ['Status', (r, h) => h!.label(r.Status)],
      ['Owner', (r) => r.OwnerName],
      ['CreatedAt', (r, h) => h!.stamp(r.CreatedAt)],
      ['UpdatedAt', (r, h) => h!.stamp(r.UpdatedAt)],
];

export const GET = withAuth(async (req: NextRequest, ctx) =>
  exportCsv({
    req,
    user: ctx.user,
    sql: (where) =>
      `SELECT t.*, usr.Name AS OwnerName
       FROM BreakdownRequests t
       LEFT JOIN Users usr ON t.OwnerUserID = usr.UserID
       WHERE ${where} ORDER BY t.BDRUID ASC`,
    searchColumns: ['t.BDRUID', 't.EntryOfLabel', 't.MachineName', 't.MachineIdNo', 't.Department', 't.RaisedByName', 't.Nature'],
    columns: COLUMNS,
    filename: 'qclink_breakdown_requests',
  })
);
