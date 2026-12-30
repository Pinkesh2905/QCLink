// ============================================================================
// GET /api/breakdown-analyses/export — analyses as CSV, one row per preventive action
// ============================================================================

import { NextRequest } from 'next/server';
import { withAuth } from '@/lib/middleware';
import { exportCsv, type CsvColumn } from '@/lib/breakdown-export';

const COLUMNS: CsvColumn[] = [
      ['BDAUID', (r) => r.BDAUID],
      ['BDCUID', (r) => r.BDCUID],
      ['BDRUID', (r) => r.BDRUID],
      ['AnalysisStatus', (r) => r.AnalysisStatusLabel],
      ['MachineName', (r) => r.MachineName],
      ['MachineIdNo', (r) => r.MachineIdNo],
      ['Department', (r) => r.Department],
      ['RequestDate', (r) => r.RequestDate],
      ['RequestStartTime', (r) => r.RequestStartTime],
      ['UnderDate', (r) => r.UnderDate],
      ['Criticality', (r) => r.CriticalityLabels],
      ['CompletionDate', (r) => r.CompletionDate],
      ['WorkStartTime', (r) => r.WorkStartTime],
      ['CompletionTime', (r) => r.CompletionTime],
      ['DurationMinutes', (r, h) => h!.num(r.DurationMinutes)],
      ['MaintenanceDoneBy', (r) => r.DoneByName],
      ['MachineCondition', (r) => r.MachineConditionLabel],
      ['BreakdownDescription', (r) => r.BreakdownDescription],
      ['CompletionRemark', (r) => r.CompletionRemark],
      ['Remark', (r) => r.Remark],
      ['AnalysisRemark', (r) => r.AnalysisRemark],
      ['FinalAction', (r) => r.FinalActionLabel],
      ['Phenomenon', (r) => r.Phenomenon],
      ['Symptom', (r) => r.Symptom],
      ['Why1', (r) => r.Why1],
      ['Why2', (r) => r.Why2],
      ['Why3', (r) => r.Why3],
      ['Why4', (r) => r.Why4],
      ['Why5', (r) => r.Why5],
      ['RootCauseReason', (r) => r.RootCauseTypeLabel],
      ['RootCause', (r) => r.RootCause],
      ['ActionSrNo', (r) => r.RowSrNo],
      ['PreventiveActionPlan', (r) => r.RowActionPlan],
      ['TargetDate', (r) => r.RowTargetDate],
      ['ActualDate', (r) => r.RowActualDate],
      ['ResponsiblePerson', (r) => r.RowResponsibleName],
      ['CompletionDetails', (r) => r.RowCompletionDetails],
      ['Owner', (r) => r.OwnerName],
      ['CreatedAt', (r, h) => h!.stamp(r.CreatedAt)],
      ['UpdatedAt', (r, h) => h!.stamp(r.UpdatedAt)],
];

export const GET = withAuth(async (req: NextRequest, ctx) =>
  exportCsv({
    req,
    user: ctx.user,
    sql: (where) =>
      `SELECT t.*, usr.Name AS OwnerName, c.SrNo AS RowSrNo, c.ActionPlan AS RowActionPlan, c.TargetDate AS RowTargetDate, c.ActualDate AS RowActualDate, c.ResponsibleName AS RowResponsibleName, c.CompletionDetails AS RowCompletionDetails
       FROM BreakdownAnalyses t
       LEFT JOIN BreakdownPreventiveActions c ON c.CompanyID = t.CompanyID AND c.BDAUID = t.BDAUID
       LEFT JOIN Users usr ON t.OwnerUserID = usr.UserID
       WHERE ${where} ORDER BY t.BDAUID ASC, c.SrNo ASC`,
    searchColumns: ['t.BDAUID', 't.BDCUID', 't.BDRUID', 't.MachineName', 't.MachineIdNo', 't.BreakdownDescription', 't.RootCause'],
    columns: COLUMNS,
    filename: 'qclink_breakdown_analyses',
  })
);
