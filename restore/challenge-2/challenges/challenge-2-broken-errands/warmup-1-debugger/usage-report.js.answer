// challenges/challenge-2-broken-errands/warmup-1-debugger/usage-report.js
// Adds up the credits that Errand's calls to the practice API spent, day by day.
// calls.json holds twelve calls that a teammate copied out of a log.
//
// There is one bug in this file. Find it with the VS Code debugger, not by reading:
// the point of this warm-up is to practise the debugger on a bug you do not know yet.

/**
 * @param {{ at: string, taskId: number, credits: number }[]} calls
 * @returns {Record<string, number>}  credits per day, for example { '2026-12-01': 160 }
 */
export function creditsPerDay(calls) {
  const totals = {};
  for (let i = 0; i < calls.length; i++) {
    const call = calls[i];
    const day = call.at.slice(0, 10);
    const before = totals[day] ?? 0;
    totals[day] = before + Number(call.credits); // one call in calls.json has the credits as text: "40"
  }
  return totals;
}
