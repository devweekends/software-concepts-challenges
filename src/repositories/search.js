// src/repositories/search.js (challenge 9)
// Repository: all the SQL of the search, and nothing else. It hands up domain models.
// Every query names the owner first, so a search only ever finds the signed-in user's own tasks.
// The SQL texts are exported, so a test can ask Postgres for the plan of the very query Errand runs.
import { query, inTransaction } from '../db.js';
import { fromTaskRow } from '../shapes/task-model.js';

// The same columns as src/repositories/tasks.js. A column that is not listed never leaves the database.
const COLUMNS = 'id, owner_id, title, due_at, status, created_at, priority';

export const SEARCH_SQL = {
  // Plain: the title holds the text somewhere, in any case. $2 is a pattern, '%' + text + '%'.
  plain: `SELECT ${COLUMNS} FROM tasks
    WHERE owner_id = $1 AND title ILIKE $2
    ORDER BY id`,
  // TODO(search) step 5: the typo search. $1 is the owner, $2 the text as the person typed it.
  // Keep the rows of the owner where a word of the title is close enough to the text: the operator <%
  // (text <% title), which uses the threshold that searchTypo sets below. The closest titles first:
  // ORDER BY word_similarity($2, title) DESC, then id. Select ${COLUMNS}, as the plain search does.
  typo: null,
  // TODO(search) step 6: the words search (full text). $1 is the owner, $2 the text as typed.
  // Turn the text into a query with websearch_to_tsquery('english', $2) (it never fails on odd input),
  // keep the rows of the owner whose search column matches it (@@), best match first (ts_rank), then id.
  // Tip: put the query in the FROM list, FROM tasks, websearch_to_tsquery('english', $2) AS query,
  // so you can use it twice, in WHERE and in ORDER BY.
  words: null,
};

/** Stops with a clear message while a TODO(search) is still empty. @param {string} name @param {string} step */
function written(name, step) {
  if (!SEARCH_SQL[name]) throw new Error(`TODO(search): SEARCH_SQL.${name} is not written yet (src/repositories/search.js, README step ${step})`);
  return SEARCH_SQL[name];
}

/**
 * A LIKE pattern that finds the text anywhere in a title. In a pattern, % means "any text" and _ "any
 * one character", so a % or _ that the person typed is escaped with a backslash, and is matched as itself.
 * @param {string} text
 */
export function containsPattern(text) {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * @param {number} ownerId @param {string} text
 * @returns {Promise<import('../shapes/task-model.js').Task[]>}
 */
export async function searchPlain(ownerId, text) {
  const result = await query(SEARCH_SQL.plain, [ownerId, containsPattern(text)]);
  return result.rows.map(fromTaskRow);
}

/**
 * @param {number} ownerId @param {string} text @param {number} threshold  from 0 to 1
 * @returns {Promise<import('../shapes/task-model.js').Task[]>}
 */
export async function searchTypo(ownerId, text, threshold) {
  const sql = written('typo', 5);
  // The threshold is a setting of the database connection. set_config(..., true) keeps it to this
  // transaction, so it never stays on a pooled connection for the next request. (SET LOCAL does the
  // same, but it cannot take a $1.)
  return inTransaction(async (run) => {
    await run("SELECT set_config('pg_trgm.word_similarity_threshold', $1, true)", [String(threshold)]);
    const result = await run(sql, [ownerId, text]);
    return result.rows.map(fromTaskRow);
  });
}

/**
 * @param {number} ownerId @param {string} text
 * @returns {Promise<import('../shapes/task-model.js').Task[]>}
 */
export async function searchWords(ownerId, text) {
  const result = await query(written('words', 6), [ownerId, text]);
  return result.rows.map(fromTaskRow);
}
