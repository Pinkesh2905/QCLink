// ============================================================================
// QCLink — Zod validators for Maintenance Task Planning
// ============================================================================

import { z } from 'zod';
import { TASK_STATUSES } from '@/lib/maintenance';
import { requiredDate, requiredText, wholeNumber } from './common';

export const MAX_TASK_MINUTES = 100000;

export const planSchema = z.object({
  PlanDate: requiredDate('Plan Date'),
  MUID: z.string({ message: 'Select a machine' }).trim().min(1, 'Select a machine').max(20),
  CheckPointDescription: requiredText('Check Point Description', 1000),
  MaxTimeMinutes: wholeNumber('Max Time', 1, MAX_TASK_MINUTES),
  AssignedToEmployeeUID: z.string({ message: 'Select who the task is assigned to' }).trim().min(1, 'Select who the task is assigned to').max(20),
  TaskStatus: z.enum(TASK_STATUSES, { message: 'Select the task status' }).default('Pending'),
});

/** Create and update take the same full form. */
export const createPlanSchema = planSchema;
export const updatePlanSchema = planSchema;

export type PlanInput = z.infer<typeof planSchema>;
