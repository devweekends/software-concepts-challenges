// fake/model-api.js
// A fake of the practice model API: a small real server that answers at once, the same way every
// time, and can be told to be slow, to fail, or to say "no credits". Tests start it, point Errand
// at it with PRACTICE_API_URL, and read what it was asked at /__calls.
// It is a real server on a port, not a function swapped inside one program, so a second program
// (the worker of module 7) can call it too.
import http from 'node:http';
import { pathToFileURL } from 'node:url';

export const FAKE_KEY = 'pk_fake_key_for_tests';

/**
 * @param {object} [options]
 * @param {number} [options.port]       0 (the default) means any free port
 * @param {number} [options.slowMs]     how long the slow mode waits
 * @param {(line: string) => void} [options.log]  where the fake writes one line per request
 */
export async function startFakeModelApi({ port = 0, slowMs = 3000, log = () => {} } = {}) {
  let mode = 'normal';                 // normal, slow, error or rate-limited
  let credits = 1000;
  let nextId = 1;
  /** @type {{ prompt: string, idempotencyKey: string | null, charged: number, mode: string }[]} */
  const calls = [];
  /** Idempotency-Key to the answer sent for it, so a repeat gets the same answer. */
  const answered = new Map();

  function send(res, status, body, headers = {}) {
    const text = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
    res.end(text);
  }

  async function readJson(req) {
    let text = '';
    for await (const chunk of req) text += chunk;
    try { return JSON.parse(text || '{}'); } catch { return null; }
  }

  async function generate(req, res) {
    if (req.headers.authorization !== `Bearer ${FAKE_KEY}`) return send(res, 401, { error: 'invalid key' });
    const body = await readJson(req);
    const prompt = body?.prompt;
    if (typeof prompt !== 'string' || prompt.trim() === '') return send(res, 400, { error: 'prompt must be non-empty text' });

    const key = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : null;
    if (key && answered.has(key)) {
      calls.push({ prompt, idempotencyKey: key, charged: 0, mode });
      return send(res, 200, answered.get(key), { 'Idempotency-Replayed': 'true' });
    }
    if (mode === 'error') { calls.push({ prompt, idempotencyKey: key, charged: 0, mode }); return send(res, 500, { error: 'internal error' }); }
    if (mode === 'rate-limited') {
      calls.push({ prompt, idempotencyKey: key, charged: 0, mode });
      return send(res, 429, { error: 'no credits left today', creditsRemaining: 0, retryAfterSeconds: 30 }, { 'Retry-After': '30' });
    }

    // The charge is written down before the answer is sent, the way the real API does it.
    credits -= 40;
    calls.push({ prompt, idempotencyKey: key, charged: 40, mode });
    if (mode === 'slow') await new Promise((resolve) => setTimeout(resolve, slowMs));
    const answer = { id: `gen_fake_${nextId++}`, text: `Fake answer for "${prompt}".`, creditsCharged: 40, creditsRemaining: credits, mode: 'test' };
    if (key) answered.set(key, answer);
    send(res, 200, answer);
  }

  const server = http.createServer(async (req, res) => {
    const route = `${req.method} ${new URL(req.url ?? '/', 'http://fake').pathname}`;
    log(`fake ${route} mode=${mode}`);
    if (route === 'GET /version') return send(res, 200, { name: 'fake-model-api', version: '1.0.0', mode: 'test', costPerCall: 40 });
    if (route === 'POST /v1/generate') return generate(req, res);
    // Test-only endpoints. The real API has none of these.
    if (route === 'GET /__calls') return send(res, 200, { calls });
    if (route === 'POST /__mode') {
      const wanted = (await readJson(req))?.mode;
      if (!['normal', 'slow', 'error', 'rate-limited'].includes(wanted)) return send(res, 400, { error: 'mode must be normal, slow, error or rate-limited' });
      mode = wanted;
      return send(res, 200, { mode });
    }
    if (route === 'POST /__reset') {
      mode = 'normal'; credits = 1000; nextId = 1; calls.length = 0; answered.clear();
      return send(res, 200, { mode });
    }
    send(res, 404, { error: 'not found' });
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(undefined)));
  const address = /** @type {import('node:net').AddressInfo} */ (server.address());
  const url = `http://127.0.0.1:${address.port}`;
  return {
    url,
    key: FAKE_KEY,
    calls: () => calls,
    setMode: (next) => { mode = next; },
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve(undefined)); }),
  };
}

// Run it on its own: node fake/model-api.js   (port 4020, or PORT)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fake = await startFakeModelApi({ port: Number(process.env.PORT ?? 4020), log: console.log });
  console.log(`fake model API on ${fake.url} (key ${fake.key})`);
}
