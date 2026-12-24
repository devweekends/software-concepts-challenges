// tools/check-demo.mjs (provided in challenge 10)
// Reads your demo script and says whether it covers the seven checklist items in five minutes or less.
//   node tools/check-demo.mjs                 the script, then the recording link in DEMO.md
//   node tools/check-demo.mjs --script-only   the script only (tools/check.mjs runs it this way)
// The files are in challenges/challenge-10-capstone/part-4-demo/. The check reads the table of
// DEMO-SCRIPT.md: one row per checklist item, numbered 1 to 7, with what you show and its time (m:ss).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const FOLDER = 'challenges/challenge-10-capstone/part-4-demo';
export const LIMIT_SECONDS = 5 * 60;

/** The seven items of the demo checklist (chapter 10.1), by their number in the table. */
export const ITEMS = {
  1: 'one task traced from the form to the database and back, each shape named',
  2: 'the worker stopped mid-task and resumed, with one charge',
  3: 'a test run against the fake model API',
  4: 'sign-in with the local identity provider, and what each of the three tokens proves',
  5: 'a misspelled search that still finds the task',
  6: 'the planted fault, found from evidence',
  7: 'your answer to the mentor\'s question',
};

const PLACEHOLDER = /<[^>]*>/;

/** "1:05" as 65 seconds, or null when it is not m:ss. @param {string} text */
export function seconds(text) {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(text.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** "65" seconds as "1:05". @param {number} total */
export const minutes = (total) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;

/**
 * Checks the text of DEMO-SCRIPT.md. Returns one line per item and the total.
 * @param {string} text
 * @returns {{ lines: { ok: boolean, text: string }[], total: number, ok: boolean }}
 */
export function checkScript(text) {
  const rows = new Map();
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split('|').map((cell) => cell.trim());
    // A table row is | n | item | what you show | time |: five cells around the four columns.
    if (cells.length < 6 || !/^[1-7]$/.test(cells[1])) continue;
    rows.set(Number(cells[1]), { show: cells[3], time: cells[4] });
  }
  const lines = [];
  let total = 0;
  let timed = 0;
  for (const [number, item] of Object.entries(ITEMS)) {
    const row = rows.get(Number(number));
    if (!row) { lines.push({ ok: false, text: `item ${number} (${item}) has no row in the table. Put the row back.` }); continue; }
    const time = seconds(row.time);
    if (row.show === '' || PLACEHOLDER.test(row.show)) lines.push({ ok: false, text: `item ${number} (${item}): write what you will show and say, in place of the text in angle brackets` });
    else if (time === null) lines.push({ ok: false, text: `item ${number} (${item}): its time "${row.time}" is not minutes and seconds, such as 0:40` });
    else if (time === 0) lines.push({ ok: false, text: `item ${number} (${item}): its time is 0:00. Every item needs some time on screen` });
    else lines.push({ ok: true, text: `item ${number} (${item}), ${minutes(time)}` });
    if (time !== null) { total += time; timed++; }
  }
  // The total is checked once every item has a time.
  if (timed < Object.keys(ITEMS).length) { /* the lines above say which times are missing */ }
  else if (total > LIMIT_SECONDS) lines.push({ ok: false, text: `the times add up to ${minutes(total)}, over the limit of ${minutes(LIMIT_SECONDS)}. Cut the longest items` });
  else lines.push({ ok: true, text: `the times add up to ${minutes(total)}, within ${minutes(LIMIT_SECONDS)}` });
  return { lines, total, ok: lines.every((line) => line.ok) };
}

/**
 * Checks the text of DEMO.md: exactly one http(s) link, the recording.
 * @param {string} text
 * @returns {{ ok: boolean, text: string }}
 */
export function checkLink(text) {
  const links = [...new Set(text.match(/https?:\/\/[^\s<>()[\]"']+/g) ?? [])];
  if (links.length === 0) return { ok: false, text: 'DEMO.md has no http(s) link. Paste the link of your recording' };
  if (links.length > 1) return { ok: false, text: `DEMO.md has ${links.length} links. Keep only the link of your recording` };
  return { ok: true, text: 'DEMO.md holds one link (the recording)' };
}

/** A text file as a string, whether it was saved as UTF-8 or UTF-16 (PowerShell 5.1's > writes UTF-16). */
function readText(path) {
  const bytes = readFileSync(path);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let script;
  try { script = readText(`${FOLDER}/DEMO-SCRIPT.md`); } catch {
    console.log(`FAIL ${FOLDER}/DEMO-SCRIPT.md is missing. Run this from the project folder, after node tools/start-challenge.mjs 10.`);
    process.exit(1);
  }
  const result = checkScript(script);
  for (const line of result.lines) console.log(`${line.ok ? 'PASS' : 'FAIL'} ${line.text}`);
  let ok = result.ok;
  if (!process.argv.includes('--script-only')) {
    let link;
    try { link = checkLink(readText(`${FOLDER}/DEMO.md`)); } catch { link = { ok: false, text: `${FOLDER}/DEMO.md is missing` }; }
    console.log(`${link.ok ? 'PASS' : 'FAIL'} ${link.text}`);
    ok = ok && link.ok;
  }
  console.log(ok ? 'RESULT: the demo script covers the seven items in five minutes or less' : 'RESULT: the demo script is not ready. Read the FAIL lines.');
  process.exitCode = ok ? 0 : 1;
}
