/**
 * test-bash-timeout-hook.js — bash-timeout-hook 入口契约测试
 *
 * 入口含 IO（stdin/exit），只测静态接线与关键行为片段：
 *   - requires renamed lib
 *   - 无 console.log（stdout 留给协议）
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { describe, assertOk, assertEqual, printSummary } = require('./helpers');

const HOOK = path.join(projectRootSafe(), 'scripts', 'hooks', 'bash-timeout-hook.js');

function projectRootSafe() {
  return path.resolve(__dirname, '..');
}

describe('bash-timeout-hook static contract', () => {
  const src = fs.readFileSync(HOOK, 'utf8');
  assertOk(
    /require\('\.\.\/lib\/bash-timeout-guard'\)/.test(src),
    'requires lib ../lib/bash-timeout-guard'
  );
  const codeOnly = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assertOk(
    !/console\.log/.test(codeOnly),
    'no console.log in hook logic (stdout reserved for protocol)'
  );
  assertOk(
    /run_in_background/.test(codeOnly),
    'background calls are exempted (review LOW finding)'
  );
  assertOk(
    /Number\.isFinite/.test(codeOnly),
    'timeout normalized via Number.isFinite (string/NaN handling)'
  );
});

describe('bash-timeout-hook runtime: block/allow matrix', () => {
  function runHook(payload) {
    const r = spawnSync('node', [HOOK], {
      input: JSON.stringify(payload),
      encoding: 'utf8',
      windowsHide: true,
      timeout: 15000,
    });
    return { status: r.status, stderr: r.stderr || '' };
  }

  const ENGINE_CMD = { command: 'node ~/.airein/scripts/alicr-review.js' };

  assertEqual(runHook({ tool_input: { ...ENGINE_CMD } }).status, 2,
    'engine call without timeout → exit 2 (block)');
  assertEqual(runHook({ tool_input: { ...ENGINE_CMD, run_in_background: true } }).status, 0,
    'engine call in background → exit 0 (background has no 2min limit)');
  assertEqual(runHook({ tool_input: { ...ENGINE_CMD, timeout: '600000' } }).status, 0,
    'numeric string timeout is accepted');
  assertEqual(runHook({ tool_input: { ...ENGINE_CMD, timeout: 'abc' } }).status, 2,
    'garbage timeout string → still blocked');
  assertEqual(runHook({ tool_input: { ...ENGINE_CMD, timeout: NaN } }).status, 2,
    'NaN timeout → still blocked');
  assertEqual(runHook({ tool_input: { command: 'git diff scripts/alicr-review.js' } }).status, 0,
    'read-only mention → exit 0 (no false positive)');
  assertEqual(runHook({ tool_input: { command: 'node test/test-alicr-review.js' } }).status, 0,
    'unit test invocation → exit 0 (no false positive)');
});

printSummary();
