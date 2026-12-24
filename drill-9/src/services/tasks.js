// src/services/tasks.js
// Service: the rules. It knows nothing about HTTP and nothing about SQL.
import * as tasks from '../repositories/tasks.js';
import { dueAtFromText, dayNumber } from '../shapes/task-model.js';
import { practiceClient } from '../practice-client.js';
import { recordCall, toUsageRecord } from '../usage/index.js';
import { checkDailyLimit } from './limits.js';
import { log } from '../log.js';

/**
 * @typedef {{ ok: true, task: import('../shapes/task-model.js').Task }
 *   | { ok: false, reason: 'invalid' | 'not-found' | 'conflict', errors: string[] }} TaskResult
 */

/** @param {number} ownerId */
export function listTasks(ownerId) {
  return tasks.findByOwner(ownerId);
}

/**
 * Challenge 5: the task with this id, whoever owns it, or null. Only for a caller that asks
 * src/auth/authorize.js next (the controllers do); everything else reads by owner.
 * @param {number} id
 */
export function loadTask(id) {
  return tasks.findByIdForAnyOwner(id);
}

/** @param {number} ownerId @param {number} id @returns {Promise<TaskResult>} */
export async function getTask(ownerId, id) {
  const task = await tasks.findById(ownerId, id);
  return task ? { ok: true, task } : { ok: false, reason: 'not-found', errors: ['task not found'] };
}

/**
 * Rule: a due date may not be in the past (today is fine).
 * @param {number} ownerId
 * @param {{ title: string, due: string | null }} dto  the checked request
 * @param {Date} now
 * @returns {Promise<TaskResult>}
 */
export async function createTask(ownerId, dto, now) {
  const dueAt = dueAtFromText(dto.due);
  if (dueAt && dayNumber(dueAt) < dayNumber(now)) {
    log.info('due date in the past', { layer: 'service', due: dto.due });
    return { ok: false, reason: 'invalid', errors: ['due must not be in the past'] };
  }
  log.debug('rules passed', { layer: 'service', ownerId });
  const task = await tasks.insert(ownerId, dto);
  log.info('task created', { layer: 'service', taskId: task.id });
  return { ok: true, task };
}

/**
 * Rule: a task cannot be marked done twice.
 * @param {number} ownerId @param {number} id @returns {Promise<TaskResult>}
 */
export async function markDone(ownerId, id) {
  const found = await getTask(ownerId, id);
  if (!found.ok) return found;
  if (found.task.done) return { ok: false, reason: 'conflict', errors: ['task is already done'] };
  const task = await tasks.setDone(ownerId, id);
  return task ? { ok: true, task } : { ok: false, reason: 'not-found', errors: ['task not found'] };
}

/**
 * Press Generate: send the title to the practice model API and wait for the answer.
 * The wait is 2 to 30 seconds. Module 4 is about why waiting here is a poor design.
 * @param {number} ownerId @param {number} id
 */
export async function generateAnswer(ownerId, id) {
  const found = await getTask(ownerId, id);
  if (!found.ok) return { ok: /** @type {const} */ (false), reason: /** @type {const} */ ('not-found'), found };
  // Challenge 5: the daily credit limit is checked before the practice API is called.
  const limit = await checkDailyLimit(ownerId);
  if (!limit.ok) return { ok: /** @type {const} */ (false), reason: /** @type {const} */ ('limit'), retryAfterSeconds: limit.retryAfterSeconds };
  const result = await practiceClient.generate(found.task.title);
  // A charged call is a usage record, as in the background route, so the limit counts both.
  // Challenge 8: through the usage context, in its words (the waiting route has no generation).
  if (result.ok) await recordCall(toUsageRecord({ ownerId, generationId: null, creditsCharged: result.answer.creditsCharged }));
  return { ok: /** @type {const} */ (true), task: found.task, result };
}
