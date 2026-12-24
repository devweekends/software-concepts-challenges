// tools/usage-dashboard.mjs (provided in challenge 8)
// A small usage dashboard: your credits for each of the last seven days (UTC), read from Errand's usage
// API, version 1. It is a consumer, like another team's program would be: it knows nothing of Errand's
// tables, only the contract. What it reads is written down in contracts/consumers/dashboard.json.
//   node tools/usage-dashboard.mjs <your email>                         Errand on 127.0.0.1:PORT
//   node tools/usage-dashboard.mjs <your email> http://127.0.0.1:3001   another copy
// It asks for your password and does not show it as you type.
import { createInterface } from 'node:readline';

const email = process.argv[2];
if (!email) {
  console.error('Usage: node tools/usage-dashboard.mjs <your email> [the address of Errand]');
  process.exit(1);
}
try { process.loadEnvFile('.env'); } catch { /* no .env file: port 3000 */ }
const base = process.argv[3] ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`;

/** Reads one line from the terminal without showing it (or from a pipe, as it is). */
function askPassword() {
  process.stdout.write('Password: ');
  const lines = createInterface({ input: process.stdin, terminal: process.stdin.isTTY === true });
  if (process.stdin.isTTY) lines._writeToOutput = () => {}; // show nothing while the password is typed
  return new Promise((resolve) => lines.once('line', (line) => { lines.close(); process.stdout.write('\n'); resolve(line); }));
}

const password = await askPassword();
const signIn = await fetch(`${base}/auth/sign-in`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
}).catch((err) => { console.error(`No answer from ${base} (${err.cause?.code ?? err.message}). Is Errand running?`); process.exit(1); });
if (signIn.status !== 200) {
  console.error(`Sign-in refused: ${signIn.status} ${await signIn.text()}`);
  process.exit(1);
}
const cookie = signIn.headers.get('set-cookie').split(';')[0];

console.log(`Credits per day for ${email}, from ${base}/usage/v1/days/<date>`);
console.log('date          credits');
let total = 0;
const today = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
for (let back = 6; back >= 0; back--) {
  const day = new Date(today - back * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const response = await fetch(`${base}/usage/v1/days/${day}`, { headers: { Cookie: cookie } });
  const report = await response.json();
  if (response.status !== 200) {
    console.log(`${day}    (the usage API answered ${response.status}: ${report.error ?? ''})`);
    continue;
  }
  // The dashboard reads three fields: date, credits and state. Nothing else.
  const credits = typeof report.credits === 'number' ? report.credits : 0;
  total += credits;
  console.log(`${String(report.date ?? '').padEnd(12)}  ${String(report.credits ?? '').padStart(7)}${report.state === 'open' ? '  so far today' : ''}`);
}
console.log(`Total: ${total} credits in 7 days`);
