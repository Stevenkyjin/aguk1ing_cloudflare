import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('recovery commands read the control key from the operator environment', async () => {
  const runbook = await readFile(new URL('../RESTORATION_WORKBOOK_20261104.md', import.meta.url), 'utf8');
  const headers = [...runbook.matchAll(/x-control-key:\s*([^"\r\n]+)/gi)];
  assert.ok(headers.length > 0);
  for (const [, value] of headers) {
    assert.ok(value === '$env:CONTROL_SECRET', 'use the PowerShell environment variable for control requests');
  }
});
