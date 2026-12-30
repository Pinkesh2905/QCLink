// ============================================================================
// QCLink — Breakdown modules: creating, changing and deleting records
// Request → Completion → Analysis. Each step runs in one database transaction,
// so a status, the stock figures and the record itself always change together.
// ============================================================================

import type { PoolConnection } from 'mysql2/promise';
import { withTransaction } from './db';
import { generateUID } from './uid';
import { diffFields, writeAuditDiffs, writeAuditLog, writeCreateAudit } from './audit';
import { AppError } from './errors';
import { connQ, getPickableEmployee, getSelectableMachine, type Q } from './maintenance-server';
import { getBreakdownConfig, replaceSpares, resolveOption, writeDeleteAudit } from './breakdown-server';
import {
  ENTRY_BREAKDOWN,
  STATUS_COMPLETED,
  STATUS_SUBMITTED,
  completionErrors,
  labelOf,
  minutesBetween,
  requestDuration,
  underDate,
  type BreakdownConfig,
} from './breakdown';
import type { AnalysisInput, BreakdownRequestInput, CompletionInput } from '@/validators/breakdown';
import type { BreakdownAnalysis, BreakdownCompletion, BreakdownPreventiveAction, BreakdownRequest } from '@/types/db';

type Row = Record<string, unknown>;

// Table and column names below are all written in this file, never taken from a request.
async function insertRow(conn: PoolConnection, table: string, row: Row): Promise<void> {
  const cols = Object.keys(row);
  await connQ(conn)(
    `INSERT INTO ${table} (${cols.join(', ')}, CreatedAt, UpdatedAt) VALUES (${cols.map(() => '?').join(', ')}, NOW(), NOW())`,
    cols.map((c) => row[c] ?? null)
  );
}

/** Writes only what changed and records it in the history. Returns false when nothing did. */
async function updateRow(
  conn: PoolConnection,
  table: string,
  keyColumn: string,
  companyId: number,
  id: string,
  current: Row,
  next: Row,
  userId: number,
  touched = false
): Promise<boolean> {
  const diffs = diffFields(current, { ...current, ...next }, Object.keys(next));
  if (diffs.length === 0 && !touched) return false;
  await connQ(conn)(
    `UPDATE ${table} SET ${diffs.map((d) => `${d.field} = ?, `).join('')}UpdatedAt = NOW() WHERE CompanyID = ? AND ${keyColumn} = ?`,
    [...diffs.map((d) => next[d.field] ?? null), companyId, id]
  );
  await writeAuditDiffs(conn, companyId, table, id, diffs, userId);
  return true;
}

async function lockRow<T>(q: Q, table: string, keyColumn: string, companyId: number, id: string): Promise<T | undefined> {
  const [row] = await q(`SELECT * FROM ${table} WHERE CompanyID = ? AND ${keyColumn} = ? FOR UPDATE`, [companyId, id]);
  return row as T | undefined;
}

/** Moves a record on (or back) in the flow, with a history line. */
async function setStatus(
  conn: PoolConnection,
  table: string,
  keyColumn: string,
  companyId: number,
  id: string,
  from: string,
  to: string,
  userId: number
): Promise<void> {
  if (from === to) return;
  await connQ(conn)(`UPDATE ${table} SET Status = ?, UpdatedAt = NOW() WHERE CompanyID = ? AND ${keyColumn} = ?`, [to, companyId, id]);
  await writeAuditDiffs(conn, companyId, table, id, [{ field: 'Status', oldValue: from, newValue: to }], userId);
}

// ---------------------------------------------------------------------------
// Breakdown Request
// ---------------------------------------------------------------------------

