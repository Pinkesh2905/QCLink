// ============================================================================
// QCLink — Zod validators for the Breakdown modules
// Whether a chosen option exists for the company is checked on the server
// (lib/breakdown-server.ts), because each company has its own lists.
// ============================================================================

import { z } from 'zod';
import {
  ENTRY_BREAKDOWN,
  ENTRY_NO_PRODUCTION,
  MAX_PREVENTIVE_ACTIONS,
  REASON_OTHER,
  ROOT_CAUSE_OTHER,
  arrivalErrors,
  isTime,
  needsEndTime,
} from '@/lib/breakdown';
import { MAX_SPARES, duplicateRows } from '@/lib/maintenance';
import { decimalNullable, notInFuture, optionalDate, optionalText, requiredDate, requiredText } from './common';

const choice = (message: string) => z.string({ message }).trim().min(1, message).max(40);

const uid = (message: string) => z.string({ message }).trim().min(1, message).max(20);

const requiredTime = (label: string) =>
  z
    .string({ message: `${label} is required` })
    .min(1, `${label} is required`)
    .refine(isTime, { message: 'Enter the time as HH:mm (00:00 to 23:59)' });

const optionalTime = z
  .string()
  .nullish()
  .transform((v) => (v == null || v.trim() === '' ? null : v.trim()))
  .refine((v) => v === null || isTime(v), { message: 'Enter the time as HH:mm (00:00 to 23:59)' });

// ---------------------------------------------------------------------------
// Breakdown Request
// ---------------------------------------------------------------------------

export const breakdownRequestSchema = z
  .object({
    EntryOf: choice('Select the entry type'),
    MUID: uid('Select a machine'),
    Criticality: z.array(z.string().max(40)).max(20).optional(),
    BDDate: notInFuture(requiredDate('Date'), 'Date'),
    StartTime: requiredTime('Start Time'),
    Shift: choice('Select the shift'),
    EndTime: optionalTime,
    ArrivalDate: notInFuture(optionalDate, 'Arrival date'),
    ArrivalTime: optionalTime,
    Reason: optionalText(40),
    OtherReason: optionalText(500),
    Nature: requiredText('Nature of Breakdown', 2000),
    RaisedByEmployeeUID: uid('Select who raised it'),
  })
  .superRefine((d, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (d.EntryOf === ENTRY_BREAKDOWN && !d.Criticality?.length) issue('Criticality', 'Select the criticality');
    if (needsEndTime(d.EntryOf) && !d.EndTime) issue('EndTime', 'End Time is required');
    if (d.EntryOf === ENTRY_NO_PRODUCTION && !d.Reason) issue('Reason', 'Select the reason for no production');
    for (const [field, message] of Object.entries(arrivalErrors({ date: d.BDDate, startTime: d.StartTime, arrivalDate: d.ArrivalDate, arrivalTime: d.ArrivalTime }))) {
      issue(field, message);
    }
  })
  // a field that is not shown for this entry type is never kept
  .transform((d) => {
    const reason = d.EntryOf === ENTRY_NO_PRODUCTION ? d.Reason : null;
    return {
      ...d,
      Criticality: d.EntryOf === ENTRY_BREAKDOWN ? [...new Set(d.Criticality ?? [])] : [],
      EndTime: needsEndTime(d.EntryOf) ? d.EndTime : null,
      Reason: reason,
      OtherReason: reason === REASON_OTHER ? d.OtherReason : null,
    };
  });

// ---------------------------------------------------------------------------
// Breakdown Completion
// ---------------------------------------------------------------------------

const spareRow = z.object({
  ItemUID: uid('Select a spare'),
  Qty: decimalNullable.optional().refine((n) => n != null && n > 0, { message: 'Enter a quantity greater than 0' }),
});

