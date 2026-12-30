// ============================================================================
// QCLink — Breakdown modules: option lists and rules
// Breakdown Request, Breakdown Completion and Breakdown Analysis share these.
// Pure code (no database), so the forms in the browser, the server routes and the
// tests use exactly the same rules.
// ============================================================================

import { addDays } from './plans';

// ---------------------------------------------------------------------------
// Option lists — the defaults. A Vezapp admin can change them per company
// (Admin Panel → Module Settings). Rules match the `key`, never the label.
// ---------------------------------------------------------------------------

export interface Option {
  key: string;
  label: string;
}

export interface OptionListDef {
  key: ListKey;
  title: string;
  defaults: Option[];
  /** Keys a rule depends on: they can be renamed but never removed */
  system: string[];
  /** false = the list is fixed, its options can only be renamed */
  allowAdd: boolean;
}

export type ListKey =
  | 'entryOf'
  | 'criticality'
  | 'shift'
  | 'reason'
  | 'category'
  | 'machineCondition'
  | 'analysisStatus'
  | 'finalAction'
  | 'rootCause';

export const ENTRY_BREAKDOWN = 'BREAKDOWN';
export const ENTRY_SELF_RESOLVED = 'SELF_RESOLVED';
export const ENTRY_NO_PRODUCTION = 'NO_PRODUCTION';
export const REASON_OTHER = 'OTHER';
export const ROOT_CAUSE_OTHER = 'OTHER';

const list = (pairs: [string, string][]): Option[] => pairs.map(([key, label]) => ({ key, label }));

export const OPTION_LISTS: OptionListDef[] = [
  {
    key: 'entryOf',
    title: 'Entry Of',
    defaults: list([
      [ENTRY_BREAKDOWN, 'Breakdown'],
      [ENTRY_SELF_RESOLVED, 'Self Resolved'],
      [ENTRY_NO_PRODUCTION, 'No Production'],
    ]),
    system: [ENTRY_BREAKDOWN, ENTRY_SELF_RESOLVED, ENTRY_NO_PRODUCTION],
    allowAdd: false,
  },
  { key: 'criticality', title: 'Criticality (of a breakdown)', defaults: list([['NORMAL', 'Normal'], ['URGENT', 'Urgent']]), system: [], allowAdd: true },
  { key: 'shift', title: 'Shift', defaults: list([['SHIFT_1', 'Shift 1'], ['SHIFT_2', 'Shift 2'], ['SHIFT_3', 'Shift 3']]), system: [], allowAdd: true },
  {
    key: 'reason',
    title: 'Reasons for No Production',
    defaults: list([
      ['BOX_FALLEN', 'Box Fallen on Line'],
      ['CHILL_PREP', 'Chill Preparation'],
      ['CORE_SHORTAGE', 'Core Shortage'],
      ['HEAT_CODE_TIME', 'Heat Code Time'],
      ['HOIST_BREAKDOWN', 'Hoist Breakdown'],
      ['KNOCKOUT_HOLD', 'Knockout Hold'],
      ['LINE_FULL', 'Line is Full'],
      ['MANPOWER_LATE', 'Manpower Late Arrival'],
      ['MANPOWER_SHORTAGE', 'Manpower Shortage'],
      ['MATERIAL_SHORTAGE', 'Material Shortage'],
      ['METAL_DELAY', 'Metal Delay'],
      ['MHS_BREAKDOWN', 'MHS Breakdown'],
      ['NO_POWER', 'No Power/Electricity'],
      ['NO_SCHEDULE', 'No Production Schedule'],
      ['PATTERN_CHANGE', 'Pattern Change Time'],
      ['PATTERN_SHOP_DELAY', 'Pattern Shop Delay'],
      ['PUNCHUT_BREAKDOWN', 'Punchut Breakdown'],
      ['SAND_DELAY', 'Sand Delay'],
      ['SAND_PLANT_BREAKDOWN', 'Sand Plant Breakdown'],
      ['SAND_SHORTAGE', 'Sand Shortage'],
      [REASON_OTHER, 'Other'],
    ]),
    system: [REASON_OTHER],
    allowAdd: true,
  },
  { key: 'category', title: 'Category (of a completion)', defaults: list([['ELECTRICAL', 'Electrical'], ['MECHANICAL', 'Mechanical']]), system: [], allowAdd: true },
  { key: 'machineCondition', title: 'Machine Condition', defaults: list([['MACHINE_OK', 'Machine OK'], ['NOT_REPAIRABLE', 'Machine Not Repairable']]), system: [], allowAdd: true },
  {
    key: 'analysisStatus',
    title: 'Analysis Status',
    defaults: list([['IN_PROGRESS', 'In Progress'], ['ANALYSIS_DONE', 'Analysis Done']]),
    system: ['IN_PROGRESS', 'ANALYSIS_DONE'],
    allowAdd: false,
  },
  {
    key: 'finalAction',
    title: 'What is Your Final Action',
    defaults: list([['SPARES_REPLACED', 'In Case of Spare Parts Replacement'], ['NO_SPARES', 'In Case of No Spare Parts Replacement']]),
    system: [],
    allowAdd: true,
  },
  {
    key: 'rootCause',
    title: 'Root Cause reasons',
    defaults: list([
      ['BASIC_CONDITION', 'Poor basic condition'],
      ['OPERATING_CONDITION', 'Poor Operating Condition'],
      ['DETERIORATION', 'Deterioration'],
      ['WEAK_DESIGN', 'Weak Design'],
      ['POOR_SKILL', 'Poor Skill'],
      ['REPETITIVE', 'Repetitive Breakdown Observed'],
      [ROOT_CAUSE_OTHER, 'Other'],
    ]),
    system: [ROOT_CAUSE_OTHER],
    allowAdd: true,
  },
];

