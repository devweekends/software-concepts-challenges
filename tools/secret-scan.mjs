// tools/secret-scan.mjs (provided in challenge 10)
// The secret check of the whole repository. tools/secret-check.mjs (challenge 0) looks only at what is
// staged for one commit; this looks at every file Git tracks, as a reviewer of your repository would:
//   node tools/secret-scan.mjs
// It fails when a .env file is tracked, or when a tracked file holds something that looks like a secret:
//   - a practice API key (pk_practice_ and 24 letters or digits, the shape of challenge 0),
//   - a session cookie (sid= and the 43 characters of a session token, challenge 5),
//   - a line that sets PRACTICE_API_KEY, PRACTICE_WEBHOOK_SECRET or POSTGRES_PASSWORD to a value,
//   - the value itself of PRACTICE_API_KEY or PRACTICE_WEBHOOK_SECRET from your own .env, anywhere.
//     (Not POSTGRES_PASSWORD: a short everyday word such as "password" would match ordinary text.)
// The example values of .env.example are public, so they never count. It prints the file and the line,
// never the value.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

export const SECRET_NAMES = ['PRACTICE_API_KEY', 'PRACTICE_WEBHOOK_SECRET', 'POSTGRES_PASSWORD'];
const ENV_FILE = /(^|\/)\.env(\.[^/]+)?$/;
const KEY = /pk_practice_[a-z0-9]{24}/g;
const SESSION = /\bsid=[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g;
// A whole line that sets one of them, as in a .env file or a shell: NAME=value (export NAME=value, - NAME=value).
const SETTING = new RegExp(`^\\s*(?:export\\s+|-\\s+)?(${SECRET_NAMES.join('|')})=["']?([A-Za-z0-9_\\-.+/]{8,})["']?\\s*$`, 'g');

/**
 * @param {{ path: string, content: string }[]} files  the tracked files
 * @param {{ examples?: string[], own?: Record<string, string> }} [values]
 *   examples: the public example values (from .env.example); own: your own secret values, by name (from .env)
 * @returns {{ path: string, line: number, what: string }[]} one item per problem, never the value
 */
export function scanFiles(files, { examples = [], own = {} } = {}) {
  const isExample = (value) => examples.includes(value);
  const ownValues = Object.entries(own).filter(([, value]) => value && value.length >= 8 && !isExample(value));
  const problems = [];
  for (const { path, content } of files) {
    if (path === '.env.example' || path.endsWith('/.env.example')) continue;
    if (ENV_FILE.test(path)) { problems.push({ path, line: 0, what: 'a .env file is tracked by Git' }); continue; }
    if (content.includes('\0')) continue; // a binary file
    content.split(/\r?\n/).forEach((text, index) => {
      const found = new Set();
      for (const match of text.matchAll(KEY)) if (!isExample(match[0])) found.add('looks like a practice API key');
      for (const match of text.matchAll(SESSION)) if (!isExample(match[0].slice(4))) found.add('looks like a session cookie (sid=...)');
      for (const match of text.matchAll(SETTING)) if (!isExample(match[2])) found.add(`sets ${match[1]} to a value`);
      for (const [name, value] of ownValues) if (text.includes(value)) found.add(`holds the value of ${name} from your .env`);
      for (const what of found) problems.push({ path, line: index + 1, what });
    });
  }
  return problems;
}

/** The values of a .env-style file, by name. Missing file: {}. @param {string} file */
export function envValues(file) {
  if (!existsSync(file)) return {};
  return parseEnv(readFileSync(file, 'utf8'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let names;
  try {
    names = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);
  } catch {
    console.log('FAIL secret-scan: git ls-files did not run. Run this from the project folder, inside your Git repository.');
    process.exit(1);
  }
  // A tracked file that was deleted from the folder but not from Git is still checked, from Git's copy.
  const files = names.map((path) => ({
    path,
    content: existsSync(path) ? readFileSync(path, 'latin1') : execFileSync('git', ['show', `:${path}`], { encoding: 'latin1' }),
  }));
  const example = envValues('.env.example');
  const OWN_VALUES = ['PRACTICE_API_KEY', 'PRACTICE_WEBHOOK_SECRET'];
  const own = Object.fromEntries(Object.entries(envValues('.env')).filter(([name]) => OWN_VALUES.includes(name)));
  const problems = scanFiles(files, { examples: Object.values(example), own });
  if (problems.length === 0) {
    console.log(`PASS secret-scan: ${files.length} tracked files, no secret found`);
  } else {
    for (const { path, line, what } of problems) console.log(`FAIL ${line ? `${path}:${line}` : path}: ${what}`);
    console.log(`RESULT: ${problems.length} problem(s). Take the secret out of the file (a .env file: git rm --cached <file>), commit, and change the secret: the old commits still hold it.`);
  }
  process.exitCode = problems.length === 0 ? 0 : 1;
}
