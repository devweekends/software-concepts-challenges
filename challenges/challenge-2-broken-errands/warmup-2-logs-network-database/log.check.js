// Run it from the project folder:
//   node --env-file=.env --test challenges/challenge-2-broken-errands/warmup-2-logs-network-database/log.check.js
// It adds one task, collects every log line Errand writes, and checks them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { setLogSink } from '../../../src/log.js';
import { startServer } from '../../../src/server.js';

/** @type {string[]} */
const lines = [];
let server;
let base;

before(async () => {
  setLogSink((line) => lines.push(line));
  ({ server, base } = await startServer(0));
});

after(async () => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query("DELETE FROM tasks WHERE title LIKE 'log-test:%'");
  await db.end();
  server.close();
});

/** Adds a task and returns the log lines it wrote. */
async function addTask(body) {
  const start = lines.length;
  const response = await fetch(`${base}/tasks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  await response.text();
  await new Promise((resolve) => setTimeout(resolve, 50)); // the router writes its line when the answer is sent
  return { status: response.status, written: lines.slice(start) };
}

test('every log line is one JSON object with a time, a level and a message', async () => {
  const { written } = await addTask({ title: 'log-test: json' });
  assert.ok(written.length > 0, 'adding a task wrote no log lines at all. Use log.info(...) from src/log.js');
  for (const line of written) {
    let parsed;
    assert.doesNotThrow(() => { parsed = JSON.parse(line); }, `this line is not JSON: ${line}`);
    assert.ok(parsed.time && parsed.level && parsed.msg, `a line needs time, level and msg: ${line}`);
  }
});

test('adding a task writes a line from the router, the controller, the service and the repository', async () => {
  const { written } = await addTask({ title: 'log-test: layers' });
  const layers = new Set(written.map((line) => JSON.parse(line).layer));
  for (const layer of ['router', 'controller', 'service', 'repository']) {
    assert.ok(layers.has(layer), `no line has layer: '${layer}'. The lines were:\n${written.join('\n')}`);
  }
});

test('all lines of one request carry the same request id, and two requests have different ids', async () => {
  const first = (await addTask({ title: 'log-test: id one' })).written.map((line) => JSON.parse(line).requestId);
  const second = (await addTask({ title: 'log-test: id two' })).written.map((line) => JSON.parse(line).requestId);
  assert.ok(first[0], 'the lines have no requestId. Does the router call withRequestId?');
  assert.ok(first.every((id) => id === first[0]), `one request wrote different ids: ${first.join(', ')}`);
  assert.notEqual(first[0], second[0], 'two requests got the same id');
});

test('the router line says the method, the path and the status', async () => {
  const { written } = await addTask({ title: 'log-test: status', due: 'not a date' });
  const done = written.map((line) => JSON.parse(line)).find((entry) => entry.layer === 'router');
  assert.ok(done, 'no router line');
  assert.equal(done.method, 'POST');
  assert.equal(done.path, '/tasks');
  assert.equal(done.status, 400);
});
