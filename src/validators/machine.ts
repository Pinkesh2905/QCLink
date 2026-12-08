// ============================================================================
// QCLink — Zod validators for Machine Master
// ============================================================================

import { z } from 'zod';
import { CRITICALITIES, DEPARTMENTS, MACHINE_STATUSES } from '@/lib/maintenance';
import { notInFuture, optionalDate, optionalText, requiredText } from './common';

export const machineSchema = z.object({
  MachineName: requiredText('Machine Name', 150),
  MachineIdNo: requiredText('Machine Identification No', 80),
  Make: optionalText(100),
  Department: z.enum(DEPARTMENTS, { message: 'Select a department' }),
  InstallationDate: notInFuture(optionalDate, 'Date of installation'),
  MachineStatus: z.enum(MACHINE_STATUSES, { message: 'Select the machine status' }),
  Criticality: z.enum(CRITICALITIES, { message: 'Select the machine criticality' }),
  Remark: optionalText(2000),
});

/** Create and update take the same full form (an update replaces the editable fields). */
export const createMachineSchema = machineSchema;
export const updateMachineSchema = machineSchema;

export type MachineInput = z.infer<typeof machineSchema>;
