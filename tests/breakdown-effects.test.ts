// The "what happens when you submit" box must agree with what saving really does.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analysisEffects, requestEffects, stockEffects } from '@/lib/breakdown-effects';

const texts = (effects: { text: string }[]) => effects.map((e) => e.text).join('\n');

test('a new breakdown says it waits for completion and why it counts under the previous day', () => {
  const { now, rules } = requestEffects({
    isEdit: false, entryKey: 'BREAKDOWN', date: '2026-03-10', startTime: '06:30', endTime: '', underDate: '2026-03-09', cutoff: '07:00', duration: 0,
  });
  assert.match(texts(now), /waits in Breakdown Completion/);
  assert.match(texts(now), /counted under 09-03-2026, because 06:30 is before the 07:00 cut-off/);
  assert.match(rules.join('\n'), /locked/);
});

test('an end time before the start time is pointed out', () => {
  const { now, rules } = requestEffects({
    isEdit: false, entryKey: 'NO_PRODUCTION', date: '2026-03-10', startTime: '23:30', endTime: '00:45', underDate: '2026-03-10', cutoff: '07:00', duration: 75,
  });
  assert.ok(now.some((e) => e.warn && /next day: 75 minutes/.test(e.text)));
  assert.doesNotMatch(rules.join('\n'), /locked/);
});

test('new spares show the stock before and after, warn below zero, and skip items with no stock figure', () => {
  const effects = stockEffects(false, [], [
    { itemUID: 'A', name: 'Bearing', unit: 'Nos', qty: 2, stock: 40 },
    { itemUID: 'B', name: 'Sand', unit: 'Kg', qty: 5, stock: 2 },
    { itemUID: 'C', name: 'Grease', unit: null, qty: 1, stock: null },
  ]);
  assert.match(texts(effects), /Bearing: 2 Nos will be taken out of Store Master stock \(40 → 38\)/);
  assert.ok(effects.some((e) => e.warn && /\(2 → -3\)/.test(e.text)));
  assert.match(texts(effects), /Grease: it has no stock figure/);
});

test('editing spares shows only the difference', () => {
  const saved = [
    { itemUID: 'A', name: 'Bearing', unit: 'Nos', qty: 3, deducted: true },
    { itemUID: 'B', name: 'Sand', unit: 'Kg', qty: 5, deducted: true },
  ];
  const effects = stockEffects(true, saved, [{ itemUID: 'A', name: 'Bearing', unit: 'Nos', qty: 5 }]);
  assert.match(texts(effects), /Bearing: 2 Nos more will be taken out/);
  assert.match(texts(effects), /Sand: 5 Kg will go back into Store Master stock/);
  assert.equal(texts(stockEffects(true, saved, saved)), 'Store Master stock does not change.');
  const added = stockEffects(true, saved, [...saved, { itemUID: 'C', name: 'Grease', unit: null, qty: 1, stock: 9 }]);
  assert.match(texts(added), /Grease: 1 will be taken out/);
});

test('a new analysis says the completion gets locked', () => {
  const { now } = analysisEffects({
    isEdit: false, completionId: 'BDC01', statusLabel: 'In Progress', filledActions: 1, emptyActions: 1, otherLabel: 'Other',
  });
  assert.match(texts(now), /BDC01 is marked “In Progress” and locked/);
  assert.match(texts(now), /1 preventive action is saved/);
  assert.match(texts(now), /left completely empty are dropped/);
});
