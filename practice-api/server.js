// practice-api/server.js
// The practice model API: a stand-in for a paid model service. It is NOT a real service.
// It charges pretend credits, answers slowly, and says no in the ways a real service does.
// No packages: only Node's own modules, so the Docker image stays small.
import http from 'node:http';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const VERSION = '1.1.0';
// A failed webhook delivery is tried again this many seconds after the first try (Standard Webhooks and Stripe retry the same way, with longer waits).
const RETRY_AFTER_SECONDS = [1, 5, 30];
const COST_PER_CALL = 40;
const MAX_BODY_BYTES = 64 * 1024;

const OPENERS = ['Here is a short answer', 'Short answer', 'Quick reply', 'In brief'];
const MIDDLES = [
  'the plan has three small steps and one risk',
  'start with the part that is easiest to test',
  'the main idea fits in two sentences',
  'check the input first, then the rules, then the output',
  'two of the facts agree and one needs a second look',
  'the result depends on what you send in, so send less',
];

const dayNumber = (ms) => Math.floor(ms / 86400000);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Build the server. Options exist so tests can use short delays and any port.
 * @param {object} [options]
 * @param {string} [options.mode]          'test' or 'live'. The mode the server runs in.
 * @param {string} [options.testKey]       The key that belongs to test mode.
 * @param {string} [options.liveKey]       The key that belongs to live mode.
 * @param {number} [options.quota]         Credits per day.
 * @param {number} [options.minDelayMs]    Shortest answer time.
 * @param {number} [options.maxDelayMs]    Longest answer time.
 * @param {number} [options.retryAfterSeconds] Fixed Retry-After. Default: seconds until the daily reset.
 * @param {string} [options.webhookUrl]    Where job results are sent (POST). Empty: no webhooks.
 * @param {string} [options.webhookSecret] The secret both sides know. The signature is HMAC-SHA256 with it.
 * @param {number[]} [options.retrySeconds] Seconds after the first try at which a failed delivery is tried again.
 * @param {(line: string) => void} [options.log] Where the server writes one line per event.
 */
