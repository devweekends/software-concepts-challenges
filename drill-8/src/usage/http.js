// src/usage/http.js (provided in challenge 8)
// Version 1 of the usage contract over HTTP: GET /usage/v1/days/:date. The answer's shape is
// promised in contracts/usage-v1.json, and the dashboard checks it with contracts/consumers/dashboard.json.
// The route runs behind signedIn() (src/routes.js): the account is the signed-in user, never a
// parameter in the address, so nobody can ask for another person's usage.
import { dayReport } from './report.js';
import { now } from '../clock.js';

/** GET /usage/v1/days/:date, such as /usage/v1/days/2026-12-24. @type {import('../router.js').Handler} */
export async function showDay(req, res, ctx) {
  const outcome = await dayReport(ctx.user.id, ctx.params.date, now());
  if (!outcome.ok) return res.status(400).json({ error: outcome.error });
  res.json(outcome.body);
}
