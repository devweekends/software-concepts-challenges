// test/priority.test.js
// Challenge 1: the two priority tests (reference answer).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { startServer } from '../src/server.js';

let server;
let base;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

before(async () => {
  ({ server, base } = await startServer(0));   // port 0: any free port
  await db.connect();
});

after(async () => {
  await db.query("DELETE FROM tasks WHERE title LIKE 'priority-test:%'");
  await db.end();
  server.close();
});

const post = (body) => fetch(`${base}/tasks`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('a task with no priority is created with priority normal', async () => {
  const response = await post({ title: 'priority-test: default' });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).priority, 'normal');
});

test('a priority that is not low, normal or high is refused with a 400', async () => {
  const response = await post({ title: 'priority-test: urgent', priority: 'urgent' });
  assert.equal(response.status, 400);
  assert.deepEqual((await response.json()).errors, ['priority must be low, normal or high']);
});
