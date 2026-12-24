// worker/checks.js (challenge 7, part 1)
// The four checks the worker makes before each step, in this order. A job can wait for minutes: by the
// time its turn comes, the user may have cancelled it, signed out, lost the task, or spent the day's
// credits. Each check answers null (go on) or a reason, and the first reason stops the job.
//
// The checks read the facts through `look`, so a test can hand in its own facts with no database.
import * as store from './store.js';
import { loadTask } from '../src/services/tasks.js';
import { authorize } from '../src/auth/authorize.js';
import { checkDailyLimit } from '../src/services/limits.js';
import { freshAccessToken } from '../src/services/provider-sign-in.js';

/** Where the checks get their facts from, in Errand. */
export const errandLook = {
  /** @param {number} jobId */
  jobState: (jobId) => store.readJobState(jobId),
  /** @param {number} userId */
  signIn: (userId) => store.readSignIn(userId),
  /** For a provider user: the access token, refreshed with the refresh token when it is about to expire. */
  freshAccessToken: (userId, now) => freshAccessToken(userId, now),
  /** @param {number} taskId */
  task: (taskId) => loadTask(taskId),
  dailyLimit: (userId, now) => checkDailyLimit(userId, now),
};

/**
 * @typedef {{ id: number, ownerId: number, taskId: number }} CheckedJob
 * @typedef {{ name: string, spendsCredits: boolean }} StepInfo
 * @typedef {{ check: 'state' | 'sign-in' | 'permission' | 'credit limit', status: 'failed' | 'cancelled', reason: string }} Refusal
 */

/** 1. State: is the job still wanted? @returns {Promise<Refusal | null>} */
export async function checkState(job, step, look) {
  const state = await look.jobState(job.id);
  if (!state || state.jobStatus === 'cancelled') return { check: 'state', status: 'cancelled', reason: 'the job was cancelled' };
  if (state.jobStatus !== 'running') return { check: 'state', status: 'failed', reason: `the job is ${state.jobStatus}, not running` };
  if (state.taskStatus === null) return { check: 'state', status: 'cancelled', reason: 'the task was deleted' };
  if (state.taskStatus === 'done') return { check: 'state', status: 'cancelled', reason: 'the task is already done' };
  return null;
}

/**
 * 2. Sign-in: is the owner still signed in? What is checked, exactly:
 *    - the owner has at least one session row whose expires_at is still in the future (signing out
 *      deletes the row, so a user who signed out everywhere has none);
 *    - for a user who signed in with the provider (a provider_tokens row), Errand also asks for a fresh
 *      access token: when the stored one expires within 60 seconds, that uses the refresh token, and a
 *      refused refresh (or no token at all) stops the job.
 * @returns {Promise<Refusal | null>}
 */
export async function checkSignIn(job, step, look, now) {
  // TODO(worker) part 1: const signIn = await look.signIn(job.ownerId).
  //   No live session: return { check: 'sign-in', status: 'failed', reason: 'the owner has no live session (signed out, or the session expired)' }.
  //   A provider user (signIn.providerUser): ask look.freshAccessToken(job.ownerId, now). If it throws or gives
  //   no token, return { check: 'sign-in', status: 'failed', reason: 'the provider refused the refresh token' }.
  void job; void look; void now;
  return null;
}

/** 3. Permission: may the owner still generate for this task? The same authorize() as Errand's routes. @returns {Promise<Refusal | null>} */
export async function checkPermission(job, step, look) {
  // TODO(worker) part 1: load the task with look.task(job.taskId) and ask authorize({ id: job.ownerId },
  //   'generate', task), the same function Errand's routes use. Not ok: return
  //   { check: 'permission', status: 'failed', reason: allowed.reason }.
  void job; void look; void authorize;
  return null;
}

/** 4. Credit limit: only a step that spends credits is checked. @returns {Promise<Refusal | null>} */
export async function checkCredits(job, step, look, now) {
  // TODO(worker) part 1: only a step with step.spendsCredits is checked. Ask look.dailyLimit(job.ownerId, now);
  //   not ok: return { check: 'credit limit', status: 'failed', reason: `daily credit limit reached (${limit.used} of 200 used)` }.
  void job; void step; void look; void now;
  return null;
}

/** The four checks, in the order they run. */
export const CHECKS = [checkState, checkSignIn, checkPermission, checkCredits];

/**
 * Runs the checks in order and stops at the first refusal.
 * @param {CheckedJob} job @param {StepInfo} step @param {typeof errandLook} [look] @param {Date} [now]
 * @returns {Promise<Refusal | null>}
 */
export async function firstRefusal(job, step, look = errandLook, now = new Date()) {
  for (const check of CHECKS) {
    const refusal = await check(job, step, look, now);
    if (refusal) return refusal;
  }
  return null;
}
