// tools/seed-tasks.mjs (provided in challenge 9)
// Fills the tasks table, so that a search has something to be slow on:
//   node tools/seed-tasks.mjs            adds 200,000 made-up tasks and 4 known ones for a throwaway user
//   node tools/seed-tasks.mjs --remove   deletes that user and its tasks again, and gives the space back
// The throwaway user is search-seed@example.com. Nobody can sign in as it: its password is not a hash.
// Your own tasks are never touched. Running it twice adds nothing the second time.
//
// The titles are made up from word lists, picked by a pseudo-random generator with a fixed seed: every
// run, on every computer, makes the same 200,000 titles in the same order. They are sent to Postgres in
// one INSERT (one round trip), not in 200,000.
import { pathToFileURL } from 'node:url';
import pg from 'pg';

export const SEED_EMAIL = 'search-seed@example.com';
export const SEED_COUNT = 200000;

// The tasks the chapters search for. The made-up titles never contain receive, run, ran or late.
export const KNOWN_TITLES = [
  'please receive the file from Sara',
  'running late, tell the team I am running late',
  'he runs late again',
  'ran late to the dentist',
];

const VERBS = ['Buy', 'Call', 'Book', 'Pay', 'Email', 'Fix', 'Clean', 'Pick up', 'Drop off', 'Order',
  'Cancel', 'Check', 'Plan', 'Print', 'Sign', 'Send', 'Wash', 'Paint', 'Water', 'Sort', 'Pack', 'Return',
  'Renew', 'Collect', 'Visit', 'Text', 'Ask about', 'Update', 'Write', 'Read', 'Post', 'Charge', 'Feed',
  'Walk', 'Cook', 'Bake', 'Mend', 'Share', 'Find', 'Count'];
const THINGS = ['the gas bill', 'the rent', 'the plumber', 'the dentist', 'a birthday cake', 'the car',
  'the garden', 'the kitchen', 'the windows', 'the laundry', 'the tickets', 'the passport', 'the insurance',
  'the bank', 'the library books', 'the vet', 'the flowers', 'the printer', 'the bike', 'the shoes',
  'the meeting notes', 'the invoice', 'the parcel', 'the keys', 'the boiler', 'the fridge', 'the school form',
  'the photos', 'the tax form', 'the guest list', 'the paint', 'the curtains', 'the batteries',
  'the lunch boxes', 'the phone bill', 'the water bill'];
const WHEN = ['', 'today', 'tomorrow', 'on Monday', 'on Tuesday', 'on Wednesday', 'on Thursday', 'on Friday',
  'this week', 'before Friday', 'after work', 'for Sara', 'for Omar', 'for Lina', 'for Bilal', 'for Amina',
  'for the team', 'by noon', 'at 5 pm', 'next month'];

/** A small pseudo-random generator (mulberry32): the same seed always gives the same numbers. */
function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The made-up titles, always the same ones. @param {number} count */
export function madeUpTitles(count = SEED_COUNT) {
  const random = generator(20261224);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const titles = [];
  for (let i = 0; i < count; i++) titles.push([pick(VERBS), pick(THINGS), pick(WHEN)].join(' ').trim());
  return titles;
}

/**
 * Adds the made-up titles, then the known ones, for one owner, in one INSERT.
 * @param {pg.Client} db @param {number} ownerId
 * @returns {Promise<number>} how many tasks were added
 */
export async function seedTasks(db, ownerId) {
  const titles = [...madeUpTitles(), ...KNOWN_TITLES];
  const result = await db.query(
    'INSERT INTO tasks (owner_id, title) SELECT $1, title FROM unnest($2::text[]) AS title',
    [ownerId, titles],
  );
  // Fresh statistics, so the planner knows how big the table is now (EXPLAIN uses them).
  await db.query('ANALYZE tasks');
  return result.rowCount;
}

/** The size of the tasks table, with and without its indexes. @param {pg.Client} db */
async function sizes(db) {
  const { rows } = await db.query(`SELECT count(*)::int AS rows,
    pg_size_pretty(pg_relation_size('tasks')) AS table_size,
    pg_size_pretty(pg_total_relation_size('tasks')) AS total_size FROM tasks`);
  return `${rows[0].rows.toLocaleString('en')} row${rows[0].rows === 1 ? '' : 's'}, ${rows[0].table_size} for the rows, ${rows[0].total_size} with the indexes`;
}

async function main() {
  try { process.loadEnvFile('.env'); } catch { /* no .env file: DATABASE_URL may already be set */ }
  if (!process.env.DATABASE_URL) {
    console.error('FAILED: DATABASE_URL is not set. Make your .env file first: Copy-Item .env.example .env');
    process.exit(1);
  }
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const found = await db.query('SELECT id FROM users WHERE email = $1', [SEED_EMAIL]);
    const ownerId = found.rows[0]?.id;

    if (process.argv.includes('--remove')) {
      if (!ownerId) {
        console.log(`Nothing to remove: there is no ${SEED_EMAIL}.`);
        return;
      }
      const started = performance.now();
      const removed = await db.query('DELETE FROM tasks WHERE owner_id = $1', [ownerId]);
      await db.query('DELETE FROM users WHERE id = $1', [ownerId]);
      // A DELETE only marks the rows as gone. VACUUM FULL writes the table and its indexes again
      // without them, so the space goes back to the disk. It locks the table while it runs.
      await db.query('VACUUM (FULL, ANALYZE) tasks');
      console.log(`Removed ${removed.rowCount.toLocaleString('en')} tasks and ${SEED_EMAIL} in ${((performance.now() - started) / 1000).toFixed(1)} s.`);
      console.log(`The tasks table now: ${await sizes(db)}.`);
      return;
    }

    if (ownerId) {
      const { rows } = await db.query('SELECT count(*)::int AS n FROM tasks WHERE owner_id = $1', [ownerId]);
      console.log(`Already seeded: ${SEED_EMAIL} has ${rows[0].n.toLocaleString('en')} tasks. Nothing added.`);
      console.log(`The tasks table: ${await sizes(db)}.`);
      return;
    }
    const started = performance.now();
    // The user and its tasks together, in one transaction: if the run stops half way, nothing is kept.
    await db.query('BEGIN');
    const user = await db.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, 'no password: made by tools/seed-tasks.mjs') RETURNING id",
      [SEED_EMAIL],
    );
    const added = await seedTasks(db, user.rows[0].id);
    await db.query('COMMIT');
    console.log(`Added ${added.toLocaleString('en')} tasks for ${SEED_EMAIL} (user ${user.rows[0].id}) in ${((performance.now() - started) / 1000).toFixed(1)} s.`);
    console.log(`The tasks table: ${await sizes(db)}.`);
    console.log('Remove them when you are done: node tools/seed-tasks.mjs --remove');
  } finally {
    await db.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
