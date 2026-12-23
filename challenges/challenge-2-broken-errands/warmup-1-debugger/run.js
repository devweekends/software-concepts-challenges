// Prints the report. Run it with: node challenges/challenge-2-broken-errands/warmup-1-debugger/run.js
// In VS Code: Run and Debug, then choose "Warm-up 1: usage report".
import { readFileSync } from 'node:fs';
import { creditsPerDay } from './usage-report.js';

const calls = JSON.parse(readFileSync(new URL('./calls.json', import.meta.url), 'utf8'));
const report = creditsPerDay(calls);
for (const [day, credits] of Object.entries(report)) {
  console.log(`${day}: ${credits} credits`);
}
