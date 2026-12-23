// Run it with: node --test challenges/challenge-2-broken-errands/warmup-1-debugger/usage-report.check.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creditsPerDay } from './usage-report.js';

const calls = JSON.parse(readFileSync(new URL('./calls.json', import.meta.url), 'utf8'));

test('four calls on 1 December and eight on 2 December, 40 credits each', () => {
  assert.deepEqual(creditsPerDay(calls), { '2026-12-01': 160, '2026-12-02': 320 });
});

test('every total is a number', () => {
  for (const [day, total] of Object.entries(creditsPerDay(calls))) {
    assert.equal(typeof total, 'number', `the total for ${day} is a ${typeof total}: ${JSON.stringify(total)}`);
  }
});
