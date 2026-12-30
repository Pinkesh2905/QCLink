// ============================================================================
// QCLink — Maintenance Task Reporting: what saving a report will do, in plain words
// Pure code; it only describes. The rules themselves are in the maintenance-reports
// API routes — change the wording here when a rule changes there.
// ============================================================================

import type { Effect, Effects } from './effects';

export function reportEffects(input: {
  isEdit: boolean;
  taskId: string | null;
  /** The task's plan date, already formatted for display */
  planDate: string | null;
  maxTimeMinutes: number | null;
  spares: { itemUID: string; name: string; unit: string | null; qty: number | null }[];
}): Effects {
  const { isEdit, taskId, planDate, maxTimeMinutes, spares } = input;

  const now: Effect[] = [];
  if (isEdit) now.push({ text: 'Your changes are saved and added to History.' });
  else if (taskId) {
    now.push({ text: `A report is saved with the next MTR number, and task ${taskId} is marked Completed.` });
    now.push({ text: `${taskId} is then locked in Maintenance Task Planning and cannot be reported again.` });
  } else now.push({ text: 'Select the plan task you are reporting to see what happens.' });

  const listed = spares
    .filter((s) => s.itemUID && s.qty !== null && s.qty > 0)
    .map((s) => `${s.name} × ${s.qty}${s.unit ? ` ${s.unit}` : ''}`);
  if (listed.length > 0) {
    now.push({ text: `Spares recorded on the report: ${listed.join(', ')}.` });
    now.push({ text: 'Store Master stock is not reduced for these spares. Update the stock there if they came out of the store.', warn: true });
  } else {
    now.push({ text: 'Store Master stock does not change.' });
  }
  if (spares.length > listed.length) now.push({ text: 'A spare row is not filled in yet. Complete it or remove it.', warn: true });
  if (!isEdit) now.push({ text: 'The Last Maintenance Done Date and Due Date in Maintenance Checklist are not moved.' });

  return {
    now,
    rules: [
      `The date cannot be before the task’s plan date${planDate ? ` (${planDate})` : ''}.`,
      maxTimeMinutes
        ? `Time Taken cannot be more than the planned maximum of ${maxTimeMinutes} minutes.`
        : 'Time Taken cannot be more than the task’s planned maximum time.',
      'The task a report belongs to cannot be changed.',
      'A saved report cannot be deleted, so check that you picked the right task.',
    ],
  };
}