export function createPracticeServer(options = {}) {
  const mode = options.mode ?? 'test';
  const testKey = options.testKey ?? '';
  const liveKey = options.liveKey ?? '';
  const quota = options.quota ?? 1000;
  const minDelayMs = options.minDelayMs ?? 2000;
  const maxDelayMs = Math.max(options.maxDelayMs ?? 30000, minDelayMs);

  let credits = quota;
  let creditsDay = dayNumber(Date.now());
  /** @type {Map<string, {fingerprint: string, state: 'running'|'done', status?: number, body?: object}>} */
  const idempotency = new Map();
  let answerCount = 0;
  const webhookUrl = options.webhookUrl ?? '';
  const webhookSecret = options.webhookSecret ?? '';
  const retrySeconds = options.retrySeconds ?? RETRY_AFTER_SECONDS;
  const log = options.log ?? (() => {});
  let duplicateDeliveries = false;   // when true, every delivery that succeeds is sent a second time
  let forced429 = 0;                 // the next N calls answer 429, as if the quota had run out
  let forcedRetryAfter = null;       // the Retry-After those forced 429s send (default 5 seconds)
  let nextJob = 1;
  /** @type {Map<string, object>} */
  const jobs = new Map();
  // Idempotency-Key of POST /v1/jobs to the job it started: the same key gets the same job, charged once.
  const jobKeys = new Map();
  /** @type {object[]} */
  const deliveries = [];
  const timers = new Set();
  const later = (ms, fn) => { const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms); timers.add(timer); };

  // The quota comes back every day at 00:00 UTC.
  function refreshQuota() {
    const today = dayNumber(Date.now());
    if (today !== creditsDay) { creditsDay = today; credits = quota; }
  }
  const secondsUntilReset = () => Math.max(1, Math.ceil(((creditsDay + 1) * 86400000 - Date.now()) / 1000));

  function send(res, status, body, headers = {}) {
    const text = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text), ...headers });
    res.end(text);
  }

  // Returns null when the key is fine, or an error text for a 401.
  function checkKey(req) {
    const header = req.headers.authorization ?? '';
    const key = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (key === '') return 'missing key: send the header Authorization: Bearer <key>';
    let keyMode = null;
    if (testKey !== '' && key === testKey) keyMode = 'test';
    else if (liveKey !== '' && key === liveKey) keyMode = 'live';
    if (keyMode === null) return 'invalid key';
    if (keyMode !== mode) return `key is for ${keyMode} mode`;
    return null;
  }

  async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) return { ok: false, error: 'body is too large' };
      chunks.push(chunk);
    }
    try { return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString('utf8')) }; }
    catch { return { ok: false, error: 'body is not valid JSON' }; }
  }

  function makeAnswer(prompt) {
    answerCount++;
    const nonce = randomBytes(3).toString('hex');
    const shown = prompt.length > 60 ? `${prompt.slice(0, 57)}...` : prompt;
    return `${pick(OPENERS)} for "${shown}": ${pick(MIDDLES)}. (practice answer ${nonce})`;
  }

  async function generate(req, res) {
    const keyError = checkKey(req);
    if (keyError) return send(res, 401, { error: keyError });
    const body = await readJson(req);
    if (!body.ok) return send(res, 400, { error: body.error });
    const prompt = body.value?.prompt;
    if (typeof prompt !== 'string' || prompt.trim() === '') return send(res, 400, { error: 'prompt must be non-empty text' });

    const idemKey = req.headers['idempotency-key'];
    const fingerprint = createHash('sha256').update(prompt).digest('hex');
    if (idemKey) {
      const seen = idempotency.get(idemKey);
      if (seen) {
        if (seen.fingerprint !== fingerprint) return send(res, 422, { error: 'this Idempotency-Key was already used with a different prompt' });
        if (seen.state === 'running') return send(res, 409, { error: 'a call with this Idempotency-Key is still running' });
        return send(res, seen.status, seen.body, { 'Idempotency-Replayed': 'true' });
      }
    }

    refreshQuota();
    if (forced429 > 0 || credits < COST_PER_CALL) {
      // A 429 asked for with /admin/next-429 says to wait 5 seconds; a real one waits for the daily reset.
      const forced = forced429 > 0;
      if (forced) forced429--;
      // A 429 is not stored against the key, so a retry with the same key can succeed after the reset.
      const wait = forced ? (forcedRetryAfter ?? options.retryAfterSeconds ?? 5) : (options.retryAfterSeconds ?? secondsUntilReset());
      return send(res, 429, { error: 'no credits left today', creditsRemaining: credits, retryAfterSeconds: wait }, { 'Retry-After': String(wait) });
    }

    // The credits are taken when the call is accepted, not when the answer is ready.
    // A caller that stops waiting has still paid.
    credits -= COST_PER_CALL;
    const remainingAfterCharge = credits;
    log(`generate charged ${COST_PER_CALL} credits, ${credits} left`);
    if (idemKey) idempotency.set(idemKey, { fingerprint, state: 'running' });

    const delay = minDelayMs + Math.floor(Math.random() * (maxDelayMs - minDelayMs + 1));
    await new Promise((resolve) => setTimeout(resolve, delay));

    const answer = {
      id: `gen_${randomBytes(6).toString('hex')}`,
      text: makeAnswer(prompt),
      creditsCharged: COST_PER_CALL,
      creditsRemaining: remainingAfterCharge,
      mode,
    };
    if (idemKey) idempotency.set(idemKey, { fingerprint, state: 'done', status: 200, body: answer });
    log(`generate answered ${answer.id}${res.destroyed ? ' (the caller had already gone)' : ''}`);
    if (!res.destroyed) send(res, 200, answer);
  }

  // Signs and sends one delivery. The signed text is id.timestamp.body, as in Standard Webhooks.
  async function deliver(delivery, body, attempt) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', webhookSecret).update(`${delivery.id}.${timestamp}.${body}`).digest('hex');
    const entry = { deliveryId: delivery.id, jobId: delivery.jobId, attempt, at: new Date().toISOString(), status: null, error: null };
    deliveries.push(entry);
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'webhook-id': delivery.id, 'webhook-timestamp': timestamp, 'webhook-signature': `v1=${signature}` },
        body,
        signal: AbortSignal.timeout(10000),
      });
      entry.status = response.status;
      await response.arrayBuffer().catch(() => {});
    } catch (err) {
      entry.error = err.cause?.code ?? err.message;
    }
    const ok = entry.status !== null && entry.status >= 200 && entry.status < 300;
    log(`delivery ${delivery.id} attempt ${attempt}: ${entry.status ?? entry.error}`);
    if (!ok && attempt <= retrySeconds.length) {
      const wait = retrySeconds[attempt - 1] - (attempt > 1 ? retrySeconds[attempt - 2] : 0);
      later(wait * 1000, () => deliver(delivery, body, attempt + 1));
    } else if (ok && duplicateDeliveries && !delivery.duplicated) {
      delivery.duplicated = true;
      later(200, () => deliver(delivery, body, attempt + 1));
    }
  }

  async function startJob(req, res) {
    const keyError = checkKey(req);
    if (keyError) return send(res, 401, { error: keyError });
    if (!webhookUrl || !webhookSecret) return send(res, 503, { error: 'jobs need PRACTICE_WEBHOOK_URL and PRACTICE_WEBHOOK_SECRET' });
    const body = await readJson(req);
    if (!body.ok) return send(res, 400, { error: body.error });
    const prompt = body.value?.prompt;
    if (typeof prompt !== 'string' || prompt.trim() === '') return send(res, 400, { error: 'prompt must be non-empty text' });
    // The caller's own name for this job, sent back in the webhook, so the caller can match the result
    // even when the webhook arrives before the caller has saved the job id.
    const reference = body.value?.reference;
    if (reference !== undefined && (typeof reference !== 'string' || reference.length > 100)) return send(res, 400, { error: 'reference must be text of at most 100 characters' });
    // The same Idempotency-Key as before: the same job again, not a new one and not a new charge.
    const idemKey = req.headers['idempotency-key'];
    const fingerprint = createHash('sha256').update(JSON.stringify([prompt, reference ?? null])).digest('hex');
    if (idemKey) {
      const seen = jobKeys.get(idemKey);
      if (seen) {
        if (seen.fingerprint !== fingerprint) return send(res, 422, { error: 'this Idempotency-Key was already used with a different prompt or reference' });
        return send(res, 202, seen.body, { 'Idempotency-Replayed': 'true' });
      }
    }
    refreshQuota();
    if (forced429 > 0 || credits < COST_PER_CALL) {
      // A 429 asked for with /admin/next-429 says to wait 5 seconds; a real one waits for the daily reset.
      const forced = forced429 > 0;
      if (forced) forced429--;
      const wait = forced ? (forcedRetryAfter ?? options.retryAfterSeconds ?? 5) : (options.retryAfterSeconds ?? secondsUntilReset());
      log('job refused: 429');
      return send(res, 429, { error: 'no credits left today', creditsRemaining: credits, retryAfterSeconds: wait }, { 'Retry-After': String(wait) });
    }
    credits -= COST_PER_CALL;
    // A random id, so ids never repeat, even after the server restarts.
    nextJob++;
    const job = { id: `job_${randomBytes(6).toString('hex')}`, status: 'queued', creditsCharged: COST_PER_CALL, creditsRemaining: credits };
    jobs.set(job.id, job);
    log(`job ${job.id} accepted, charged ${COST_PER_CALL} credits, ${credits} left`);
    const delay = minDelayMs + Math.floor(Math.random() * (maxDelayMs - minDelayMs + 1));
    later(delay, () => {
      job.status = 'done';
      job.text = makeAnswer(prompt);
      log(`job ${job.id} done`);
      const event = { type: 'job.completed', jobId: job.id, reference: reference ?? null, text: job.text, creditsCharged: job.creditsCharged, creditsRemaining: job.creditsRemaining };
      // Pretty-printed, as Stripe sends its events: the receiver must check these exact bytes.
      deliver({ id: `msg_${randomBytes(6).toString('hex')}`, jobId: job.id }, JSON.stringify(event, null, 2), 1);
    });
    const accepted = { jobId: job.id, status: 'queued', creditsCharged: job.creditsCharged, creditsRemaining: job.creditsRemaining };
    if (idemKey) jobKeys.set(idemKey, { fingerprint, body: accepted });
    send(res, 202, accepted);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const route = `${req.method} ${url.pathname}`;

      if (route === 'GET /version') {
        return send(res, 200, {
          name: 'practice-model-api',
          version: VERSION,
          mode,
          costPerCall: COST_PER_CALL,
          note: 'A practice stand-in. Not a real paid service.',
        });
      }
      if (route === 'POST /v1/generate') return await generate(req, res);
      if (route === 'GET /credits') {
        const keyError = checkKey(req);
        if (keyError) return send(res, 401, { error: keyError });
        refreshQuota();
        return send(res, 200, { creditsRemaining: credits, quota, costPerCall: COST_PER_CALL, resetsInSeconds: secondsUntilReset() });
      }
      if (route === 'POST /admin/reset-credits') {
        const keyError = checkKey(req);
        if (keyError) return send(res, 401, { error: keyError });
        credits = quota;
        creditsDay = dayNumber(Date.now());
        return send(res, 200, { creditsRemaining: credits, quota });
      }
      if (route === 'POST /v1/jobs') return await startJob(req, res);
      if (req.method === 'GET' && url.pathname.startsWith('/v1/jobs/')) {
        const keyError = checkKey(req);
        if (keyError) return send(res, 401, { error: keyError });
        const job = jobs.get(url.pathname.slice('/v1/jobs/'.length));
        return job ? send(res, 200, job) : send(res, 404, { error: 'no such job' });
      }
      // Every delivery try, newest last: which delivery, which try, when, and what the receiver answered.
      if (route === 'GET /deliveries') return send(res, 200, { deliveries });
      if (route === 'POST /admin/duplicate-deliveries') {
        const keyError = checkKey(req);
        if (keyError) return send(res, 401, { error: keyError });
        const body = await readJson(req);
        duplicateDeliveries = body.ok && body.value?.on === true;
        return send(res, 200, { duplicateDeliveries });
      }
      if (route === 'POST /admin/next-429') {
        const keyError = checkKey(req);
        if (keyError) return send(res, 401, { error: keyError });
        const body = await readJson(req);
        forced429 = body.ok && Number.isInteger(body.value?.count) ? body.value.count : 1;
        forcedRetryAfter = body.ok && Number.isInteger(body.value?.retryAfterSeconds) ? body.value.retryAfterSeconds : null;
        return send(res, 200, { next429: forced429, retryAfterSeconds: forcedRetryAfter ?? options.retryAfterSeconds ?? 5 });
      }
      return send(res, 404, { error: 'not found' });
    } catch (err) {
      console.error(err);
      if (!res.headersSent) send(res, 500, { error: 'internal error' });
    }
  });

  return {
    server,
    answerCount: () => answerCount,
    deliveries: () => deliveries,
    // Stops the timers of jobs and retries, so a test can end cleanly.
    stopTimers: () => { for (const timer of timers) clearTimeout(timer); timers.clear(); },
  };
}

