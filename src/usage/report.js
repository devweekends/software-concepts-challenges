// src/usage/report.js (challenge 8: one function to finish, marked TODO(usage))
// One day of one account, as version 1 of the usage contract promises it (contracts/usage-v1.json).
// A day is a UTC day, as for the daily credit limit: from 00:00 UTC to the next 00:00 UTC.
import { totalBetween } from './records.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The UTC day of a moment, written as the contract writes days.
 * @param {Date} moment @returns {string} such as 2026-12-24
 */
export function dayOf(moment) {
  return moment.toISOString().slice(0, 10);
}

/**
 * The start and the end of a day, or null when the text is not a real day.
 * @param {string} day such as 2026-12-24
 * @returns {{ from: Date, to: Date } | null}
 */
export function dayWindow(day) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day)) return null;
  const from = new Date(`${day}T00:00:00.000Z`);
  // 2026-02-30 makes a Date in March: refuse a day that does not come back as itself.
  if (Number.isNaN(from.getTime()) || dayOf(from) !== day) return null;
  return { from, to: new Date(from.getTime() + DAY_MS) };
}

/**
 * The answer of GET /usage/v1/days/:date for one account.
 * @param {number} account @param {string} day @param {Date} now
 * @returns {Promise<{ ok: true, body: Record<string, unknown> } | { ok: false, error: string }>}
 */
export async function dayReport(account, day, now) {
  const window = dayWindow(day);
  if (!window) return { ok: false, error: 'the date must be a day such as 2026-12-24' };
  if (window.from.getTime() > now.getTime()) return { ok: false, error: 'that day has not started yet' };
  const { credits, records } = await totalBetween(account, window.from, window.to);
  // TODO(usage): version 1 promises three more fields. Add them to the body (README step 2):
  //   records  how many records the day has (totalBetween gives it)
  //   state    'open' while the day has not ended (now is before window.to), 'closed' after it
  //   window   { from, to }: the start and the end of the day, as ISO texts (toISOString())
  void records;
  return { ok: true, body: { account, date: day, credits } };
}
