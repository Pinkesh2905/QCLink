// Breakdown rules that need no database: day cut-offs, durations, stock differences, form rules.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CUTOFFS,
  OPTION_LISTS,
  arrivalErrors,
  completionErrors,
  mergeOptions,
  minutesBetween,
  planStock,
  requestDuration,
  underDate,
} from '@/lib/breakdown';
import { breakdownRequestSchema, createAnalysisSchema, createCompletionSchema } from '@/validators/breakdown';

test('request under date: just before the cut-off is the previous day, at the cut-off it is the same day', () => {
  assert.equal(DEFAULT_CUTOFFS.request, '07:00');
  assert.equal(underDate('2026-03-10', '06:59', '07:00'), '2026-03-09');
  assert.equal(underDate('2026-03-10', '07:00', '07:00'), '2026-03-10');
});

test('completion under date: just before the cut-off is the previous day, at the cut-off it is the same day', () => {
  assert.equal(DEFAULT_CUTOFFS.completion, '08:00');
  assert.equal(underDate('2026-03-10', '07:59', '08:00'), '2026-03-09');
  assert.equal(underDate('2026-03-10', '08:00', '08:00'), '2026-03-10');
});

test('under date follows a changed cut-off and crosses month and year ends', () => {
  assert.equal(underDate('2026-03-01', '05:29', '05:30'), '2026-02-28');
  assert.equal(underDate('2026-01-01', '00:00', '07:00'), '2025-12-31');
  assert.equal(underDate('2026-03-10', '00:00', '00:00'), '2026-03-10');
});

test('durations that cross midnight', () => {
  assert.equal(requestDuration('SELF_RESOLVED', '23:30', '00:15'), 45);
  assert.equal(requestDuration('NO_PRODUCTION', '22:00', '06:00'), 480);
  assert.equal(requestDuration('NO_PRODUCTION', '10:00', '10:00'), 0);
  assert.equal(requestDuration('BREAKDOWN', '23:30', '00:15'), 0);
  assert.equal(minutesBetween('2026-03-10', '23:50', '2026-03-11', '00:20'), 30);
  assert.equal(minutesBetween('2026-03-31', '23:00', '2026-04-02', '01:00'), 26 * 60);
  assert.equal(minutesBetween('2026-03-10', '10:00', '2026-03-10', '09:59'), -1);
});

test('completion must fit its breakdown', () => {
  const base = { requestDate: '2026-03-10', requestStartTime: '10:00', completionDate: '2026-03-10', workStartTime: '10:15', completionTime: '11:00' };
  assert.deepEqual(completionErrors(base), {});
  assert.ok(completionErrors({ ...base, completionDate: '2026-03-09' }).CompletionDate);
  assert.ok(completionErrors({ ...base, completionTime: '09:59' }).CompletionTime);
  assert.ok(completionErrors({ ...base, workStartTime: '09:59' }).WorkStartTime);
  assert.ok(completionErrors({ ...base, workStartTime: '11:01' }).WorkStartTime);
  assert.ok(completionErrors({ ...base, arrivalDate: '2026-03-10', arrivalTime: '11:01' }).CompletionTime);
  // next day: an early-morning time is fine
  assert.deepEqual(completionErrors({ ...base, completionDate: '2026-03-11', workStartTime: '01:00', completionTime: '02:00' }), {});
});

test('arrival cannot be before the breakdown start', () => {
  const start = { date: '2026-03-10', startTime: '10:00' };
  assert.deepEqual(arrivalErrors({ ...start, arrivalDate: '2026-03-10', arrivalTime: '10:00' }), {});
  assert.ok(arrivalErrors({ ...start, arrivalDate: '2026-03-10', arrivalTime: '09:59' }).ArrivalTime);
  assert.ok(arrivalErrors({ ...start, arrivalDate: '2026-03-09', arrivalTime: '12:00' }).ArrivalDate);
});

test('stock: a new record takes the quantity, an edit only the difference', () => {
  const tracked = () => true;
  assert.deepEqual(planStock([], [{ itemUID: 'A', qty: 3 }], tracked).changes, [{ itemUID: 'A', delta: 3 }]);
  const old = [{ itemUID: 'A', qty: 3, deducted: true }];
  assert.deepEqual(planStock(old, [{ itemUID: 'A', qty: 5 }], tracked).changes, [{ itemUID: 'A', delta: 2 }]);
  assert.deepEqual(planStock(old, [{ itemUID: 'A', qty: 1 }], tracked).changes, [{ itemUID: 'A', delta: -2 }]);
  assert.deepEqual(planStock(old, [{ itemUID: 'A', qty: 3 }], tracked).changes, []);
  // item changed in the row: give the old one back, take the new one
  assert.deepEqual(planStock(old, [{ itemUID: 'B', qty: 3 }], tracked).changes, [
    { itemUID: 'A', delta: -3 },
    { itemUID: 'B', delta: 3 },
  ]);
  // row removed or record deleted
  assert.deepEqual(planStock(old, [], tracked).changes, [{ itemUID: 'A', delta: -3 }]);
  assert.deepEqual(planStock([], [{ itemUID: 'A', qty: 0.1 }, { itemUID: 'B', qty: 0.2 }], tracked).changes.length, 2);
});

