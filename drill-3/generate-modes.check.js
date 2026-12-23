// drill-3/generate-modes.check.js
// Drill 3: a teammate's test file for Generate, run against the fake model API. One test fails
// when the whole file runs, and passes when it runs alone. Find out why from the evidence:
// the fake writes one line for every request it gets, with the mode it was in.
// Run it: node tools/drill.mjs 3
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { startFakeModelApi } from './fake-model-api.js';
import { startServer } from '../src/server.js';

let server;
let base;
let fake;
let taskId;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

before(async () => {
  fake = await startFakeModelApi({ log: (line) => console.log(line) });
  process.env.PRACTICE_API_URL = fake.url;
  process.env.PRACTICE_API_KEY = fake.key;
  ({ server, base } = await startServer(0));
  await db.connect();
  taskId = (await db.query("INSERT INTO tasks (owner_id, title) VALUES (1, 'drill-3: water the plants') RETURNING id")).rows[0].id;
});

after(async () => {
  await db.query("DELETE FROM tasks WHERE title LIKE 'drill-3:%'");
  await db.end();
  server.close();
  await fake.close();
});

const generate = async () => {
  const response = await fetch(`${base}/tasks/${taskId}/generate`, { method: 'POST' });
  return { status: response.status, body: await response.json() };
};

test('Generate answers with text', async () => {
  const { status, body } = await generate();
  assert.equal(status, 200);
  assert.equal(typeof body.text, 'string');
});

test('when the API has no credits, Errand says 429', async () => {
  await fetch(`${fake.url}/__mode`, { method: 'POST', body: JSON.stringify({ mode: 'rate-limited' }) });
  const { status } = await generate();
  assert.equal(status, 429);
});

test('Generate charges 40 credits', async () => {
  const { status, body } = await generate();
  assert.equal(status, 200, `Generate answered ${status}: ${JSON.stringify(body)}`);
  assert.equal(body.creditsCharged, 40);
});