/** The chosen criticality options as "key,key" and "Label, Label", in the order of the list. */
function criticalityValues(config: BreakdownConfig, keys: string[], current?: BreakdownRequest) {
  if (keys.length === 0) return { CriticalityKeys: null, CriticalityLabels: null };
  const oldKeys = current?.CriticalityKeys?.split(',') ?? [];
  const oldLabels = current?.CriticalityLabels?.split(', ') ?? [];
  if (oldKeys.length === keys.length && keys.every((k) => oldKeys.includes(k))) {
    return { CriticalityKeys: current!.CriticalityKeys, CriticalityLabels: current!.CriticalityLabels };
  }
  const order = config.lists.criticality.map((o) => o.key);
  const sorted = [...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const labels = sorted.map((key) => {
    const label = labelOf(config.lists.criticality, key) ?? oldLabels[oldKeys.indexOf(key)];
    if (!label) throw new AppError('That criticality is no longer on the list. Please choose again.', 400, 'Criticality');
    return label;
  });
  return { CriticalityKeys: sorted.join(','), CriticalityLabels: labels.join(', ') };
}

async function requestValues(q: Q, companyId: number, data: BreakdownRequestInput, current?: BreakdownRequest): Promise<Row> {
  const config = await getBreakdownConfig(companyId, q);
  const entry = resolveOption(config, 'entryOf', data.EntryOf, 'EntryOf', current && { key: current.EntryOfKey, label: current.EntryOfLabel });
  const shift = resolveOption(config, 'shift', data.Shift, 'Shift', current && { key: current.ShiftKey, label: current.ShiftLabel });
  const reason = data.Reason
    ? resolveOption(config, 'reason', data.Reason, 'Reason', current && { key: current.ReasonKey, label: current.ReasonLabel })
    : null;

  // Details already on the record stay as they were saved, even if the master has changed since
  const machine =
    current && current.MUID === data.MUID ? current : await getSelectableMachine(q, companyId, data.MUID);
  const raisedByName =
    current && current.RaisedByEmployeeUID === data.RaisedByEmployeeUID
      ? current.RaisedByName
      : (await getPickableEmployee(q, companyId, data.RaisedByEmployeeUID, 'RaisedByEmployeeUID')).EmployeeName;

  return {
    EntryOfKey: entry.key,
    EntryOfLabel: entry.label,
    MUID: machine.MUID,
    MachineName: machine.MachineName,
    MachineIdNo: machine.MachineIdNo,
    Department: machine.Department,
    ...criticalityValues(config, data.Criticality, current),
    BDDate: data.BDDate,
    StartTime: data.StartTime,
    ShiftKey: shift.key,
    ShiftLabel: shift.label,
    EndTime: data.EndTime,
    ArrivalDate: current ? data.ArrivalDate : null,
    ArrivalTime: current ? data.ArrivalTime : null,
    ReasonKey: reason?.key ?? null,
    ReasonLabel: reason?.label ?? null,
    OtherReason: data.OtherReason,
    Nature: data.Nature,
    RaisedByEmployeeUID: data.RaisedByEmployeeUID,
    RaisedByName: raisedByName,
    UnderDate:
      current && current.BDDate === data.BDDate && current.StartTime === data.StartTime
        ? current.UnderDate
        : underDate(data.BDDate, data.StartTime, config.cutoffs.request),
    DurationMinutes: requestDuration(entry.key, data.StartTime, data.EndTime) ?? 0,
  };
}

export async function createRequest(companyId: number, userId: number, data: BreakdownRequestInput): Promise<string> {
  return withTransaction(async (conn) => {
    const values = await requestValues(connQ(conn), companyId, data);
    const uid = await generateUID(conn, companyId, 'BDREQ');
    await insertRow(conn, 'BreakdownRequests', { CompanyID: companyId, BDRUID: uid, ...values, Status: STATUS_SUBMITTED, OwnerUserID: userId });
    await writeCreateAudit(conn, companyId, 'BreakdownRequests', uid, userId);
    return uid;
  });
}

function assertRequestOpen(status: string): void {
  if (status !== STATUS_SUBMITTED) {
    throw new AppError('This request has been completed, so it can no longer be changed.', 409);
  }
}

export async function updateRequest(companyId: number, userId: number, uid: string, data: BreakdownRequestInput): Promise<boolean> {
  return withTransaction(async (conn) => {
    const q = connQ(conn);
    const current = await lockRow<BreakdownRequest>(q, 'BreakdownRequests', 'BDRUID', companyId, uid);
    if (!current) throw new AppError('Breakdown request not found', 404);
    assertRequestOpen(current.Status);
    const values = await requestValues(q, companyId, data, current);
    return updateRow(conn, 'BreakdownRequests', 'BDRUID', companyId, uid, current as unknown as Row, values, userId);
  });
}

export async function deleteRequest(companyId: number, userId: number, uid: string): Promise<void> {
  await withTransaction(async (conn) => {
    const q = connQ(conn);
    const current = await lockRow<BreakdownRequest>(q, 'BreakdownRequests', 'BDRUID', companyId, uid);
    if (!current) throw new AppError('Breakdown request not found', 404);
    const [completion] = await q('SELECT BDCUID FROM BreakdownCompletions WHERE CompanyID = ? AND BDRUID = ?', [companyId, uid]);
    if (completion) {
      throw new AppError(`This request has a completion (${completion.BDCUID}). Delete that first.`, 409);
    }
    await q('DELETE FROM BreakdownRequests WHERE CompanyID = ? AND BDRUID = ?', [companyId, uid]);
    await writeDeleteAudit(conn, companyId, 'BreakdownRequests', uid, `${current.MachineName}, ${current.BDDate} ${current.StartTime}`, userId);
  });
}

// ---------------------------------------------------------------------------
// Breakdown Completion
// ---------------------------------------------------------------------------

/** The values of the breakdown a completion is measured against (from the request, or copied from it). */
interface BreakdownStart {
  date: string;
  startTime: string;
  arrivalDate: string | null;
  arrivalTime: string | null;
}

async function completionValues(
  q: Q,
  companyId: number,
  data: CompletionInput,
  start: BreakdownStart,
  current?: BreakdownCompletion
): Promise<Row> {
  const errors = completionErrors({
    requestDate: start.date,
    requestStartTime: start.startTime,
    arrivalDate: start.arrivalDate,
    arrivalTime: start.arrivalTime,
    completionDate: data.CompletionDate,
    workStartTime: data.WorkStartTime,
    completionTime: data.CompletionTime,
  });
  const [field, message] = Object.entries(errors)[0] ?? [];
  if (message) throw new AppError(message, 400, field);

  const config = await getBreakdownConfig(companyId, q);
  const category = resolveOption(config, 'category', data.Category, 'Category', current && { key: current.CategoryKey, label: current.CategoryLabel });
  const condition = resolveOption(
    config,
    'machineCondition',
    data.MachineCondition,
    'MachineCondition',
    current && { key: current.MachineConditionKey, label: current.MachineConditionLabel }
  );
  const doneByName =
    current && current.DoneByEmployeeUID === data.DoneByEmployeeUID
      ? current.DoneByName
      : (await getPickableEmployee(q, companyId, data.DoneByEmployeeUID, 'DoneByEmployeeUID')).EmployeeName;

  return {
    CategoryKey: category.key,
    CategoryLabel: category.label,
    CompletionDate: data.CompletionDate,
    WorkStartTime: data.WorkStartTime,
    CompletionTime: data.CompletionTime,
    DoneByEmployeeUID: data.DoneByEmployeeUID,
    DoneByName: doneByName,
    CompletionRemark: data.CompletionRemark,
    Remark: data.Remark,
    MachineConditionKey: condition.key,
    MachineConditionLabel: condition.label,
    UnderDate:
      current && current.CompletionDate === data.CompletionDate && current.CompletionTime === data.CompletionTime
        ? current.UnderDate
        : underDate(data.CompletionDate, data.CompletionTime, config.cutoffs.completion),
    DurationMinutes: minutesBetween(start.date, start.startTime, data.CompletionDate, data.CompletionTime),
  };
}

const spareInputs = (data: CompletionInput) => data.Spares.map((r) => ({ ItemUID: r.ItemUID, Qty: r.Qty as number }));

export async function createCompletion(companyId: number, userId: number, bdrUID: string, data: CompletionInput) {
  return withTransaction(async (conn) => {
    const q = connQ(conn);
    const request = await lockRow<BreakdownRequest>(q, 'BreakdownRequests', 'BDRUID', companyId, bdrUID);
    if (!request) throw new AppError('The selected breakdown request was not found.', 400, 'BDRUID');
    if (request.EntryOfKey !== ENTRY_BREAKDOWN) {
      throw new AppError('Only a breakdown entry can be completed.', 400, 'BDRUID');
    }
    if (request.Status !== STATUS_SUBMITTED) {
      throw new AppError('This breakdown request has already been completed.', 409, 'BDRUID');
    }

    const values = await completionValues(q, companyId, data, {
      date: request.BDDate,
      startTime: request.StartTime,
      arrivalDate: request.ArrivalDate,
      arrivalTime: request.ArrivalTime,
    });
    const uid = await generateUID(conn, companyId, 'BDC');
    await insertRow(conn, 'BreakdownCompletions', {
      CompanyID: companyId,
      BDCUID: uid,
      BDRUID: bdrUID,
      ...values,
      MachineName: request.MachineName,
      MachineIdNo: request.MachineIdNo,
      Department: request.Department,
      RequestDate: request.BDDate,
      RequestStartTime: request.StartTime,
      RequestUnderDate: request.UnderDate,
      ShiftKey: request.ShiftKey,
      ShiftLabel: request.ShiftLabel,
      CriticalityKeys: request.CriticalityKeys,
      CriticalityLabels: request.CriticalityLabels,
      ArrivalDate: request.ArrivalDate,
      ArrivalTime: request.ArrivalTime,
      BreakdownDescription: request.Nature,
      Status: STATUS_SUBMITTED,
      OwnerUserID: userId,
    });
    await writeCreateAudit(conn, companyId, 'BreakdownCompletions', uid, userId);
    const spares = await replaceSpares(conn, companyId, uid, spareInputs(data), userId);
    await setStatus(conn, 'BreakdownRequests', 'BDRUID', companyId, bdrUID, request.Status, STATUS_COMPLETED, userId);
    return { uid, warnings: spares.warnings };
  });
}

function assertNotAnalysed(status: string): void {
  if (status !== STATUS_SUBMITTED) {
    throw new AppError('This completion has an analysis, so it can no longer be changed.', 409);
  }
}

export async function updateCompletion(companyId: number, userId: number, uid: string, data: CompletionInput) {
  return withTransaction(async (conn) => {
    const q = connQ(conn);
    const current = await lockRow<BreakdownCompletion>(q, 'BreakdownCompletions', 'BDCUID', companyId, uid);
    if (!current) throw new AppError('Breakdown completion not found', 404);
    assertNotAnalysed(current.Status);

    const values = await completionValues(
      q,
      companyId,
      data,
      { date: current.RequestDate, startTime: current.RequestStartTime, arrivalDate: current.ArrivalDate, arrivalTime: current.ArrivalTime },
      current
    );
    const spares = await replaceSpares(conn, companyId, uid, spareInputs(data), userId);
    const changed = await updateRow(conn, 'BreakdownCompletions', 'BDCUID', companyId, uid, current as unknown as Row, values, userId, spares.changed);
    return { changed, warnings: spares.warnings };
  });
}

export async function deleteCompletion(companyId: number, userId: number, uid: string): Promise<void> {
  await withTransaction(async (conn) => {
    const q = connQ(conn);
    const current = await lockRow<BreakdownCompletion>(q, 'BreakdownCompletions', 'BDCUID', companyId, uid);
    if (!current) throw new AppError('Breakdown completion not found', 404);
    const [analysis] = await q('SELECT BDAUID FROM BreakdownAnalyses WHERE CompanyID = ? AND BDCUID = ?', [companyId, uid]);
    if (analysis) {
      throw new AppError(`This completion has an analysis (${analysis.BDAUID}). Delete that first.`, 409);
    }
    await replaceSpares(conn, companyId, uid, [], userId); // gives the quantities back to stock
    await q('DELETE FROM BreakdownCompletions WHERE CompanyID = ? AND BDCUID = ?', [companyId, uid]);
    const request = await lockRow<BreakdownRequest>(q, 'BreakdownRequests', 'BDRUID', companyId, current.BDRUID);
    if (request) {
      await setStatus(conn, 'BreakdownRequests', 'BDRUID', companyId, current.BDRUID, request.Status, STATUS_SUBMITTED, userId);
    }
    await writeDeleteAudit(conn, companyId, 'BreakdownCompletions', uid, `${current.BDRUID}, ${current.MachineName}, ${current.CompletionDate}`, userId);
  });
}

// ---------------------------------------------------------------------------
// Breakdown Analysis
// ---------------------------------------------------------------------------

async function analysisValues(q: Q, companyId: number, data: AnalysisInput, current?: BreakdownAnalysis): Promise<Row> {
  const config = await getBreakdownConfig(companyId, q);
  const status = resolveOption(
    config,
    'analysisStatus',
    data.AnalysisStatus,
    'AnalysisStatus',
    current && { key: current.AnalysisStatusKey, label: current.AnalysisStatusLabel }
  );
  const action = resolveOption(config, 'finalAction', data.FinalAction, 'FinalAction', current && { key: current.FinalActionKey, label: current.FinalActionLabel });
  const rootCause = data.RootCauseType
    ? resolveOption(config, 'rootCause', data.RootCauseType, 'RootCauseType', current && { key: current.RootCauseTypeKey, label: current.RootCauseTypeLabel })
    : null;
  return {
    AnalysisStatusKey: status.key,
    AnalysisStatusLabel: status.label,
    AnalysisRemark: data.AnalysisRemark,
    FinalActionKey: action.key,
    FinalActionLabel: action.label,
    Phenomenon: data.Phenomenon,
    Symptom: data.Symptom,
    Why1: data.Why1,
    Why2: data.Why2,
    Why3: data.Why3,
    Why4: data.Why4,
    Why5: data.Why5,
    RootCauseTypeKey: rootCause?.key ?? null,
    RootCauseTypeLabel: rootCause?.label ?? null,
    RootCause: data.RootCause,
  };
}

export async function getPreventiveActions(q: Q, companyId: number, bdaUID: string): Promise<BreakdownPreventiveAction[]> {
  return (await q(
    `SELECT SrNo, ActionPlan, TargetDate, ActualDate, ResponsibleEmployeeUID, ResponsibleName, CompletionDetails
     FROM BreakdownPreventiveActions WHERE CompanyID = ? AND BDAUID = ? ORDER BY SrNo`,
    [companyId, bdaUID]
  )) as BreakdownPreventiveAction[];
}

/** Replaces the preventive action rows. Returns true when they differ from what was stored. */
async function replaceActions(conn: PoolConnection, companyId: number, bdaUID: string, data: AnalysisInput, userId: number): Promise<boolean> {
  const q = connQ(conn);
  const before = await getPreventiveActions(q, companyId, bdaUID);

  const after: BreakdownPreventiveAction[] = [];
  for (let i = 0; i < data.Actions.length; i++) {
    const row = data.Actions[i];
    let name: string | null = null;
    if (row.ResponsibleEmployeeUID) {
      const kept = before.find((b) => b.ResponsibleEmployeeUID === row.ResponsibleEmployeeUID);
      name = kept
        ? kept.ResponsibleName
        : (await getPickableEmployee(q, companyId, row.ResponsibleEmployeeUID, `Actions.${i}.ResponsibleEmployeeUID`)).EmployeeName;
    }
    after.push({ SrNo: i + 1, ...row, ResponsibleName: name });
  }

  const describe = (rows: BreakdownPreventiveAction[]) =>
    rows
      .map((r) => [r.ActionPlan, r.TargetDate, r.ActualDate, r.ResponsibleName, r.CompletionDetails].map((v) => v ?? '-').join(' | '))
      .join(' ; ') || null;
  if (describe(before) === describe(after)) return false;

  await q('DELETE FROM BreakdownPreventiveActions WHERE CompanyID = ? AND BDAUID = ?', [companyId, bdaUID]);
  for (const row of after) {
    await q(
      `INSERT INTO BreakdownPreventiveActions
         (CompanyID, BDAUID, SrNo, ActionPlan, TargetDate, ActualDate, ResponsibleEmployeeUID, ResponsibleName, CompletionDetails, CreatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [companyId, bdaUID, row.SrNo, row.ActionPlan, row.TargetDate, row.ActualDate, row.ResponsibleEmployeeUID, row.ResponsibleName, row.CompletionDetails]
    );
  }
  await writeAuditLog(conn, [
    {
      companyId,
      tableName: 'BreakdownAnalyses',
      recordId: bdaUID,
      actionType: 'UPDATE',
      fieldName: 'PreventiveActions',
      oldValue: describe(before),
      newValue: describe(after),
      changedByUserID: userId,
    },
  ]);
  return true;
}

export async function createAnalysis(companyId: number, userId: number, bdcUID: string, data: AnalysisInput): Promise<string> {
  return withTransaction(async (conn) => {
    const q = connQ(conn);
    const completion = await lockRow<BreakdownCompletion>(q, 'BreakdownCompletions', 'BDCUID', companyId, bdcUID);
    if (!completion) throw new AppError('The selected breakdown completion was not found.', 400, 'BDCUID');
    if (completion.Status !== STATUS_SUBMITTED) {
      throw new AppError('This breakdown already has an analysis.', 409, 'BDCUID');
    }
    const values = await analysisValues(q, companyId, data);
    const uid = await generateUID(conn, companyId, 'BDA');
    await insertRow(conn, 'BreakdownAnalyses', {
      CompanyID: companyId,
      BDAUID: uid,
      BDCUID: bdcUID,
      BDRUID: completion.BDRUID,
      RequestDate: completion.RequestDate,
      RequestStartTime: completion.RequestStartTime,
      UnderDate: completion.UnderDate,
      CriticalityKeys: completion.CriticalityKeys,
      CriticalityLabels: completion.CriticalityLabels,
      MachineName: completion.MachineName,
      MachineIdNo: completion.MachineIdNo,
      Department: completion.Department,
      CompletionDate: completion.CompletionDate,
      WorkStartTime: completion.WorkStartTime,
      CompletionTime: completion.CompletionTime,
      DurationMinutes: completion.DurationMinutes,
      DoneByName: completion.DoneByName,
      MachineConditionLabel: completion.MachineConditionLabel,
      BreakdownDescription: completion.BreakdownDescription,
      CompletionRemark: completion.CompletionRemark,
      Remark: completion.Remark,
      ...values,
      OwnerUserID: userId,
    });
    await writeCreateAudit(conn, companyId, 'BreakdownAnalyses', uid, userId);
    await replaceActions(conn, companyId, uid, data, userId);
    await setStatus(conn, 'BreakdownCompletions', 'BDCUID', companyId, bdcUID, completion.Status, values.AnalysisStatusKey as string, userId);
    return uid;
  });
}

export async function updateAnalysis(companyId: number, userId: number, uid: string, data: AnalysisInput): Promise<boolean> {
  return withTransaction(async (conn) => {
    const q = connQ(conn);
    const current = await lockRow<BreakdownAnalysis>(q, 'BreakdownAnalyses', 'BDAUID', companyId, uid);
    if (!current) throw new AppError('Breakdown analysis not found', 404);
    const values = await analysisValues(q, companyId, data, current);
    const actionsChanged = await replaceActions(conn, companyId, uid, data, userId);
    const changed = await updateRow(conn, 'BreakdownAnalyses', 'BDAUID', companyId, uid, current as unknown as Row, values, userId, actionsChanged);
    const completion = await lockRow<BreakdownCompletion>(q, 'BreakdownCompletions', 'BDCUID', companyId, current.BDCUID);
    if (completion) {
      await setStatus(conn, 'BreakdownCompletions', 'BDCUID', companyId, current.BDCUID, completion.Status, values.AnalysisStatusKey as string, userId);
    }
    return changed;
  });
}

export async function deleteAnalysis(companyId: number, userId: number, uid: string): Promise<void> {
  await withTransaction(async (conn) => {
    const q = connQ(conn);
    const current = await lockRow<BreakdownAnalysis>(q, 'BreakdownAnalyses', 'BDAUID', companyId, uid);
    if (!current) throw new AppError('Breakdown analysis not found', 404);
    await q('DELETE FROM BreakdownPreventiveActions WHERE CompanyID = ? AND BDAUID = ?', [companyId, uid]);
    await q('DELETE FROM BreakdownAnalyses WHERE CompanyID = ? AND BDAUID = ?', [companyId, uid]);
    const completion = await lockRow<BreakdownCompletion>(q, 'BreakdownCompletions', 'BDCUID', companyId, current.BDCUID);
    if (completion) {
      await setStatus(conn, 'BreakdownCompletions', 'BDCUID', companyId, current.BDCUID, completion.Status, STATUS_SUBMITTED, userId);
    }
    await writeDeleteAudit(conn, companyId, 'BreakdownAnalyses', uid, `${current.BDCUID}, ${current.MachineName}`, userId);
  });
}
