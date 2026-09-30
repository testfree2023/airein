/**
 * test-bash-timeout-guard.js — bash-timeout-guard 纯函数契约测试
 *
 * 背景：alicr review 引擎跑大 diff 常超 2 分钟，subagent 默认 Bash 超时
 * 把引擎杀掉导致静默回退（dogfood 实锤 2026-09-28）。本 lib 判定哪些
 * 命令需要超时下限，hook 层据此 exit 2 阻断。
 */

'use strict';

const {
  LONG_TASK_COMMANDS,
  MIN_TIMEOUT_MS,
  needsLongTimeout,
} = require('../scripts/lib/bash-timeout-guard');

const { describe, assertEqual, assertOk, printSummary } = require('./helpers');

describe('needsLongTimeout: alicr-review entry', () => {
  assertOk(
    needsLongTimeout({ command: 'node ~/.airein/scripts/alicr-review.js' }),
    'alicr-review.js invocation needs long timeout'
  );
  assertOk(
    needsLongTimeout({ command: 'node %USERPROFILE%\\.airein\\scripts\\alicr-review.js --model x' }),
    'windows-style path alicr-review needs long timeout'
  );
  assertOk(
    needsLongTimeout({ command: 'node scripts/alicr-review.js' }),
    'relative path alicr-review needs long timeout'
  );
});

describe('needsLongTimeout: test files and read-only mentions are NOT long tasks', () => {
  // dogfood-found 2026-09-28：未锚定子串匹配误伤 node test/test-alicr-review.js，
  // 且 git diff 只读展示也被拦——review HIGH finding
  assertEqual(
    needsLongTimeout({ command: 'node test/test-alicr-review.js' }), false,
    'running the unit test is fast — no long timeout'
  );
  assertEqual(
    needsLongTimeout({ command: 'node test/test-bash-timeout-guard.js' }), false,
    'guard test itself must not be blocked (self-reference)'
  );
  assertEqual(
    needsLongTimeout({ command: 'git diff scripts/alicr-review.js' }), false,
    'read-only git diff mentioning the file is not the engine'
  );
  assertEqual(
    needsLongTimeout({ command: 'grep alicr-review.js README.md' }), false,
    'grep mentioning the entry is not the engine'
  );
});

describe('needsLongTimeout: entry file path boundary variants', () => {
  assertOk(
    needsLongTimeout({ command: './alicr-review.js review' }),
    'direct exec ./alicr-review.js needs long timeout'
  );
  assertOk(
    needsLongTimeout({ command: 'bash /tmp/x/alicr-review.js' }),
    'bash-invoked entry needs long timeout'
  );
});

describe('needsLongTimeout: other long-task commands', () => {
  for (const cmd of LONG_TASK_COMMANDS) {
    assertOk(
      typeof cmd === 'string' && cmd.length > 0,
      `LONG_TASK_COMMANDS entry is non-empty string: ${cmd}`
    );
  }
  assertOk(
    needsLongTimeout({ command: 'ocr review --commit HEAD' }),
    'direct ocr invocation needs long timeout'
  );
  assertOk(
    needsLongTimeout({ command: 'npx open-code-review review' }),
    'npm full-name invocation needs long timeout'
  );
  assertOk(
    needsLongTimeout({ command: 'bash -c "ocr review --from main"' }),
    'quoted ocr inside bash -c needs long timeout'
  );
  assertOk(
    needsLongTimeout({ command: 'npx ocr@latest review' }),
    'npx ocr@latest needs long timeout'
  );
});

describe('needsLongTimeout: short commands pass through', () => {
  const ok = [
    'node test/test-adapter.js',
    'git status',
    'git diff --staged',
    'ls -la',
    'echo hello',
    'node scripts/hooks/session-start.js',
    'npm run build',
  ];
  for (const command of ok) {
    assertEqual(
      needsLongTimeout({ command }), false,
      `short command does not need long timeout: ${command}`
    );
  }
});

describe('needsLongTimeout: input validation', () => {
  assertEqual(needsLongTimeout({}), false, 'missing command → false (fail-open)');
  assertEqual(needsLongTimeout({ command: '' }), false, 'empty command → false');
  assertEqual(needsLongTimeout(null), false, 'null input → false');
  assertEqual(
    needsLongTimeout({ command: 123 }), false,
    'non-string command → false'
  );
});

describe('MIN_TIMEOUT_MS contract', () => {
  assertEqual(MIN_TIMEOUT_MS, 600000, 'minimum timeout is 10 minutes');
});

printSummary();
