// ============================================================================
// QCLink — Breakdown modules: what saving a form will do, in plain words
// Shown above the Submit button so people know the effect before they commit.
// Pure code; it only describes. The rules themselves are in breakdown.ts and
// breakdown-records.ts — change the wording here when a rule changes there.
// ============================================================================

import { ENTRY_BREAKDOWN, formatDMY, isTime, needsEndTime, planStock } from './breakdown';

export interface Effect {
  text: string;
  /** Worth a second look before saving */
  warn?: boolean;
}

export interface Effects {
  /** What happens with the values on the screen now */
  now: Effect[];
  /** What always applies to this kind of entry */
  rules: string[];
}

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

function underDateEffect(underDate: string | null, date: string, time: string, cutoff: string): Effect[] {
  if (!underDate) return [];
  const why = underDate < date && isTime(time) && time < cutoff ? `, because ${time} is before the ${cutoff} cut-off` : '';
  return [{ text: `It is counted under ${formatDMY(underDate)}${why}.` }];
}

// ---------------------------------------------------------------------------

export function requestEffects(input: {
  isEdit: boolean;
  entryKey: string;
  date: string;
  startTime: string;
  endTime: string;
  underDate: string | null;
  cutoff: string;
  duration: number | null;
}): Effects {
  const { isEdit, entryKey, date, startTime, endTime, underDate, cutoff, duration } = input;
  const isBreakdown = entryKey === ENTRY_BREAKDOWN;

  const now: Effect[] = [
    { text: isEdit ? 'Your changes are saved and added to History.' : 'A new request is created with the next BDREQ number, marked Submitted.' },
  ];
  if (!entryKey) {
    now.push({ text: 'Choose “Entry Of” to see what happens next.' });
  } else if (isBreakdown) {
    now.push({ text: 'It waits in Breakdown Completion until the repair is recorded. The breakdown duration is counted then.' });
    if (!isEdit) now.push({ text: 'You can add the maintenance person’s arrival time afterwards, by opening this request.' });
  } else if (needsEndTime(entryKey)) {
    now.push({ text: 'Nothing more is needed for this entry: it does not go to Breakdown Completion or Analysis.' });
    if (duration !== null) {
      now.push(
        endTime < startTime
          ? { text: `End Time is earlier than Start Time, so it is taken as ending the next day: ${duration} minutes.`, warn: true }
          : { text: `Duration saved: ${duration} minutes (${startTime} to ${endTime}).` }
      );
    }
  }
  now.push(...underDateEffect(underDate, date, startTime, cutoff));

  const rules: string[] = [];
  if (isBreakdown) rules.push('Once its completion is saved, this request is locked and can no longer be edited.');
  rules.push(
    isBreakdown ? 'Only an admin can delete it, and only after its completion is deleted.' : 'Only an admin can delete it.',
    'If dropdown names or cut-off times are changed later, this entry keeps what it was saved with. The under date is worked out again only if you change the date or start time.'
  );
  return { now, rules };
}

// ---------------------------------------------------------------------------

export interface SpareForEffect {
  itemUID: string;
  name: string;
  unit: string | null;
  qty: number | null;
  /** Stock now: a number, null = the item has no stock figure, undefined = not known on this screen */
  stock?: number | null;
}

export interface SavedSpareForEffect {
  itemUID: string;
  name: string;
  unit: string | null;
  qty: number;
  deducted: boolean;
}

/** What the spare rows do to Store Master stock */
export function stockEffects(isEdit: boolean, saved: SavedSpareForEffect[], rows: SpareForEffect[]): Effect[] {
  const chosen = rows.filter((r) => r.itemUID && r.qty !== null && r.qty > 0);
  const find = (itemUID: string) => chosen.find((r) => r.itemUID === itemUID) ?? saved.find((r) => r.itemUID === itemUID)!;
  const amount = (n: number, unit: string | null) => `${round4(n)}${unit ? ` ${unit}` : ''}`;

  const plan = planStock(
    saved.map((r) => ({ itemUID: r.itemUID, qty: r.qty, deducted: r.deducted })),
    chosen.map((r) => ({ itemUID: r.itemUID, qty: r.qty as number })),
    (itemUID) => chosen.find((r) => r.itemUID === itemUID)?.stock !== null
  );

  const effects: Effect[] = plan.changes.map(({ itemUID, delta }) => {
    const row = find(itemUID);
    const { name, unit } = row;
    if (delta < 0) return { text: `${name}: ${amount(-delta, unit)} will go back into Store Master stock.` };

    const stock = chosen.find((r) => r.itemUID === itemUID)?.stock;
    const more = isEdit && saved.some((r) => r.itemUID === itemUID) ? ' more' : '';
    const taken = `${name}: ${amount(delta, unit)}${more} will be taken out of Store Master stock`;
    if (typeof stock !== 'number') return { text: `${taken}.` };
    const left = round4(stock - delta);
    return left < 0
      ? { text: `${taken} (${stock} → ${left}). Stock will go below zero; the entry is still saved.`, warn: true }
      : { text: `${taken} (${stock} → ${left}).` };
  });

  for (const row of chosen) {
    if (plan.deducted[row.itemUID] === false) {
      effects.push({ text: `${row.name}: it has no stock figure in Store Master, so nothing is deducted.` });
    }
  }
  if (rows.some((r) => !r.itemUID || r.qty === null || r.qty <= 0)) {
    effects.push({ text: 'A spare row is not filled in yet. Complete it or remove it.', warn: true });
  }
  if (effects.length === 0) effects.push({ text: 'Store Master stock does not change.' });
  return effects;
}