test('stock: an item with no stock figure is never touched, even if it gets one later', () => {
  const first = planStock([], [{ itemUID: 'A', qty: 3 }], () => false);
  assert.deepEqual(first, { changes: [], deducted: { A: false } });
  const later = planStock([{ itemUID: 'A', qty: 3, deducted: false }], [], () => true);
  assert.deepEqual(later.changes, []);
});

const request = {
  EntryOf: 'BREAKDOWN', MUID: 'MUID01', Criticality: ['NORMAL'], BDDate: '2026-03-10', StartTime: '10:00', Shift: 'SHIFT_1',
  Nature: 'Motor tripped', RaisedByEmployeeUID: 'Emp01',
};
const paths = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.error?.issues.map((i) => i.path.join('.')) ?? [];

test('request form: conditional fields are required only when shown, hidden ones are dropped', () => {
  assert.ok(breakdownRequestSchema.safeParse(request).success);
  assert.deepEqual(paths(breakdownRequestSchema.safeParse({ ...request, Criticality: [] })), ['Criticality']);
  assert.deepEqual(paths(breakdownRequestSchema.safeParse({ ...request, EntryOf: 'NO_PRODUCTION' })).sort(), ['EndTime', 'Reason']);
  const hidden = breakdownRequestSchema.parse({ ...request, EndTime: '11:00', Reason: 'OTHER', OtherReason: 'x' });
  assert.deepEqual([hidden.EndTime, hidden.Reason, hidden.OtherReason], [null, null, null]);
  const self = breakdownRequestSchema.parse({ ...request, EntryOf: 'SELF_RESOLVED', EndTime: '11:00' });
  assert.deepEqual(self.Criticality, []);
  assert.ok(!breakdownRequestSchema.safeParse({ ...request, BDDate: '2999-01-01' }).success);
  assert.ok(!breakdownRequestSchema.safeParse({ ...request, StartTime: '24:00' }).success);
});

test('completion form: at most 10 spares, each once, quantity above 0', () => {
  const completion = {
    BDRUID: 'BDREQ01', Category: 'ELECTRICAL', CompletionDate: '2026-03-10', WorkStartTime: '10:10', CompletionTime: '11:00',
    DoneByEmployeeUID: 'Emp01', CompletionRemark: 'Fixed', MachineCondition: 'MACHINE_OK', Spares: [] as { ItemUID: string; Qty: number | null }[],
  };
  assert.ok(createCompletionSchema.safeParse(completion).success);
  assert.ok(!createCompletionSchema.safeParse({ ...completion, Spares: [{ ItemUID: 'Item01', Qty: 0 }] }).success);
  assert.ok(!createCompletionSchema.safeParse({ ...completion, Spares: [{ ItemUID: 'Item01', Qty: null }] }).success);
  const twice = createCompletionSchema.safeParse({ ...completion, Spares: [{ ItemUID: 'Item01', Qty: 1 }, { ItemUID: 'Item01', Qty: 2 }] });
  assert.deepEqual(paths(twice), ['Spares.1.ItemUID']);
  const eleven = Array.from({ length: 11 }, (_, i) => ({ ItemUID: `Item${i}`, Qty: 1 }));
  assert.ok(!createCompletionSchema.safeParse({ ...completion, Spares: eleven }).success);
});

test('analysis form: root cause text only for "Other", empty action rows dropped, no future actual date', () => {
  const analysis = {
    BDCUID: 'BDC01', AnalysisStatus: 'IN_PROGRESS', AnalysisRemark: 'r', FinalAction: 'NO_SPARES', Phenomenon: 'p', Symptom: 's',
    RootCauseType: 'OTHER', Actions: [] as Record<string, string>[],
  };
  assert.deepEqual(paths(createAnalysisSchema.safeParse(analysis)), ['RootCause']);
  const parsed = createAnalysisSchema.parse({ ...analysis, RootCauseType: 'WEAK_DESIGN', RootCause: 'ignored', Actions: [{ ActionPlan: '' }] });
  assert.equal(parsed.RootCause, null);
  assert.deepEqual(parsed.Actions, []);
  assert.ok(!createAnalysisSchema.safeParse({ ...analysis, RootCause: 'x', Actions: [{ ActualDate: '2999-01-01' }] }).success);
});

test('admin option lists: rename keeps the key, protected options stay', () => {
  const reason = OPTION_LISTS.find((l) => l.key === 'reason')!;
  const renamed = mergeOptions(reason, reason.defaults, [{ key: 'OTHER', label: 'Something else' }, { label: 'Crane busy' }], () => 'C_1');
  assert.deepEqual(renamed, { options: [{ key: 'OTHER', label: 'Something else' }, { key: 'C_1', label: 'Crane busy' }] });
  assert.ok('error' in mergeOptions(reason, reason.defaults, [{ label: 'Crane busy' }]));
  assert.ok('error' in mergeOptions(reason, reason.defaults, [{ key: 'OTHER', label: 'A' }, { label: 'a' }]));
  const status = OPTION_LISTS.find((l) => l.key === 'analysisStatus')!;
  assert.ok('error' in mergeOptions(status, status.defaults, [...status.defaults, { label: 'On Hold' }]));
  assert.ok('error' in mergeOptions(status, status.defaults, [status.defaults[0]]));
});
