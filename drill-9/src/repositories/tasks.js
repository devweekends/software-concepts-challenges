// src/repositories/tasks.js
// Repository: all the SQL about tasks, and nothing else. It hands up domain models.
// Every query names the owner, so one user can never read another user's task. The one exception,
// findByIdForAnyOwner (challenge 5), is followed by an authorize() check in the controller.
import { query } from '../db.js';
import { fromTaskRow, dueAtFromText } from '../shapes/task-model.js';
import { log } from '../log.js';

// The columns every query reads. A column that is not listed here never leaves the database.
const COLUMNS = 'id, owner_id, title, due_at, status, created_at, priority';

/**
 * @param {number} ownerId
 * @returns {Promise<import('../shapes/task-model.js').Task[]>}
 */
export async function findByOwner(ownerId) {
  const result = await query(`SELECT ${COLUMNS} FROM tasks WHERE owner_id = $1 ORDER BY id`, [ownerId]);
  return result.rows.map(fromTaskRow);
}

/**
 * @param {number} ownerId
 * @param {number} id
 * @returns {Promise<import('../shapes/task-model.js').Task | null>}
 */
export async function findById(ownerId, id) {
  const result = await query(`SELECT ${COLUMNS} FROM tasks WHERE owner_id = $1 AND id = $2`, [ownerId, id]);
  return result.rows[0] ? fromTaskRow(result.rows[0]) : null;
}

/**
 * Challenge 5: a task by its id alone, whoever owns it. Only src/auth/authorize.js may decide what
 * happens next, so only the controllers' load-then-authorize path uses this.
 * @param {number} id
 * @returns {Promise<import('../shapes/task-model.js').Task | null>}
 */
export async function findByIdForAnyOwner(id) {
  const result = await query(`SELECT ${COLUMNS} FROM tasks WHERE id = $1`, [id]);
  return result.rows[0] ? fromTaskRow(result.rows[0]) : null;
}

/**
 * @param {number} ownerId
 * @param {{ title: string, due: string | null, priority: string }} dto  the checked request
 * @returns {Promise<import('../shapes/task-model.js').Task>}
 */
export async function insert(ownerId, dto) {
  const result = await query(
    `INSERT INTO tasks (owner_id, title, due_at, priority) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
    [ownerId, dto.title, dueAtFromText(dto.due), dto.priority],
  );
  log.info('row inserted', { layer: 'repository', table: 'tasks', id: result.rows[0].id });
  return fromTaskRow(result.rows[0]);
}

/**
 * @param {number} ownerId
 * @param {number} id
 * @returns {Promise<import('../shapes/task-model.js').Task | null>}
 */
export async function setDone(ownerId, id) {
  const result = await query(
    `UPDATE tasks SET status = 'done' WHERE owner_id = $1 AND id = $2 RETURNING ${COLUMNS}`,
    [ownerId, id],
  );
  return result.rows[0] ? fromTaskRow(result.rows[0]) : null;
}