const completionFields = {
  Category: choice('Select the category'),
  CompletionDate: notInFuture(requiredDate('BD Completion Date'), 'BD Completion Date'),
  WorkStartTime: requiredTime('Work Start Time'),
  CompletionTime: requiredTime('BD Completion Time'),
  DoneByEmployeeUID: uid('Select who did the maintenance'),
  CompletionRemark: requiredText('Breakdown Completion Remark', 2000),
  Remark: optionalText(2000),
  MachineCondition: choice('Select the machine condition'),
  Spares: z
    .array(spareRow)
    .max(MAX_SPARES, `At most ${MAX_SPARES} spares`)
    .superRefine((rows, ctx) => {
      for (const [row, first] of Object.entries(duplicateRows(rows.map((r) => r.ItemUID)))) {
        ctx.addIssue({ code: 'custom', path: [Number(row), 'ItemUID'], message: `This item is already added in spare #${first + 1}. Use one row per item.` });
      }
    }),
};

export const createCompletionSchema = z.object({ BDRUID: uid('Select the breakdown request'), ...completionFields });

/** The request a completion belongs to cannot be changed afterwards. */
export const updateCompletionSchema = z.object(completionFields);

// ---------------------------------------------------------------------------
// Breakdown Analysis
// ---------------------------------------------------------------------------

const preventiveRow = z.object({
  ActionPlan: optionalText(2000),
  TargetDate: optionalDate,
  ActualDate: notInFuture(optionalDate, 'Actual date'),
  ResponsibleEmployeeUID: optionalText(20),
  CompletionDetails: optionalText(2000),
});

const analysisFields = {
  AnalysisStatus: choice('Select the analysis status'),
  AnalysisRemark: requiredText('Breakdown Analysis Remark', 2000),
  FinalAction: choice('Select your final action'),
  Phenomenon: requiredText('Breakdown Physical Phenomenon', 2000),
  Symptom: requiredText('Symptom before breakdown', 2000),
  Why1: optionalText(2000),
  Why2: optionalText(2000),
  Why3: optionalText(2000),
  Why4: optionalText(2000),
  Why5: optionalText(2000),
  RootCauseType: optionalText(40),
  RootCause: optionalText(2000),
  Actions: z.array(preventiveRow).max(MAX_PREVENTIVE_ACTIONS, `At most ${MAX_PREVENTIVE_ACTIONS} preventive actions`),
};

type AnalysisShape = z.output<z.ZodObject<typeof analysisFields>>;

function checkRootCause(d: AnalysisShape, ctx: z.RefinementCtx) {
  if (d.RootCauseType === ROOT_CAUSE_OTHER && !d.RootCause) {
    ctx.addIssue({ code: 'custom', path: ['RootCause'], message: 'Root Cause is required' });
  }
}

function tidyAnalysis<T extends AnalysisShape>(d: T): T {
  return {
    ...d,
    RootCause: d.RootCauseType === ROOT_CAUSE_OTHER ? d.RootCause : null,
    // rows with nothing filled in are dropped
    Actions: d.Actions.filter((r) => Object.values(r).some((v) => v !== null)),
  };
}

export const createAnalysisSchema = z
  .object({ BDCUID: uid('Select the breakdown'), ...analysisFields })
  .superRefine(checkRootCause)
  .transform(tidyAnalysis);

/** The completion an analysis belongs to cannot be changed afterwards. */
export const updateAnalysisSchema = z.object(analysisFields).superRefine(checkRootCause).transform(tidyAnalysis);

export type BreakdownRequestInput = z.infer<typeof breakdownRequestSchema>;
export type CompletionInput = z.infer<typeof updateCompletionSchema>;
export type AnalysisInput = z.infer<typeof updateAnalysisSchema>;

// ---------------------------------------------------------------------------
// Admin: per-company option lists and cut-off times
// ---------------------------------------------------------------------------

export const breakdownSettingsSchema = z.object({
  cutoffs: z.object({ request: requiredTime('Request cut-off'), completion: requiredTime('Completion cut-off') }),
  lists: z.record(
    z.string(),
    z.array(z.object({ key: z.string().max(40).optional(), label: requiredText('Option name', 100) })).max(100)
  ),
});
