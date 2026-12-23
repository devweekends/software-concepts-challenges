// test/generate-unit.test.js (challenge 3, reference answer)
// Two tests of the service alone, with node:test's own doubles. No server and no fake API:
// t.mock.method swaps practiceClient.generate for one test and puts it back when the test ends.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { practiceClient } from '../src/practice-client.js';
import { generateAnswer } from '../src/services/tasks.js';
import { closePool } from '../src/db.js';

let taskId;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

before(async () => {
  await db.connect();
  taskId = (await db.query("INSERT INTO tasks (owner_id, title) VALUES (1, 'unit-test: renew the lease') RETURNING id")).rows[0].id;
});

after(async () => {
  await db.query("DELETE FROM tasks WHERE title LIKE 'unit-test:%'");
  await db.end();
  await closePool();
});

test('the service sends the title of the task, once (a spy)', async (t) => {
  const answer = { id: 'gen_1', text: 'ok', creditsCharged: 40, creditsRemaining: 960 };
  const spy = t.mock.method(practiceClient, 'generate', async () => ({ ok: true, answer }));
  const outcome = await generateAnswer(1, taskId);
  assert.equal(outcome.ok, true);
  assert.equal(spy.mock.callCount(), 1);
  assert.deepEqual(spy.mock.calls[0].arguments, ['unit-test: renew the lease']);
});

test('the service hands a 429 back without calling again (a stub made with mock.fn)', async (t) => {
  const stub = t.mock.fn(async () => ({ ok: false, status: 429, error: 'no credits left today', retryAfterSeconds: 30 }));
  t.mock.method(practiceClient, 'generate', stub);
  const outcome = await generateAnswer(1, taskId);
  assert.deepEqual(outcome.ok && outcome.result, { ok: false, status: 429, error: 'no credits left today', retryAfterSeconds: 30 });
  assert.equal(stub.mock.callCount(), 1);
});
