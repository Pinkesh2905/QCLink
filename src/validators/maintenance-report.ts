// ============================================================================
// QCLink — Zod validators for Maintenance Task Reporting
// ============================================================================

import { z } from 'zod';
import { MAX_SPARES, duplicateRows } from '@/lib/maintenance';
import { decimalNullable, notInFuture, optionalText, requiredDate, wholeNumber } from './common';
import { MAX_TASK_MINUTES } from './maintenance-plan';

/** One row of "Spares Used". The item's details are pulled from the Store Master on the server. */
export const spareRowSchema = z.object({
  // the server numbers the rows 1..N itself, so whatever number arrives is ignored
  SrNo: z.union([z.number(), z.string()]).optional(),
  ItemUID: z.string({ message: 'Select an item' }).trim().min(1, 'Select an item').max(20),
  Qty: decimalNullable.optional().refine((n) => n != null && n > 0, { message: 'Enter a quantity greater than 0' }),
});

const reportFields = {
  ReportDate: notInFuture(requiredDate('Date'), 'Date'),
  TimeTakenMinutes: wholeNumber('Time Taken', 1, MAX_TASK_MINUTES),
  CompletedByEmployeeUID: z.string({ message: 'Select who completed the task' }).trim().min(1, 'Select who completed the task').max(20),
  Remark: optionalText(2000),
  Spares: z
    .array(spareRowSchema)
    .max(MAX_SPARES, `At most ${MAX_SPARES} spares`)
    .superRefine((rows, ctx) => {
      // the same spare twice in one report is almost always a slip: add its quantities into one row instead
      for (const [row, first] of Object.entries(duplicateRows(rows.map((r) => r.ItemUID)))) {
        ctx.addIssue({
          code: 'custom',
          path: [Number(row), 'ItemUID'],
          message: `This item is already added in spare #${first + 1}. Use one row per item.`,
        });
      }
    }),
};

export const createReportSchema = z.object({
  MTPUID: z.string({ message: 'Select the plan task' }).trim().min(1, 'Select the plan task').max(20),
  ...reportFields,
});

/** The plan task a report belongs to cannot be changed afterwards. */
export const updateReportSchema = z.object(reportFields);

export type SpareRowInput = z.input<typeof spareRowSchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
export type UpdateReportInput = z.infer<typeof updateReportSchema>;
