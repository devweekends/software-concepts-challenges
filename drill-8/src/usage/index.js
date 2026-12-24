// src/usage/index.js (provided in challenge 8)
// The front door of the usage context. App code outside src/usage/ (src/, worker/, worker.js) imports
// from this file only, and never touches the usage table: the tasks side, the daily limit and the worker
// all come through here. Tests and tools may still read the table to check results.
// Other programs (the dashboard) come through the HTTP contract instead: GET /usage/v1/days/:date.
import { insertRecord, totalBetween } from './records.js';
import { dayWindow } from './report.js';

export { toUsageRecord } from './translate.js';
export { dayOf, dayReport } from './report.js';
export { showDay } from './http.js';

/**
 * Keeps one record: one billed model call. null (nothing was billed) keeps nothing.
 * @param {import('./translate.js').UsageRecord | null} record  made by toUsageRecord
 * @param {(text: string, params?: unknown[]) => Promise<unknown>} [run]  from inTransaction, to keep the
 *   record together with the caller's own statements
 */
export async function recordCall(record, run) {
  if (record === null) return;
  await insertRecord(record, run);
}

/**
 * The credits one account spent on one UTC day.
 * @param {number} account @param {string} day such as 2026-12-24 (dayOf(now) gives today)
 * @returns {Promise<number>}
 */
export async function creditsOn(account, day) {
  const window = dayWindow(day);
  if (!window) throw new Error(`not a day: ${day}`);
  return (await totalBetween(account, window.from, window.to)).credits;
}
