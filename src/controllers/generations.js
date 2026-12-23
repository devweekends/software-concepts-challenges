// src/controllers/generations.js (challenge 4)
// HTTP in, HTTP out, for Generate in the background and the webhook that ends it.
import * as service from '../services/generations.js';
import { LOCAL_USER_ID } from '../services/profile.js';
import { verifyWebhook } from '../webhooks/verify.js';
import { log } from '../log.js';

const parseId = (text) => (/^[0-9]{1,9}$/.test(text) ? Number(text) : null);

// TODO(auth): challenge 5. Once src/routes.js wraps create and show in signedIn(...), use ctx.user
// instead of LOCAL_USER_ID. In create, load the task with loadTask (src/services/tasks.js) and ask
// authorize(ctx.user, 'generate', task) first; answer 429 with Retry-After when the daily limit says so.

/** POST /tasks/:id/generations: answer 202 at once, with the address to ask later. @type {import('../router.js').Handler} */
export async function create(req, res, { params }) {
  const taskId = parseId(params.id);
  const outcome = taskId === null ? { ok: false } : await service.requestGeneration(LOCAL_USER_ID, taskId);
  if (!outcome.ok) return res.status(404).json({ error: 'not found' });
  const statusUrl = `/generations/${outcome.generation.id}`;
  res.setHeader('Location', statusUrl);
  res.status(202).json({ generationId: outcome.generation.id, status: outcome.generation.status, statusUrl });
}

/** GET /generations/:id @type {import('../router.js').Handler} */
export async function show(req, res, { params }) {
  const id = parseId(params.id);
  const generation = id === null ? null : await service.getGeneration(LOCAL_USER_ID, id);
  if (!generation) return res.status(404).json({ error: 'not found' });
  res.json({ id: generation.id, taskId: generation.taskId, status: generation.status, text: generation.text, error: generation.error });
}

/** Reads the body as the exact bytes that arrived. Never JSON first: the signature is over these bytes. */
async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

/** POST /webhooks/practice @type {import('../router.js').Handler} */
export async function receiveWebhook(req, res) {
  const rawBody = await readRawBody(req);
  const header = (name) => /** @type {string | undefined} */ (req.headers[name]);
  const check = verifyWebhook({
    id: header('webhook-id'),
    timestamp: header('webhook-timestamp'),
    signature: header('webhook-signature'),
    rawBody,
    secret: process.env.PRACTICE_WEBHOOK_SECRET ?? '',
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (!check.ok) {
    log.warn('webhook refused', { layer: 'controller', reason: check.reason, deliveryId: header('webhook-id') });
    return res.status(401).json({ error: check.reason });
  }
  const event = JSON.parse(rawBody.toString('utf8'));
  const outcome = await service.handleJobCompleted(/** @type {string} */ (header('webhook-id')), event);
  log.info('webhook handled', { layer: 'controller', deliveryId: header('webhook-id'), jobId: event.jobId, outcome });
  res.json({ received: true, outcome });
}
