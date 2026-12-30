// The maintenance report's "what happens when you submit" box.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportEffects } from '@/lib/maintenance-effects';

const texts = (effects: { text: string }[]) => effects.map((e) => e.text).join('\n');
const base = { isEdit: false, taskId: 'MTP01', planDate: '10 Mar 2026', maxTimeMinutes: 45, spares: [] };

test('a new report says the task is completed and locked, and the checklist dates stay', () => {
  const { now, rules } = reportEffects(base);
  assert.match(texts(now), /task MTP01 is marked Completed/);
  assert.match(texts(now), /locked in Maintenance Task Planning/);
  assert.match(texts(now), /Due Date in Maintenance Checklist are not moved/);
  assert.match(rules.join('\n'), /maximum of 45 minutes/);
});

test('listed spares are pointed out as not reducing stock', () => {
  const { now } = reportEffects({ ...base, spares: [{ itemUID: 'A', name: 'Bearing', unit: 'Nos', qty: 2 }] });
  assert.match(texts(now), /Bearing × 2 Nos/);
  assert.ok(now.some((e) => e.warn && /stock is not reduced/.test(e.text)));
});

test('editing does not claim to complete the task again', () => {
  const { now } = reportEffects({ ...base, isEdit: true });
  assert.doesNotMatch(texts(now), /marked Completed/);
  assert.match(texts(now), /Store Master stock does not change/);
});