export function completionEffects(input: {
  isEdit: boolean;
  requestId: string | null;
  requestDate?: string | null;
  requestStartTime?: string | null;
  arrivalDate?: string | null;
  arrivalTime?: string | null;
  completionDate: string;
  completionTime: string;
  duration: number | null;
  underDate: string | null;
  cutoff: string;
  notRepairable: boolean;
  savedSpares: SavedSpareForEffect[];
  spares: SpareForEffect[];
}): Effects {
  const { isEdit, requestId, requestDate, requestStartTime, arrivalDate, arrivalTime, completionDate, completionTime, duration } = input;

  const now: Effect[] = [];
  if (isEdit) now.push({ text: 'Your changes are saved and added to History.' });
  else if (requestId) {
    now.push({ text: `A completion is created with the next BDC number, and ${requestId} is marked Completed. That request can then no longer be edited.` });
  } else now.push({ text: 'Select the breakdown you are completing to see what happens.' });

  if (duration !== null && duration >= 0 && requestDate) {
    now.push({
      text: `Breakdown duration saved: ${duration} minutes (${formatDMY(requestDate)} ${requestStartTime} to ${formatDMY(completionDate)} ${completionTime}).`,
    });
  }
  now.push(...underDateEffect(input.underDate, completionDate, completionTime, input.cutoff));
  now.push(...stockEffects(isEdit, input.savedSpares, input.spares));
  if (input.notRepairable) now.push({ text: 'The machine condition is only recorded here. Machine Master is not changed.' });

  const start = requestDate ? ` (${formatDMY(requestDate)} ${requestStartTime})` : '';
  const arrived = arrivalDate && arrivalTime ? ` or the maintenance person’s arrival (${formatDMY(arrivalDate)} ${arrivalTime})` : '';
  return {
    now,
    rules: [
      `The completion cannot be earlier than the breakdown start${start}${arrived}.`,
      'On the day of the breakdown, Work Start Time must be between the breakdown start and the completion time.',
      'Once this completion has an analysis, it is locked and can no longer be edited.',
      'Only an admin can delete it. The spares then go back into stock and the request opens again.',
    ],
  };
}

// ---------------------------------------------------------------------------

export function analysisEffects(input: {
  isEdit: boolean;
  completionId: string | null;
  statusLabel: string | null;
  filledActions: number;
  emptyActions: number;
  otherLabel: string;
}): Effects {
  const { isEdit, completionId, statusLabel, filledActions, emptyActions, otherLabel } = input;

  const now: Effect[] = [];
  if (isEdit) {
    now.push({ text: 'Your changes are saved and added to History.' });
    if (statusLabel) now.push({ text: `${completionId} shows the status “${statusLabel}”.` });
  } else if (completionId) {
    now.push({ text: 'An analysis is created with the next BDA number.' });
    now.push({
      text: `${completionId} is ${statusLabel ? `marked “${statusLabel}”` : 'given the Analysis Status you choose'} and locked: its details and spares can no longer be edited.`,
    });
  } else now.push({ text: 'Select the breakdown you are analysing to see what happens.' });

  now.push({
    text: filledActions === 0 ? 'No preventive actions are saved.' : `${filledActions} preventive action${filledActions === 1 ? ' is' : 's are'} saved.`,
  });
  if (emptyActions > 0) now.push({ text: 'Preventive action rows left completely empty are dropped.' });
  now.push({ text: 'Store Master stock does not change.' });

  return {
    now,
    rules: [
      'The analysis itself can still be edited later, whatever its status.',
      `Root Cause text is required only when you pick “${otherLabel}”.`,
      'A preventive action’s Actual Date cannot be in the future.',
      'Only an admin can delete it. The completion then returns to Submitted and can be edited again.',
    ],
  };
}
