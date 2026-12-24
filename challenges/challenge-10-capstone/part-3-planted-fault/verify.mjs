// Checks challenge 10, part 3. Run it from the project folder:
//   node --test challenges/challenge-10-capstone/part-3-planted-fault/verify.mjs
// It checks the shape of FAULT.md only: every section written, the evidence real output, the minutes a
// number. Whether you found the right cause, your mentor reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** A text file as a string, whether it was saved as UTF-8 or UTF-16 (PowerShell 5.1's > writes UTF-16). */
function readText(name) {
  let bytes;
  try { bytes = readFileSync(new URL(name, import.meta.url)); } catch { return ''; }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

/** The text of one "## " section, without its heading. */
function section(text, heading) {
  const start = text.indexOf(`## ${heading}`);
  if (start < 0) return null;
  const rest = text.slice(start + heading.length + 3);
  const end = rest.indexOf('\n## ');
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}

const fault = readText('FAULT.md');

test('FAULT.md has no line in angle brackets left', () => {
  assert.ok(fault.length > 0, 'FAULT.md is missing from this folder');
  assert.ok(!fault.includes('<write here'), 'FAULT.md still has a <write here> line.');
  assert.ok(!fault.includes('<paste here>'), 'FAULT.md still has a <paste here> line.');
});

for (const heading of ['Symptom', 'Hypothesis', 'Cause', 'Fix']) {
  test(`FAULT.md: ${heading} is written`, () => {
    const text = section(fault, heading);
    assert.ok(text !== null, `FAULT.md has no "## ${heading}" section. Put it back from the template.`);
    assert.ok(!text.includes('<write here'), `"## ${heading}" still has its <write here> line.`);
    // The template's text in angle brackets is not yours, so it does not count.
    const words = text.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean);
    assert.ok(words.length >= 8, `"## ${heading}" is too short to be read: say it in a full sentence or two.`);
  });
}

test('FAULT.md: Evidence holds real output in a code block', () => {
  const text = section(fault, 'Evidence') ?? '';
  const block = (/```[^\n]*\n([\s\S]*?)```/.exec(text)?.[1] ?? '').replace(/<paste here>/g, '');
  assert.ok(block.split('\n').filter((line) => line.trim()).length >= 3, '"## Evidence" needs the commands you ran and their output, at least three lines, in a ``` block.');
});

test('FAULT.md: Minutes is a whole number', () => {
  const text = section(fault, 'Minutes') ?? '';
  assert.match(text, /:\s*\d+\s*$/m, 'write the minutes as a whole number after the colon, such as "Minutes from loading the pack to finding the cause: 35"');
});

test('results.md has no placeholder left', () => {
  const results = readText('results.md');
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
});
