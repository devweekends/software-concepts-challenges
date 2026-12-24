// src/controllers/tasks.js
// Controller: HTTP in, HTTP out. It reads the request, calls the service, and builds the answer
// with a function from src/shapes. It contains no SQL and no rules.
// Challenge 5: every route here except the page runs behind signedIn() (src/routes.js), so ctx.user
// is the signed-in user. A route about one task loads it by id and asks authorize() first.
import * as service from '../services/tasks.js';
import { searchTasks } from '../services/search.js';
import { authorize } from '../auth/authorize.js';
import { currentUser } from '../auth/current-user.js';
import { fromCreateTaskRequest } from '../shapes/task-request.js';
import { toTaskResponse, toAnswerResponse } from '../shapes/task-response.js';
import { renderTaskList } from '../views/task-list.js';
import { renderSignIn } from '../views/sign-in.js';
import { readJson } from '../http.js';
import { now } from '../clock.js';
import { log } from '../log.js';

const STATUS = { invalid: 400, 'not-found': 404, conflict: 409 };

// A task id in the URL must be a whole number.
/** @param {string} text */
function parseId(text) {
  return /^[0-9]{1,9}$/.test(text) ? Number(text) : null;
}

/**
 * Challenge 9: the search in the address, /tasks?q=recieve&mode=typo, or null when there is none.
 * @param {import('node:http').IncomingMessage} req
 */
function searchIn(req) {
  const params = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams;
  const q = params.get('q');
  if (q === null || q.trim() === '') return null;
  return { q, mode: params.get('mode') };
}

/**
 * Loads the task in the URL and asks authorize() whether ctx.user may do this action on it.
 * When the answer is no, it answers (401, 404, 403 or 400) and returns null.
 * @param {import('../http.js').Res} res
 * @param {{ params: Record<string, string>, user: { id: number } }} ctx
 * @param {string} action
 */
async function allowedTask(res, ctx, action) {
  const id = parseId(ctx.params.id);
  const task = id === null ? null : await service.loadTask(id);
  const check = authorize(ctx.user, action, task);
  if (!check.ok) {
    log.info('task refused', { layer: 'controller', action, status: check.status, userId: ctx.user?.id });
    res.status(check.status).json({ error: check.reason });
    return null;
  }
  return task;
}

/** GET / is open to everyone: nobody signed in gets the sign-in page. @type {import('../router.js').Handler} */
export async function listPage(req, res) {
  const user = await currentUser(req);
  if (!user) return res.html(renderSignIn());
  // Challenge 9: with ?q= in the address the page shows what the search found, in the same list.
  const asked = searchIn(req);
  const found = asked ? await searchTasks(user.id, asked) : { ok: true, tasks: await service.listTasks(user.id) };
  const tasks = found.ok ? found.tasks : [];
  const search = { q: asked?.q ?? '', mode: asked?.mode ?? 'plain', error: found.ok ? '' : found.errors.join(', ') };
  res.html(renderTaskList(tasks.map((task) => toTaskResponse(task, now())), { email: user.email }, search));
}

/** @type {import('../router.js').Handler} */
export async function list(req, res, ctx) {
  // Challenge 9: GET /tasks?q=...&mode=plain|typo|words searches the signed-in user's own tasks.
  const asked = searchIn(req);
  if (asked) {
    const found = await searchTasks(ctx.user.id, asked);
    if (!found.ok) return res.status(400).json({ errors: found.errors });
    return res.json(found.tasks.map((task) => toTaskResponse(task, now())));
  }
  const tasks = await service.listTasks(ctx.user.id);
  res.json(tasks.map((task) => toTaskResponse(task, now())));
}

/** @type {import('../router.js').Handler} */
export async function show(req, res, ctx) {
  const task = await allowedTask(res, ctx, 'read');
  if (!task) return;
  res.json(toTaskResponse(task, now()));
}

/** @type {import('../router.js').Handler} */
export async function create(req, res, ctx) {
  const body = await readJson(req);
  if (!body.ok) return res.status(400).json({ errors: body.errors });
  const dto = fromCreateTaskRequest(body.value);
  if (!dto.ok) {
    log.warn('create task refused', { layer: 'controller', errors: dto.errors });
    return res.status(400).json({ errors: dto.errors });
  }
  log.info('create task asked', { layer: 'controller', fields: Object.keys(body.value) });
  const created = await service.createTask(ctx.user.id, dto.value, now());
  if (!created.ok) return res.status(STATUS[created.reason]).json({ errors: created.errors });
  res.status(201).json(toTaskResponse(created.task, now()));
}

/** @type {import('../router.js').Handler} */
export async function markDone(req, res, ctx) {
  const task = await allowedTask(res, ctx, 'update');
  if (!task) return;
  const done = await service.markDone(ctx.user.id, task.id);
  if (!done.ok) return res.status(STATUS[done.reason]).json({ errors: done.errors });
  res.json(toTaskResponse(done.task, now()));
}

/** @type {import('../router.js').Handler} */
export async function generate(req, res, ctx) {
  const task = await allowedTask(res, ctx, 'generate');
  if (!task) return;
  const outcome = await service.generateAnswer(ctx.user.id, task.id);
  if (!outcome.ok && outcome.reason === 'limit') {
    res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
    return res.status(429).json({ error: 'daily credit limit reached' });
  }
  if (!outcome.ok) return res.status(404).json({ error: 'not found' });
  const { result } = outcome;
  if (result.ok) return res.json(toAnswerResponse(task.id, result.answer));
  if (result.status === 429) {
    if (result.retryAfterSeconds) res.setHeader('Retry-After', String(result.retryAfterSeconds));
    return res.status(429).json({ errors: [`the practice API has no credits left (${result.error})`] });
  }
  res.status(502).json({ errors: [`the practice API refused the call: ${result.error}`] });
}
