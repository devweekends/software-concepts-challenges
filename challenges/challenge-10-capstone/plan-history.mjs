// challenges/challenge-10-capstone/plan-history.mjs
// Used by the verify of parts 1 and 2: does your Git history show the plan and a feature test committed
// before the feature's code? It is a best effort, read from history, and a history can be rewritten:
// it keeps the habit honest, it does not catch anyone.
//   - the plan: the first commit in which PLAN.md has no line in angle brackets left;
//   - the test: the first commit that adds a test file of yours to test/feature/ (not the example);
//   - no commit from the first of the two to the last of them (both included) changes src/;
//   - and (part 2) src/ has changed since then: the feature was built after them.
import { execFileSync } from 'node:child_process';

export const PLAN = 'challenges/challenge-10-capstone/part-1-plan-and-contract/PLAN.md';
export const EXAMPLE = 'test/feature/example.test.js';
export const PLACEHOLDERS = ['<write here', '<module number>'];

/**
 * @param {string} root  the project folder
 * @returns {{ problems: string[], ready: string | null, srcChangedSince: boolean }}
 *   ready: the commit where both the plan and the first feature test are in; srcChangedSince: whether
 *   src/ at HEAD differs from src/ at that commit
 */
export function planHistory(root) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let order;
  try { order = git('rev-list', '--reverse', '--topo-order', 'HEAD').split('\n').filter(Boolean); } catch {
    return { problems: ['git rev-list did not run. Is this folder a Git repository with at least one commit?'], ready: null, srcChangedSince: false };
  }
  const position = new Map(order.map((sha, index) => [sha, index]));
  const plan = git('log', '--reverse', '--format=%H', '--', PLAN).split('\n').filter(Boolean)
    .find((sha) => !PLACEHOLDERS.some((mark) => git('show', `${sha}:${PLAN}`).includes(mark)));
  let test = null;
  let current = null;
  for (const line of git('log', '--reverse', '--diff-filter=A', '--name-only', '--format=@%H', '--', 'test/feature').split('\n')) {
    if (line.startsWith('@')) { current = line.slice(1); continue; }
    if (!test && /\.test\.m?js$/.test(line) && line !== EXAMPLE) test = current;
  }
  const problems = [];
  if (!plan) problems.push('no commit has PLAN.md filled in. Commit it with your first feature test (part 1, step 5).');
  if (!test) problems.push('no commit adds a test file of yours to test/feature/. Commit your tests with the plan (part 1, step 5).');
  if (problems.length > 0) return { problems, ready: null, srcChangedSince: false };
  const first = Math.min(position.get(plan), position.get(test));
  const last = Math.max(position.get(plan), position.get(test));
  const early = order.slice(first, last + 1)
    .filter((sha) => git('show', '--name-only', '--format=', sha).split('\n').some((file) => file.startsWith('src/')))
    .map((sha) => sha.slice(0, 7));
  if (early.length > 0) problems.push(`these commits change src/ before (or with) the plan and the first feature test: ${early.join(', ')}. The plan and the tests come first; the feature code after.`);
  const srcChangedSince = git('diff', '--name-only', order[last], 'HEAD', '--', 'src').split('\n').some(Boolean);
  return { problems, ready: order[last], srcChangedSince };
}
