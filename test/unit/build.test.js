import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..', '..');

test('build produces a self-contained IIFE bundle', () => {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], { cwd: root, stdio: 'pipe' });
  const out = fs.readFileSync(path.join(root, 'dist', 'plugin.js'), 'utf8');
  assert.ok(out.startsWith('/* YMC plugin'), 'bundle keeps the plugin banner');
  assert.ok(out.includes('__YMC_LOADED__'), 'bundle contains the idempotency guard');
  assert.ok(!/^\s*(import|export)\s/m.test(out), 'bundle has no top-level ESM statements');
});
