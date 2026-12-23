// src/auth/authorize.js (challenge 5: the function of code exercise 5.6, marked TODO(auth))
// One place that decides whether a signed-in user may do an action on a task. Controllers load the
// task by its id alone, then ask here. A forgotten owner check is then one function to fix, not many.

export const ACTIONS = ['read', 'update', 'delete', 'generate'];

/**
 * @param {{ id: number | string } | null | undefined} user   the signed-in user, or nothing
 * @param {string} action                                      read, update, delete or generate
 * @param {{ ownerId: number | string } | null | undefined} task  the task, or nothing when no task has that id
 * @param {{ hideExistence?: boolean }} [options]  true (the default): another user's task gets 404, as if it
 *   did not exist. false: 403, which tells the caller the task exists.
 * @returns {{ ok: true } | { ok: false, status: 400 | 401 | 403 | 404, reason: string }}
 */
export function authorize(user, action, task, { hideExistence = true } = {}) {
  // TODO(auth): write the rules of code exercise 5.6, in this order:
  //   no user: { ok: false, status: 401, reason: 'sign in first' }
  //   no task: { ok: false, status: 404, reason: 'not found' }
  //   an action not in ACTIONS: { ok: false, status: 400, reason: 'unknown action' }
  //   the user owns the task (compare the ids as text: 41 and '41' match): { ok: true }
  //   anyone else: with hideExistence, exactly the answer for no task (404, 'not found');
  //     without it, { ok: false, status: 403, reason: 'not allowed' }
  // Until then every task is allowed to everyone, which is the bug chapter 5.5 shows.
  void user; void action; void hideExistence;
  if (!task) return { ok: false, status: 404, reason: 'not found' };
  return { ok: true };
}
