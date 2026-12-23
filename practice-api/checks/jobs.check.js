// practice-api/checks/jobs.check.js
// Tests of jobs and webhooks (module 4). Named .check.js so a bare node --test does not count them
// with the tests of challenges 0 and 1. npm test runs them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac } from 'node:crypto';
import { createPracticeServer } from '../server.js';

const TEST_KEY = 'practice-test-key';

// Jobs and webhooks (module 4). A small receiver stands in for Errand.

async function startReceiver(answers) {
  const got = [];
  const receiver = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    got.push({ headers: req.headers, body });
    res.writeHead(answers.length > 0 ? answers.shift() : 200);
    res.end();
  });
  await new Promise((resolve) => receiver.listen(0, '127.0.0.1', resolve));
  return { got, url: `http://127.0.0.1:${receiver.address().port}/webhooks/practice`, close: () => { receiver.closeAllConnections(); receiver.close(); } };
}

async function startJobsServer(receiverUrl, extra = {}) {
  const practice = createPracticeServer({ mode: 'test', testKey: TEST_KEY, minDelayMs: 5, maxDelayMs: 10, webhookUrl: receiverUrl, webhookSecret: 'whsec_test', retrySeconds: [0.05, 0.1, 0.2], ...extra });
  await new Promise((resolve) => practice.server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${practice.server.address().port}`;
  const post = (path, body) => fetch(`${url}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${TEST_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ...practice, url, post, close: () => { practice.stopTimers(); practice.server.closeAllConnections(); practice.server.close(); } };
}
const waitFor = async (check) => { for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 20)); };

test('a job answers 202 at once, then a signed webhook arrives with the result', async () => {
  const receiver = await startReceiver([]);
  const practice = await startJobsServer(receiver.url);
  try {
    const accepted = await practice.post('/v1/jobs', { prompt: 'Plan the week', reference: 'gen-41' });
    assert.equal(accepted.status, 202);
    const job = await accepted.json();
    assert.equal(job.creditsCharged, 40);
    await waitFor(() => receiver.got.length === 1);
    const { headers, body } = receiver.got[0];
    const expected = createHmac('sha256', 'whsec_test').update(`${headers['webhook-id']}.${headers['webhook-timestamp']}.${body}`).digest('hex');
    assert.equal(headers['webhook-signature'], `v1=${expected}`);
    assert.equal(JSON.parse(body).jobId, job.jobId);
    assert.equal(JSON.parse(body).type, 'job.completed');
    assert.equal(JSON.parse(body).reference, 'gen-41');
  } finally { practice.close(); receiver.close(); }
});

test('a failed delivery is tried again with the same id, and every try is in /deliveries', async () => {
  const receiver = await startReceiver([500, 500]);
  const practice = await startJobsServer(receiver.url);
  try {
    await practice.post('/v1/jobs', { prompt: 'Retry me' });
    await waitFor(() => receiver.got.length === 3);
    assert.equal(receiver.got.length, 3);
    assert.equal(new Set(receiver.got.map((g) => g.headers['webhook-id'])).size, 1);
    const log = (await (await fetch(`${practice.url}/deliveries`)).json()).deliveries;
    assert.deepEqual(log.map((d) => [d.attempt, d.status]), [[1, 500], [2, 500], [3, 200]]);
  } finally { practice.close(); receiver.close(); }
});

test('in duplicate mode a delivery that succeeded is sent a second time, same id', async () => {
  const receiver = await startReceiver([]);
  const practice = await startJobsServer(receiver.url);
  try {
    await practice.post('/admin/duplicate-deliveries', { on: true });
    await practice.post('/v1/jobs', { prompt: 'Twice' });
    await waitFor(() => receiver.got.length === 2);
    assert.equal(receiver.got.length, 2);
    assert.equal(receiver.got[0].headers['webhook-id'], receiver.got[1].headers['webhook-id']);
  } finally { practice.close(); receiver.close(); }
});

test('next-429 makes the next call answer 429 without charging, then calls work again', async () => {
  const receiver = await startReceiver([]);
  const practice = await startJobsServer(receiver.url, { retryAfterSeconds: 2 });
  try {
    await practice.post('/admin/next-429', { count: 1 });
    const refused = await practice.post('/v1/jobs', { prompt: 'Busy' });
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get('retry-after'), '2');
    const accepted = await practice.post('/v1/jobs', { prompt: 'Busy' });
    assert.equal(accepted.status, 202);
    assert.equal((await accepted.json()).creditsRemaining, 960);
  } finally { practice.close(); receiver.close(); }
});
