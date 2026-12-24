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
  // Both sides go through lower(), so the case never matters, whatever the database's settings.
  plain: `SELECT ${COLUMNS} FROM tasks
    WHERE owner_id = $1 AND lower(title) LIKE lower($2)
    ORDER BY id`,
  // Typo: a word in the title is close enough to the text. <% compares the text with the best-matching
  // part of the title (word_similarity) and keeps the row when the score reaches
  // pg_trgm.word_similarity_threshold. The closest titles come first.
  typo: `SELECT ${COLUMNS} FROM tasks
    WHERE owner_id = $1 AND $2 <% title
    ORDER BY word_similarity($2, title) DESC, id`,
  // Words: full-text search. websearch_to_tsquery turns what a person typed into a query of stemmed
  // words, and never fails on odd input. search is the stemmed words of the title (migration 012).
  // The best match comes first: ts_rank counts how often and where the words appear.
  words: `SELECT ${COLUMNS} FROM tasks, websearch_to_tsquery('english', $2) AS query
    WHERE owner_id = $1 AND search @@ query
    ORDER BY ts_rank(search, query) DESC, id`,
};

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
  // The threshold is a setting of the database connection. set_config(..., true) keeps it to this
  // transaction, so it never stays on a pooled connection for the next request. (SET LOCAL does the
  // same, but it cannot take a $1.)
  return inTransaction(async (run) => {
    await run("SELECT set_config('pg_trgm.word_similarity_threshold', $1, true)", [String(threshold)]);
    const result = await run(SEARCH_SQL.typo, [ownerId, text]);
    return result.rows.map(fromTaskRow);
  });
}

/**
 * @param {number} ownerId @param {string} text
 * @returns {Promise<import('../shapes/task-model.js').Task[]>}
 */
export async function searchWords(ownerId, text) {
  const result = await query(SEARCH_SQL.words, [ownerId, text]);
  return result.rows.map(fromTaskRow);
}
