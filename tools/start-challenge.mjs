// tools/start-challenge.mjs
// Puts the given files of a challenge in place when you start it:
//   node tools/start-challenge.mjs 3
// Each challenge that needs one has a folder given/ inside one of its parts. Its files are laid out
// like the project and end in .given, so that no test runner runs them before their time.
// This copies each one to its place without the .given ending. A file that is already there is
// left as it is (add --force to replace it; your own version is saved in restore-backup/ first).
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const number = process.argv[2];
const force = process.argv.includes('--force');
if (!/^[0-9]+$/.test(number ?? '')) {
  console.error('Usage: node tools/start-challenge.mjs <challenge number> [--force]');
  process.exit(1);
}
if (!existsSync('docker-compose.yml') || !existsSync('challenges')) {
  console.error('FAILED: run this from the project folder (the one with docker-compose.yml).');
  process.exit(1);
}

const challenge = readdirSync('challenges').find((name) => name.startsWith(`challenge-${number}-`));
if (!challenge) {
  console.error(`FAILED: there is no challenge ${number} in challenges/. Get the newest files from the template first.`);
  process.exit(1);
}
const givenDirs = readdirSync(join('challenges', challenge), { withFileTypes: true })
  .filter((part) => part.isDirectory())
  .map((part) => join('challenges', challenge, part.name, 'given'))
  .filter((dir) => existsSync(dir));
if (givenDirs.length === 0) {
  console.log(`Challenge ${number} has no given files. Nothing to do.`);
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
for (const dir of givenDirs) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  for (const entry of files) {
    const stored = relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/');
    const target = stored.replace(/\.given$/, '');
    if (existsSync(target) && !force) {
      console.log(`kept    ${target} (it is already there)`);
      continue;
    }
    if (existsSync(target)) {
      const backup = join('restore-backup', stamp, `${target}.bak`);
      mkdirSync(dirname(backup), { recursive: true });
      copyFileSync(target, backup);
    }
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(dir, stored), target);
    console.log(`added   ${target}`);
  }
}
console.log(`challenge ${number} is ready`);
