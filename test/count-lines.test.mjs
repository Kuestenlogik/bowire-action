// Copyright 2026 Küstenlogik
// SPDX-License-Identifier: Apache-2.0

// The scan and perf steps count with grep pipelines under
// `bash -e -o pipefail`, as GitHub runs a step. A grep that matches nothing
// exits 1, so these tests run the very lines from action.yml on inputs with
// and without a match (#3).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const action = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'action.yml'), 'utf8');

function line(prefix) {
  const found = action.split(/\r?\n/).map(l => l.trim()).filter(l => l.startsWith(prefix));
  assert.equal(found.length, 1, `exactly one line starting with ${prefix}`);
  return found[0];
}

function run(script, files, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bowire-action-'));
  try {
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    return execFileSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
      cwd: dir, env: { ...process.env, ...env }, encoding: 'utf8',
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const findings = line('findings=$(');
const regressions = line('regressions=$(');

test('a scan without error-level results counts zero findings', () => {
  const sarif = '{"runs":[{"results":[{"level":"note"},{"level":"warning"}]}]}';
  assert.equal(run(`${findings}\necho "$findings"`, { 'scan.sarif': sarif }), '0');
});

test('error-level results are counted', () => {
  const sarif = '{"runs":[{"results":[{"level":"error"},{"level": "error"},{"level":"note"}]}]}';
  assert.equal(run(`${findings}\necho "$findings"`, { 'scan.sarif': sarif }), '2');
});

test('perf output without a regressions line counts as empty, not a failure', () => {
  assert.equal(run(`${regressions}\necho "[$regressions]"`, {}, { out: 'no summary here' }), '[]');
});

test('the last regressions line is read', () => {
  assert.equal(run(`${regressions}\necho "$regressions"`, {}, { out: 'regressions=1\nregressions=3' }), '3');
});
