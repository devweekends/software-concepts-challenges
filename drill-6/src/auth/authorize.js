// src/auth/authorize.js (challenge 5; the function of code exercise 5.6)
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
  if (!user) return { ok: false, status: 401, reason: 'sign in first' };
  if (!task) return { ok: false, status: 404, reason: 'not found' };
  if (!ACTIONS.includes(action)) return { ok: false, status: 400, reason: 'unknown action' };
  // Ids often arrive as text (from a URL or a database driver), so compare them as text: 41 and '41' match.
  if (String(task.ownerId) === String(user.id)) return { ok: true };
  // The same answer as a missing task, word for word, so nothing tells the two apart.
  return hideExistence ? { ok: false, status: 404, reason: 'not found' } : { ok: false, status: 403, reason: 'not allowed' };
}