// Run it directly: node server.js
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4010);
  const host = process.env.HOST ?? '127.0.0.1';
  const { server } = createPracticeServer({
    mode: process.env.PRACTICE_MODE ?? 'test',
    testKey: process.env.PRACTICE_TEST_KEY ?? '',
    liveKey: process.env.PRACTICE_LIVE_KEY ?? '',
    quota: Number(process.env.PRACTICE_QUOTA ?? 1000),
    minDelayMs: Number(process.env.PRACTICE_MIN_DELAY_MS ?? 2000),
    maxDelayMs: Number(process.env.PRACTICE_MAX_DELAY_MS ?? 30000),
    retryAfterSeconds: process.env.PRACTICE_RETRY_AFTER_SECONDS ? Number(process.env.PRACTICE_RETRY_AFTER_SECONDS) : undefined,
    webhookUrl: process.env.PRACTICE_WEBHOOK_URL ?? '',
    webhookSecret: process.env.PRACTICE_WEBHOOK_SECRET ?? '',
    log: (line) => console.log(`${new Date().toISOString()} ${line}`),
  });
  // Docker stops a container with SIGTERM. Without this line, Node as process 1 would ignore it.
  process.on('SIGTERM', () => process.exit(0));
  server.listen(port, host, () => console.log(`practice model API (a stand-in, not a real service) on ${host}:${port}, mode ${process.env.PRACTICE_MODE ?? 'test'}`));
}