export type OptionLists = Record<ListKey, Option[]>;

export interface Cutoffs {
  /** A breakdown that starts before this time belongs to the previous day */
  request: string;
  /** A completion before this time belongs to the previous day */
  completion: string;
}

export interface BreakdownConfig {
  lists: OptionLists;
  cutoffs: Cutoffs;
}

export const DEFAULT_CUTOFFS: Cutoffs = { request: '07:00', completion: '08:00' };

export function defaultConfig(): BreakdownConfig {
  return {
    lists: Object.fromEntries(OPTION_LISTS.map((l) => [l.key, l.defaults])) as OptionLists,
    cutoffs: DEFAULT_CUTOFFS,
  };
}

export function labelOf(options: Option[], key: string | null | undefined): string | null {
  if (!key) return null;
  return options.find((o) => o.key === key)?.label ?? null;
}

/**
 * An admin's edited list, checked. Existing options keep their key (so records and rules still match
 * after a rename), new ones get one, and the options rules depend on cannot be removed.
 */
export function mergeOptions(
  def: OptionListDef,
  current: Option[],
  sent: { key?: string; label: string }[],
  newKey: () => string = () => `C_${Math.random().toString(36).slice(2, 10).toUpperCase()}`
): { options: Option[] } | { error: string } {
  const known = new Set([...current, ...def.defaults].map((o) => o.key));
  const used = new Set<string>();
  const labels = new Set<string>();
  const options: Option[] = [];

  for (const item of sent) {
    const label = item.label.trim();
    if (!label) return { error: `${def.title}: an option name is empty` };
    if (labels.has(label.toLowerCase())) return { error: `${def.title}: "${label}" is listed twice` };
    if (def.key === 'criticality' && label.includes(',')) return { error: `${def.title}: option names cannot contain a comma` };
    const existing = !!item.key && known.has(item.key) && !used.has(item.key);
    if (!existing && !def.allowAdd) return { error: `${def.title}: options cannot be added to this list` };
    const key = existing ? item.key! : newKey();
    used.add(key);
    labels.add(label.toLowerCase());
    options.push({ key, label });
  }

  if (options.length === 0) return { error: `${def.title}: keep at least one option` };
  const missing = def.defaults.find((d) => def.system.includes(d.key) && !used.has(d.key));
  if (missing) return { error: `${def.title}: "${labelOf(current, missing.key) ?? missing.label}" cannot be removed` };
  return { options };
}

// ---------------------------------------------------------------------------
// Statuses (fixed; the two analysis ones use the Analysis Status labels)
// ---------------------------------------------------------------------------

export const STATUS_SUBMITTED = 'SUBMITTED';
export const STATUS_COMPLETED = 'COMPLETED';

export function statusLabel(status: string, lists?: Pick<OptionLists, 'analysisStatus'>): string {
  if (status === STATUS_SUBMITTED) return 'Submitted';
  if (status === STATUS_COMPLETED) return 'Completed';
  const options = lists?.analysisStatus ?? OPTION_LISTS.find((l) => l.key === 'analysisStatus')!.defaults;
  return labelOf(options, status) ?? status;
}

export const MAX_PREVENTIVE_ACTIONS = 3;

// ---------------------------------------------------------------------------
// Dates and times. Times are "HH:mm" (24 hour), dates "YYYY-MM-DD".
// ---------------------------------------------------------------------------

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_RE.test(value);
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** The working day a time belongs to: before the cut-off it still counts as the previous day. */
export function underDate(date: string, time: string, cutoff: string): string {
  return toMinutes(time) < toMinutes(cutoff) ? addDays(date, -1) : date;
}

/** Minutes from a start time to an end time; an end earlier than the start means it crossed midnight. */
export function sameDayDuration(start: string, end: string): number {
  const diff = toMinutes(end) - toMinutes(start);
  return diff < 0 ? diff + 1440 : diff;
}

/** Minutes between two moments (negative if the second is earlier). */
export function minutesBetween(startDate: string, startTime: string, endDate: string, endTime: string): number {
  const day = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return Date.UTC(y, m - 1, d) / 60000;
  };
  return day(endDate) + toMinutes(endTime) - (day(startDate) + toMinutes(startTime));
}

export function formatDMY(ymd: string | null | undefined): string {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-');
  return `${d}-${m}-${y}`;
}

export function needsEndTime(entryKey: string): boolean {
  return entryKey === ENTRY_SELF_RESOLVED || entryKey === ENTRY_NO_PRODUCTION;
}

