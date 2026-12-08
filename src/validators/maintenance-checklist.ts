// ============================================================================
// QCLink — Zod validators for the Maintenance Checklist Master
// ============================================================================

import { z } from 'zod';
import { todayIST } from '@/lib/plans';
import {
  CHECKLIST_TYPES,
  CHECKPOINT_PARAMETERS,
  DEFINED_VALUE_MODES,
  FREQUENCY_DAYS,
  MAX_CHECK_POINTS,
  definedMaxApplies,
  duplicateRows,
  definedMinApplies,
  needsLastDone,
} from '@/lib/maintenance';
import { decimalNullable, optionalDate, optionalText, requiredText, wholeNumber } from './common';

/** One row of "Check Point Details". */
export const checkPointRowSchema = z
  .object({
    // the server numbers the rows 1..N itself, so whatever number arrives is ignored
    SrNo: z.union([z.number(), z.string()]).optional(),
    CheckPoint: requiredText('Check Point', 500),
    Parameter: z.enum(CHECKPOINT_PARAMETERS, { message: 'Select a parameter' }),
    DefinedValue: z
      .union([z.enum(DEFINED_VALUE_MODES), z.literal(''), z.null(), z.undefined()])
      .transform((v) => (v === '' || v == null ? null : v))
      .optional(),
    // a value left out altogether counts the same as an empty one
    DefinedMin: decimalNullable.optional(),
    DefinedMax: decimalNullable.optional(),
  })
  .superRefine((row, ctx) => {
    // Defined Min / Max are asked for only for the defined values that need them
    if (definedMinApplies(row.DefinedValue) && row.DefinedMin == null) {
      ctx.addIssue({ code: 'custom', path: ['DefinedMin'], message: 'Defined Min is required' });
    }
    if (definedMaxApplies(row.DefinedValue) && row.DefinedMax == null) {
      ctx.addIssue({ code: 'custom', path: ['DefinedMax'], message: 'Defined Max is required' });
    }
    if (
      row.DefinedValue === 'Min-Max' &&
      row.DefinedMin != null &&
      row.DefinedMax != null &&
      row.DefinedMax < row.DefinedMin
    ) {
      ctx.addIssue({ code: 'custom', path: ['DefinedMax'], message: 'Max cannot be less than Min' });
    }
  })
  // a Min or Max that does not apply to the chosen defined value is never kept
  .transform((row) => ({
    ...row,
    DefinedValue: row.DefinedValue ?? null,
    DefinedMin: definedMinApplies(row.DefinedValue) ? (row.DefinedMin ?? null) : null,
    DefinedMax: definedMaxApplies(row.DefinedValue) ? (row.DefinedMax ?? null) : null,
  }));

const frequencySchema = wholeNumber('Frequency', 1, 365).refine(
  (n) => (FREQUENCY_DAYS as readonly number[]).includes(n),
  { message: 'Select a frequency' }
);

export const checklistSchema = z
  .object({
    MUID: z.string({ message: 'Select a machine' }).trim().min(1, 'Select a machine').max(20),
    ChecklistType: z.enum(CHECKLIST_TYPES, { message: 'Select the type' }),
    FrequencyDays: frequencySchema,
    ChecklistName: requiredText('Checklist Name', 200),
    RefNo: optionalText(100),
    LastMaintenanceDate: optionalDate,
    SupervisorEmployeeUID: z.string({ message: 'Select a supervisor' }).trim().min(1, 'Select a supervisor').max(20),
    CheckPoints: z
      .array(checkPointRowSchema)
      .min(1, 'Add at least one check point')
      .max(MAX_CHECK_POINTS, `At most ${MAX_CHECK_POINTS} check points`)
      .superRefine((rows, ctx) => {
        // the same check point written twice in one checklist would be inspected twice
        for (const [row, first] of Object.entries(duplicateRows(rows.map((r) => r.CheckPoint)))) {
          ctx.addIssue({
            code: 'custom',
            path: [Number(row), 'CheckPoint'],
            message: `Same as check point #${first + 1}. Each check point should appear once.`,
          });
        }
      }),
  })
  .superRefine((data, ctx) => {
    if (needsLastDone(data.FrequencyDays)) {
      if (!data.LastMaintenanceDate) {
        ctx.addIssue({ code: 'custom', path: ['LastMaintenanceDate'], message: 'Last Maintenance Done Date is required' });
      } else if (data.LastMaintenanceDate > todayIST()) {
        ctx.addIssue({ code: 'custom', path: ['LastMaintenanceDate'], message: 'Last Maintenance Done Date cannot be in the future' });
      }
    }
  })
  // a daily checklist (every 1 day) has no last-done date
  .transform((data) => ({
    ...data,
    LastMaintenanceDate: needsLastDone(data.FrequencyDays) ? data.LastMaintenanceDate : null,
  }));

/** Create and update take the same full form. */
export const createChecklistSchema = checklistSchema;
export const updateChecklistSchema = checklistSchema;

export type CheckPointRowInput = z.input<typeof checkPointRowSchema>;
export type ChecklistInput = z.infer<typeof checklistSchema>;
