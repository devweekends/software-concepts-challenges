// test/generate.test.js (provided in challenge 3)
// Twelve tests of Generate. As given, every one of them calls the practice model API for real,
// through Errand: each call takes 2 to 30 seconds and spends 40 of your 1,000 daily credits.
// Challenge 3 points these tests at your own fake instead (see challenges/challenge-3-fake-api).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { startServer } from '../src/server.js';

let server;
let base;
let taskId;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

before(async () => {
  ({ server, base } = await startServer(0));
  await db.connect();
  taskId = (await db.query(
    "INSERT INTO tasks (owner_id, title) VALUES (1, 'generate-test: plan the team lunch') RETURNING id",
  )).rows[0].id;
});

after(async () => {
  await db.query("DELETE FROM tasks WHERE title LIKE 'generate-test:%'");
  await db.end();
  server.close();
});

/** Presses Generate on a task through Errand and returns the status, the body and the seconds it took. */
async function generate(id = taskId) {
  const started = Date.now();
  const response = await fetch(`${base}/tasks/${id}/generate`, { method: 'POST' });
  return { status: response.status, body: await response.json(), seconds: (Date.now() - started) / 1000 };
}

test('Generate answers 200', async () => {
  assert.equal((await generate()).status, 200);
});

test('the answer is text', async () => {
  const { body } = await generate();
  assert.equal(typeof body.text, 'string');
  assert.ok(body.text.length > 0);
});

test('the answer names the task it belongs to', async () => {
  assert.equal((await generate()).body.taskId, taskId);
});

test('one call is charged 40 credits', async () => {
  assert.equal((await generate()).body.creditsCharged, 40);
});

test('the credits left are a whole number', async () => {
  assert.ok(Number.isInteger((await generate()).body.creditsRemaining));
});

test('the answer quotes the title of the task', async () => {
  assert.match((await generate()).body.text, /plan the team lunch/);
});

test('the answer sends only the four fields the page needs', async () => {
  assert.deepEqual(Object.keys((await generate()).body).sort(), ['creditsCharged', 'creditsRemaining', 'taskId', 'text']);
});

test('the answer is a practice answer', async () => {
  assert.match((await generate()).body.text, /practice answer [0-9a-f]{6}/);
});

test('the answer opens the way the page expects', async () => {
  // The page shows the first words as a heading. This test was written after looking at one answer.
  assert.match((await generate()).body.text, /^(Here is a short answer|Short answer) for/);
});

test('the answer comes back within 20 seconds', async () => {
  const { seconds } = await generate();
  assert.ok(seconds < 20, `the answer took ${seconds.toFixed(1)} seconds`);
});

test('the credits left go down after a call', async () => {
  const { body } = await generate();
  assert.ok(body.creditsRemaining < 1000);
});

test('the answer does not leak the practice API mode', async () => {
  assert.equal((await generate()).body.mode, undefined);
});
