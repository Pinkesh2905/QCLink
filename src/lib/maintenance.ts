// ============================================================================
// QCLink — Maintenance modules: option lists and rules
// Machine Master, Maintenance Checklist Master, Maintenance Task Planning and
// Maintenance Task Reporting share these. Pure code (no database), so the forms
// in the browser and the server routes use exactly the same lists and rules.
// ============================================================================

import { addDays } from './plans';

export const DEPARTMENTS = [
  'Compressor Room',
  'Control Room',
  'Core Shop',
  'Electrical yard',
  'Fettling Section',
  'Furnace Room',
  'Hand moulding section',
  'KEB Yard',
  'Machine shop',
  'MAIN GATE',
  'Melting Section',
  'Molding',
  'Pattern Shop',
  'Pouring Station',
  'Pump House',
  'Sand Plant',
  'Security room',
  'Store dept',
  'HPML',
  'Lab',
] as const;

export const MACHINE_STATUSES = ['In Use', 'Under Maintenance', 'Scrapped', 'Not in Use'] as const;
export const CRITICALITIES = ['Critical', 'Semicritical', 'Not Critical'] as const;

export const CHECKLIST_TYPES = ['Predictive', 'Preventive'] as const;
/** How often the checklist is done, in days */
export const FREQUENCY_DAYS = [1, 7, 30, 60, 90, 180, 365] as const;

export const CHECKPOINT_PARAMETERS = [
  'Yes / No',
  'OK / Not OK',
  'Accept / Reject',
  'Present / Absent',
  'True / False',
  'Pass / Fail',
  'Safe / Unsafe',
  'Working / Not Working',
  'Clean / Dirty',
  'On / Off',
  'On Time / Delayed',
  'Started / Not Started',
  'Completed / Incomplete',
  'Low / Medium / High',
  'Critical / Major / Minor / None',
  'Excellent / Good / Fair / Poor',
  'Open / In Progress / Closed',
  'Pending / Approved / Rejected',
  'Red / Yellow / Green',
  'Observed Range',
  'Observed Value',
] as const;

export const DEFINED_VALUE_MODES = ['Min-Max', 'Only Min', 'Only Max'] as const;

export const TASK_STATUSES = ['Pending', 'Completed'] as const;

/** Copyable-section limits */
export const MAX_CHECK_POINTS = 50;
export const MAX_SPARES = 10;

export type Department = (typeof DEPARTMENTS)[number];
export type MachineStatus = (typeof MACHINE_STATUSES)[number];
export type Criticality = (typeof CRITICALITIES)[number];
export type ChecklistType = (typeof CHECKLIST_TYPES)[number];
export type CheckpointParameter = (typeof CHECKPOINT_PARAMETERS)[number];
export type DefinedValueMode = (typeof DEFINED_VALUE_MODES)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** A daily checklist (frequency 1) has no "last done" or "due" date; every other frequency does. */
export function needsLastDone(frequencyDays: number): boolean {
  return frequencyDays !== 1;
}

/** Due date = the date the checklist was last done + its frequency in days. null when not applicable. */
export function computeDueDate(lastDoneYMD: string | null | undefined, frequencyDays: number): string | null {
  if (!needsLastDone(frequencyDays) || !lastDoneYMD || !/^\d{4}-\d{2}-\d{2}$/.test(lastDoneYMD)) return null;
  return addDays(lastDoneYMD, frequencyDays);
}

/** "Defined Min" is asked for only when the defined value is Min-Max or Only Min. */
export function definedMinApplies(mode: string | null | undefined): boolean {
  return mode === 'Min-Max' || mode === 'Only Min';
}

/** "Defined Max" is asked for only when the defined value is Min-Max or Only Max. */
export function definedMaxApplies(mode: string | null | undefined): boolean {
  return mode === 'Min-Max' || mode === 'Only Max';
}

/** The text shown for a machine in a dropdown: "Name — ID number". */
export function machineLabel(machine: { MachineName: string; MachineIdNo: string }): string {
  return `${machine.MachineName} — ${machine.MachineIdNo}`;
}

// ---------------------------------------------------------------------------
// Cross-field rules shared by the screens (live errors) and the server (final say)
// ---------------------------------------------------------------------------

/** Text compared without regard to case, outer spaces or repeated spaces ("Oil  Level " = "oil level"). */
export function normalizeForCompare(text: string | null | undefined): string {
  return (text ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * For a list of values, the rows that repeat an earlier row: { rowIndex: indexOfTheFirstRowWithTheSameValue }.
 * Empty values are never duplicates of each other.
 */
export function duplicateRows(values: (string | null | undefined)[]): Record<number, number> {
  const firstSeen = new Map<string, number>();
  const out: Record<number, number> = {};
  values.forEach((v, i) => {
    const key = normalizeForCompare(v);
    if (!key) return;
    const first = firstSeen.get(key);
    if (first === undefined) firstSeen.set(key, i);
    else out[i] = first;
  });
  return out;
}

/**
 * The rules that tie a task report to the task it reports on:
 *  - the work cannot be dated before the day it was planned for
 *  - the time taken cannot be more than the planned max time
 * Returns a message per field that breaks a rule (nothing is checked until the value and the plan are known).
 */
export function reportTimingErrors(input: {
  reportDate?: string | null;
  timeTakenMinutes?: number | null;
  planDate?: string | null;
  maxTimeMinutes?: number | null;
  /** how to show the plan date in the message (the caller's own date format) */
  formatDate: (ymd: string) => string;
}): { ReportDate?: string; TimeTakenMinutes?: string } {
  const out: { ReportDate?: string; TimeTakenMinutes?: string } = {};
  if (input.reportDate && input.planDate && input.reportDate < input.planDate) {
    out.ReportDate = `The date cannot be before the plan date (${input.formatDate(input.planDate)}).`;
  }
  if (
    typeof input.timeTakenMinutes === 'number' &&
    typeof input.maxTimeMinutes === 'number' &&
    input.maxTimeMinutes > 0 &&
    input.timeTakenMinutes > input.maxTimeMinutes
  ) {
    out.TimeTakenMinutes = `Time taken cannot be more than the planned max time (${input.maxTimeMinutes} min).`;
  }
  return out;
}
