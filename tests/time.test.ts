// The time picker's typing and "Now" rules.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completeTime, formatTypedTime, nowTimeIST } from '@/lib/time';

test('typed digits are grouped as a 24-hour time', () => {
  assert.equal(formatTypedTime('0730'), '07:30');
  assert.equal(formatTypedTime('930'), '9:30');
  assert.equal(formatTypedTime('7:3'), '07:3');
  assert.equal(formatTypedTime('22:'), '22:');
});

test('a half-typed time is filled out, a full one is left alone', () => {
  assert.equal(completeTime('7'), '07:00');
  assert.equal(completeTime('9:30'), '09:30');
  assert.equal(completeTime('23:59'), '23:59');
  assert.equal(completeTime(''), '');
});

test('now is read on the Indian clock, in 24 hours', () => {
  assert.equal(nowTimeIST(new Date('2026-03-10T18:30:00Z')), '00:00');
  assert.equal(nowTimeIST(new Date('2026-03-10T13:05:00Z')), '18:35');
});
