// test/generate-unit.test.js (provided in challenge 3, with two tests for you to write)
// Tests of the service alone, with node:test's own doubles. No server and no API:
// t.mock.method swaps practiceClient.generate for one test, and puts it back when the test ends.
// Each test is marked todo, so it does not count as a failure until you write it. When you write
// one, delete the { todo: ... } part so the test counts.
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

test('the service sends the title of the task, once (a spy)', { todo: 'TODO: write this test' }, async (t) => {
  // TODO: const spy = t.mock.method(practiceClient, 'generate', async () => ({ ok: true, answer: { ... } }));
  // Call generateAnswer(1, taskId). Check that spy.mock.callCount() is 1 and that
  // spy.mock.calls[0].arguments is ['unit-test: renew the lease'].
  assert.ok(practiceClient && generateAnswer && t, 'ready to use');
});

test('the service hands a 429 back without calling again (a stub made with mock.fn)', { todo: 'TODO: write this test' }, async (t) => {
  // TODO: const stub = t.mock.fn(async () => ({ ok: false, status: 429, error: 'no credits left today', retryAfterSeconds: 30 }));
  // Swap it in with t.mock.method(practiceClient, 'generate', stub). Call generateAnswer(1, taskId).
  // Check that the outcome's result is the 429 and that the stub was called once.
  assert.ok(practiceClient && generateAnswer && t, 'ready to use');
});
