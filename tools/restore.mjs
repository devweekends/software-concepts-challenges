// tools/restore.mjs
// Rebuilds Errand as it is at the end of a challenge, so you can start the next one.
//   node tools/restore.mjs 0    the end of challenge 0: .env, .gitignore, the hook, Docker, migration 001
//   node tools/restore.mjs 1    the end of challenge 1: everything in 0, plus priority through every layer
//   node tools/restore.mjs 2    the end of challenge 2: everything in 1, plus the logs and the warm-up fix
//   node tools/restore.mjs 3    the end of challenge 3: everything in 2, plus the fake model API and its tests
//   node tools/restore.mjs 4    the end of challenge 4: everything in 3, plus Generate in the background and the webhook
//   node tools/restore.mjs 5    the end of challenge 5: everything in 4, plus sign-in, sessions, owner checks and the limit
//   node tools/restore.mjs 6    the end of challenge 6: everything in 5, plus "Sign in with" the local provider
//   node tools/restore.mjs 7    the end of challenge 7: everything in 6, plus the worker, its stop, its lock and the kill test
//   node tools/restore.mjs 8    the end of challenge 8: everything in 7, plus usage behind its own context and contract
//   node tools/restore.mjs 9    the end of challenge 9: everything in 8, plus search: trigram index, typos, full text
//   node tools/restore.mjs 10   the end of challenge 10: everything in 9, plus the example feature, shared task lists
// Read the answers after you have tried the challenge yourself. If you use a restore, say so.
//
// The answers are in restore/challenge-<n>/, laid out like the project, each file with .answer added to its
// name so that no test runner runs it. A restore to n copies the answers of challenges 1 to n, in that order,
// without the .answer ending. Files that a restore replaces are copied to
// restore-backup/<time>/ first. Your results.md files and your fault write-ups are never touched.
// Restore 10 is the one exception: it also puts the example's PLAN.md and DEMO-SCRIPT.md in place,
// so that you can read a finished example. Yours are saved in restore-backup/<time>/ first.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const LAST = 10;
const WHAT = {
  0: 'end of challenge 0: .env, .gitignore, the hook, Docker, migration 001',
  1: 'end of challenge 1: the above, plus priority through every layer',
  2: 'end of challenge 2: the above, plus structured logs and the warm-up 1 fix',
  3: 'end of challenge 3: the above, plus the fake model API and tests that use it',
  4: 'end of challenge 4: the above, plus Generate in the background, the webhook and retries',
  5: 'end of challenge 5: the above, plus sign-up, sign-in, sessions, owner checks and the daily credit limit',
  6: 'end of challenge 6: the above, plus "Sign in with" the local provider: state, nonce, PKCE and token refresh',
  7: 'end of challenge 7: the above, plus the worker: claim, four checks, lease, checkpoints, stop, lock file and the kill test',
  8: 'end of challenge 8: the above, plus usage in its own context (src/usage/), the v1 contract, the translating layer and the contract tests',
  9: 'end of challenge 9: the above, plus search on your tasks: a trigram index for ILIKE, a typo search with a threshold, and full-text search with ranking',
  10: 'end of challenge 10: the above, plus an example feature, shared task lists (permissions, a contract, search), its plan, tests and demo script. Copying it is not the capstone',
};

const target = process.argv[2];
if (target === '--list' || target === undefined) {
  for (const [n, what] of Object.entries(WHAT)) console.log(`node tools/restore.mjs ${n}   ${what}`);
  process.exit(target === undefined ? 1 : 0);
}
const last = Number(target);
if (!/^[0-9]+$/.test(target) || last > LAST) {
  console.error(`Unknown challenge "${target}". Use a number from 0 to ${LAST}. See: node tools/restore.mjs --list`);
  process.exit(1);
}
if (!existsSync('docker-compose.yml') || !existsSync('tools/migrate.mjs')) {
  console.error('FAILED: run this from the project folder (the one with docker-compose.yml).');
  process.exit(1);
}

const run = (command, args) => {
  console.log(`> ${[command === process.execPath ? 'node' : command, ...args].join(' ')}`);
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.status !== 0) { console.error(`FAILED: ${command} ${args.join(' ')}`); process.exit(1); }
};

/** Every file under a folder, as paths relative to it. */
function filesIn(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
}

// Check first, so a restore that cannot finish changes nothing.
const answerDirs = [];
for (let n = 1; n <= last; n++) {
  const folder = n === 1 && process.env.ERRAND_SOLUTION_DIR ? process.env.ERRAND_SOLUTION_DIR : `restore/challenge-${n}`;
  if (!existsSync(folder) || filesIn(folder).length === 0) {
    console.error(`FAILED: the answers for challenge ${n} are not in ${folder}.`);
    console.error('Get the newest files from the template (see the README of challenge 2), or ask your mentor.');
    process.exit(1);
  }
  answerDirs.push(folder);
}

// Challenge 0: .env exists, .gitignore lists it, the hook is on, Docker runs, migration 001 is applied.
if (!existsSync('.env')) {
  copyFileSync('.env.example', '.env');
  console.log('made .env from .env.example');
} else {
  console.log('.env already exists, left as it is');
}
const ignore = existsSync('.gitignore') ? readFileSync('.gitignore', 'utf8') : '';
if (!ignore.split('\n').includes('.env')) {
  writeFileSync('.gitignore', `${ignore}${ignore === '' || ignore.endsWith('\n') ? '' : '\n'}.env\n`);
  console.log('added .env to .gitignore');
}
if (existsSync('.git')) run('git', ['config', 'core.hooksPath', '.githooks']);
run('docker', ['compose', 'up', '-d']);
run(process.execPath, ['tools/migrate.mjs']);

// Challenges 1 to n: the answers go over the files you edited, one challenge after another.
if (answerDirs.length > 0) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const saved = new Set();
  for (const folder of answerDirs) {
    for (const stored of filesIn(folder)) {
      const file = stored.replace(/\.answer$/, '');
      if (existsSync(file) && !saved.has(file)) {
        // The .bak ending keeps node --test from running a saved test file.
        const backup = join('restore-backup', stamp, `${file}.bak`);
        mkdirSync(dirname(backup), { recursive: true });
        copyFileSync(file, backup);
        saved.add(file);
      }
      mkdirSync(dirname(file), { recursive: true });
      copyFileSync(join(folder, stored), file);
      console.log(`restored ${file}`);
    }
  }
  if (saved.size > 0) console.log(`your own versions are saved in restore-backup/${stamp}/`);
  run(process.execPath, ['tools/migrate.mjs']);
}
// Challenge 6 needs the openid-client package, the provider (a Compose profile) and three settings.
// A restore never edits your .env and never installs anything, so it says what is missing.
if (last >= 6) {
  if (!existsSync('node_modules/openid-client')) console.log('NOTE: the openid-client package is missing. Run: npm install');
  const env = existsSync('.env') ? readFileSync('.env', 'utf8') : '';
  if (!/^OIDC_ISSUER=/m.test(env)) console.log('NOTE: your .env has no OIDC_ lines. Copy the three OIDC_ lines from .env.example into .env.');
  console.log('NOTE: the provider starts only with its profile: docker compose --profile auth up -d');
}
console.log(`restore ${target} done`);