/** A breakdown's duration is measured at completion, so the request itself keeps 0. null = not known yet. */
export function requestDuration(entryKey: string, startTime: string, endTime: string | null | undefined): number | null {
  if (entryKey === ENTRY_BREAKDOWN) return 0;
  if (!needsEndTime(entryKey) || !isTime(startTime) || !isTime(endTime)) return null;
  return sameDayDuration(startTime, endTime);
}

/** The maintenance person cannot arrive before the breakdown started. */
export function arrivalErrors(input: {
  date?: string | null;
  startTime?: string | null;
  arrivalDate?: string | null;
  arrivalTime?: string | null;
}): { ArrivalDate?: string; ArrivalTime?: string } {
  const { date, startTime, arrivalDate, arrivalTime } = input;
  if (!date || !arrivalDate) return {};
  if (arrivalDate < date) return { ArrivalDate: 'Arrival date cannot be before the breakdown date' };
  if (arrivalDate === date && isTime(startTime) && isTime(arrivalTime) && arrivalTime < startTime) {
    return { ArrivalTime: 'Arrival time cannot be before the breakdown start time' };
  }
  return {};
}

export const NEGATIVE_DURATION_MESSAGE = 'Completion date and time cannot be before the breakdown start';

/**
 * The completion must fit the breakdown it closes. Work start has no date of its own, so it can only
 * be checked when everything happened on the day of the breakdown.
 */
export function completionErrors(input: {
  requestDate?: string | null;
  requestStartTime?: string | null;
  arrivalDate?: string | null;
  arrivalTime?: string | null;
  completionDate?: string | null;
  workStartTime?: string | null;
  completionTime?: string | null;
}): { CompletionDate?: string; CompletionTime?: string; WorkStartTime?: string } {
  const { requestDate, requestStartTime, arrivalDate, arrivalTime, completionDate, workStartTime, completionTime } = input;
  const errors: { CompletionDate?: string; CompletionTime?: string; WorkStartTime?: string } = {};
  if (!requestDate || !completionDate) return errors;

  if (completionDate < requestDate) {
    errors.CompletionDate = 'Completion date cannot be before the breakdown date';
    return errors;
  }
  const sameDay = completionDate === requestDate;
  if (isTime(completionTime) && isTime(requestStartTime)) {
    if (minutesBetween(requestDate, requestStartTime, completionDate, completionTime) < 0) {
      errors.CompletionTime = NEGATIVE_DURATION_MESSAGE;
    } else if (arrivalDate && isTime(arrivalTime) && minutesBetween(arrivalDate, arrivalTime, completionDate, completionTime) < 0) {
      errors.CompletionTime = `Completion cannot be before the maintenance person arrived (${formatDMY(arrivalDate)} ${arrivalTime})`;
    }
  }
  if (sameDay && isTime(workStartTime)) {
    if (isTime(requestStartTime) && workStartTime < requestStartTime) {
      errors.WorkStartTime = 'Work cannot start before the breakdown started';
    } else if (isTime(completionTime) && workStartTime > completionTime) {
      errors.WorkStartTime = 'Work Start Time cannot be after the BD Completion Time';
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

export interface DeductedSpare {
  itemUID: string;
  qty: number;
  /** Whether this row's quantity was actually taken out of the item's stock */
  deducted: boolean;
}

export interface StockPlan {
  /** How much to take out of each item's stock now (negative = give back) */
  changes: { itemUID: string; delta: number }[];
  /** For each item in the new rows: whether its quantity counts against stock */
  deducted: Record<string, boolean>;
}

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * What an add / edit / delete does to stock: only the difference between what was taken before and
 * what the rows say now. `tracked` answers, for an item that was NOT on the record before, whether it
 * has a stock figure at all (blank stock is never touched). Passing [] as the new rows gives it all back.
 */
export function planStock(
  oldRows: DeductedSpare[],
  newRows: { itemUID: string; qty: number }[],
  tracked: (itemUID: string) => boolean
): StockPlan {
  const before = new Map<string, { qty: number; deducted: boolean }>();
  for (const r of oldRows) {
    const prev = before.get(r.itemUID);
    before.set(r.itemUID, { qty: (prev?.qty ?? 0) + (r.deducted ? r.qty : 0), deducted: (prev?.deducted ?? false) || r.deducted });
  }
  const after = new Map<string, number>();
  for (const r of newRows) after.set(r.itemUID, (after.get(r.itemUID) ?? 0) + r.qty);

  const deducted: Record<string, boolean> = {};
  const changes: StockPlan['changes'] = [];
  for (const itemUID of new Set([...before.keys(), ...after.keys()])) {
    const counts = before.has(itemUID) ? before.get(itemUID)!.deducted : tracked(itemUID);
    const delta = round4((counts ? (after.get(itemUID) ?? 0) : 0) - (before.get(itemUID)?.qty ?? 0));
    if (after.has(itemUID)) deducted[itemUID] = counts;
    if (delta !== 0) changes.push({ itemUID, delta });
  }
  return { changes, deducted };
}
