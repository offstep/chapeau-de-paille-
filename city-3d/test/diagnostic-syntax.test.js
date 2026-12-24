import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const diagnosticFile = fileURLToPath(new URL('../src/diagnostic.js', import.meta.url));

test('diagnostic browser module has valid JavaScript syntax', () => {
  const result = spawnSync(process.execPath, ['--check', diagnosticFile], {
    encoding: 'utf8',
  });

  assert.equal(
    result.status,
    0,
    [result.stdout, result.stderr].filter(Boolean).join('\n') || 'JavaScript syntax check failed',
  );
});
