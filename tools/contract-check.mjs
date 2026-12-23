// tools/contract-check.mjs
// Checks a model API against contracts/model-api.json: Errand's list of what it needs.
//   node tools/contract-check.mjs                          the practice API in your .env
//   node tools/contract-check.mjs http://127.0.0.1:4020 pk_fake_key_for_tests    your fake
// Run it against the fake AND the real API. When both pass, the fake and the real API answer in
// the same shape, so a test that passes against the fake means something.
// It checks the status, the field names and the field types. It does not check the words of an answer.
import { readFileSync } from 'node:fs';

try { process.loadEnvFile('.env'); } catch { /* no .env file: use the arguments */ }
const base = process.argv[2] ?? process.env.PRACTICE_API_URL;
const key = process.argv[3] ?? process.env.PRACTICE_API_KEY;
if (!base) {
  console.error('FAILED: give the address of the API, or set PRACTICE_API_URL in .env');
  process.exit(1);
}

const contract = JSON.parse(readFileSync(new URL('../contracts/model-api.json', import.meta.url), 'utf8'));
let failures = 0;
console.log(`Checking ${base} against contracts/model-api.json`);

for (const check of contract.checks) {
  const { method, path, body } = check.request;
  const headers = { 'Content-Type': 'application/json' };
  if (check.request.key) headers.Authorization = `Bearer ${key}`;
  const problems = [];
  try {
    // The real practice API takes up to 30 seconds to answer.
    const response = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(40000) });
    const answer = await response.json().catch(() => null);
    if (response.status !== check.status) problems.push(`status is ${response.status}, the contract says ${check.status}`);
    if (answer === null || typeof answer !== 'object') problems.push('the answer is not a JSON object');
    else {
      for (const [field, type] of Object.entries(check.fields)) {
        if (!(field in answer)) problems.push(`field ${field} is missing`);
        else if (typeof answer[field] !== type) problems.push(`field ${field} is ${typeof answer[field]}, the contract says ${type}`);
      }
    }
  } catch (err) {
    problems.push(`no answer (${err.cause?.code ?? err.message})`);
  }
  if (problems.length === 0) console.log(`PASS ${check.name}`);
  else { failures++; console.log(`FAIL ${check.name}: ${problems.join('; ')}`); }
}

console.log(failures === 0 ? 'RESULT: the API keeps the contract' : `RESULT: ${failures} check(s) failed`);
process.exitCode = failures === 0 ? 0 : 1;
