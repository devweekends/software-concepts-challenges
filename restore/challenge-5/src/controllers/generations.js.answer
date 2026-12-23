// src/controllers/generations.js (challenge 4)
// HTTP in, HTTP out, for Generate in the background and the webhook that ends it.
// Challenge 5: create and show run behind signedIn() (src/routes.js), so ctx.user is the signed-in
// user. The webhook has no session: it is checked by its signature instead.
import * as service from '../services/generations.js';
import { loadTask } from '../services/tasks.js';
import { authorize } from '../auth/authorize.js';
import { verifyWebhook } from '../webhooks/verify.js';
import { log } from '../log.js';

const parseId = (text) => (/^[0-9]{1,9}$/.test(text) ? Number(text) : null);

/** POST /tasks/:id/generations: answer 202 at once, with the address to ask later. @type {import('../router.js').Handler} */
export async function create(req, res, ctx) {
  const taskId = parseId(ctx.params.id);
  const task = taskId === null ? null : await loadTask(taskId);
  const check = authorize(ctx.user, 'generate', task);
  if (!check.ok) return res.status(check.status).json({ error: check.reason });
  const outcome = await service.requestGeneration(ctx.user.id, /** @type {number} */ (taskId));
  if (!outcome.ok && outcome.reason === 'limit') {
    res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
    return res.status(429).json({ error: 'daily credit limit reached' });
  }
  if (!outcome.ok) return res.status(404).json({ error: 'not found' });
  const statusUrl = `/generations/${outcome.generation.id}`;
  res.setHeader('Location', statusUrl);
  res.status(202).json({ generationId: outcome.generation.id, status: outcome.generation.status, statusUrl });
}

/** GET /generations/:id: only the owner's generations are found. @type {import('../router.js').Handler} */
export async function show(req, res, ctx) {
  const id = parseId(ctx.params.id);
  const generation = id === null ? null : await service.getGeneration(ctx.user.id, id);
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
