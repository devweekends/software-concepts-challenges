// test/generate.test.js (challenge 3, reference answer)
// The same twelve tests, now against the fake model API from fake/model-api.js: no credits are
// spent, every answer comes at once and is the same every time. Two more tests use the fake's modes.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { startFakeModelApi } from '../fake/model-api.js';
import { startServer } from '../src/server.js';

let server;
let base;
let fake;
let taskId;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

before(async () => {
  fake = await startFakeModelApi();
  // Errand reads these two settings at each call, so the tests point it at the fake here.
  process.env.PRACTICE_API_URL = fake.url;
  process.env.PRACTICE_API_KEY = fake.key;
  ({ server, base } = await startServer(0));
  await db.connect();
  taskId = (await db.query(
    "INSERT INTO tasks (owner_id, title) VALUES (1, 'generate-test: plan the team lunch') RETURNING id",
  )).rows[0].id;
});

// Every test starts with a fake in its normal mode, so one test's mode never leaks into the next.
beforeEach(() => fetch(`${fake.url}/__reset`, { method: 'POST' }));

after(async () => {
  await db.query("DELETE FROM tasks WHERE title LIKE 'generate-test:%'");
  await db.end();
  server.close();
  await fake.close();
});

async function generate(id = taskId) {
  const started = Date.now();
  const response = await fetch(`${base}/tasks/${id}/generate`, { method: 'POST' });
  return { status: response.status, headers: response.headers, body: await response.json(), seconds: (Date.now() - started) / 1000 };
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

test('Errand sends the title of the task as the prompt', async () => {
  await generate();
  assert.deepEqual(fake.calls().map((call) => call.prompt), ['generate-test: plan the team lunch']);
});

test('the answer sends only the four fields the page needs', async () => {
  assert.deepEqual(Object.keys((await generate()).body).sort(), ['creditsCharged', 'creditsRemaining', 'taskId', 'text']);
});

test('the page gets the text exactly as the API sent it', async () => {
  assert.equal((await generate()).body.text, 'Fake answer for "generate-test: plan the team lunch".');
});

test('one press of Generate makes one call', async () => {
  await generate();
  assert.equal(fake.calls().length, 1);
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

test('when the API says 429, Errand says 429 and passes Retry-After on', async () => {
  fake.setMode('rate-limited');
  const { status, headers } = await generate();
  assert.equal(status, 429);
  assert.equal(headers.get('retry-after'), '30');
});

test('when the API fails, Errand answers 502 and names the API', async () => {
  fake.setMode('error');
  const { status, body } = await generate();
  assert.equal(status, 502);
  assert.match(body.errors[0], /practice API refused the call/);
});
