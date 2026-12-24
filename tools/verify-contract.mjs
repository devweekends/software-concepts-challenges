// tools/verify-contract.mjs (provided in challenge 8). The consumer-driven contract test: each file in
// contracts/consumers/ says what one consumer reads. This sends its requests to the running provider and
// checks each real answer against that. Real teams use Pact for this; this is the same idea, no install.
//   node tools/verify-contract.mjs                       Errand on 127.0.0.1:PORT, every consumer file
//   node tools/verify-contract.mjs http://127.0.0.1:3001 drill-8/consumers/invoice-export.json
// Provider state: the requests run as a throwaway account, contract-check@example.com, made the first time.
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const kind = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

/**
 * How a real answer differs from what a consumer needs: type, required, properties, enum, and
 * additionalProperties: false. Each item is { sign: '-' (missing or wrong) or '+' (extra), path, text, fails }.
 */
export function differences(need, value, path = '$') {
  if (need.type && kind(value) !== need.type) return [{ sign: '-', path, text: `the consumer needs ${need.type}, the answer has ${kind(value)}`, fails: true }];
  const found = [];
  if (need.enum && !need.enum.includes(value)) found.push({ sign: '-', path, text: `the consumer knows ${need.enum.join(', ')}; the answer has ${JSON.stringify(value)}`, fails: true });
  if (kind(value) !== 'object') return found;
  const listed = need.properties ?? {};
  for (const name of need.required ?? []) if (!(name in value)) found.push({ sign: '-', path: `${path}.${name}`, text: 'the consumer needs it; the answer does not have it', fails: true });
  for (const [name, inner] of Object.entries(listed)) if (name in value) found.push(...differences(inner, value[name], `${path}.${name}`));
  for (const name of Object.keys(value).filter((key) => !(key in listed))) {
    found.push({ sign: '+', path: `${path}.${name}`, text: `the answer has it (${kind(value[name])}); the consumer's file does not list it`, fails: need.additionalProperties === false });
  }
  return found;
}

/** Signs in as the throwaway account (made on the first run) and returns the Cookie header. */
async function signIn(base) {
  const account = JSON.stringify({ email: 'contract-check@example.com', password: 'contract check, throwaway' });
  const post = (path) => fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: account });
  const made = await post('/auth/sign-up'); // 409 after the first run: the account is already there
  if (made.status !== 201 && made.status !== 409) throw new Error(`sign-up answered ${made.status}`);
  const answer = await post('/auth/sign-in');
  if (answer.status !== 200) throw new Error(`sign-in answered ${answer.status}`);
  return answer.headers.get('set-cookie').split(';')[0];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.loadEnvFile('.env'); } catch { /* no .env file: port 3000 */ }
  const base = process.argv[2] ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`;
  const files = process.argv.length > 3 ? process.argv.slice(3) : readdirSync('contracts/consumers').map((name) => `contracts/consumers/${name}`);
  const cookie = await signIn(base).catch((err) => { console.log(`FAIL provider state: no sign-in at ${base} (${err.cause?.code ?? err.message}). Is Errand running?`); process.exit(1); });
  let failed = 0;
  for (const file of files) {
    const consumer = JSON.parse(readFileSync(file, 'utf8'));
    for (const step of consumer.interactions) {
      const response = await fetch(`${base}${step.request.path}`, { method: step.request.method, headers: { Cookie: cookie } });
      const found = differences(step.body, await response.json().catch(() => undefined));
      if (response.status !== step.status) found.unshift({ sign: '-', path: 'status', text: `the consumer needs ${step.status}, the answer is ${response.status}`, fails: true });
      const ok = !found.some((item) => item.fails);
      console.log(`${ok ? 'PASS' : 'FAIL'} ${consumer.consumer}: ${step.name} (${step.request.method} ${step.request.path})`);
      if (!ok) { failed++; for (const item of found) console.log(`  ${item.sign} ${item.path}: ${item.text}`); }
    }
  }
  console.log(failed === 0 ? "RESULT: the provider keeps every consumer's contract" : `RESULT: ${failed} interaction(s) failed`);
  process.exitCode = failed === 0 ? 0 : 1;
}
