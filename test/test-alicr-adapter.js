/**
 * test-alicr-adapter.js — alicr-adapter 纯函数测试（TDD RED 先行）
 *
 * 命名：内部标识 alicr（避免与光学字符识别 OCR 混淆）；CLI 二进制名 `ocr`
 * 仅出现在 banner fixture 与探测命令里（不可改的外部事实）。
 *
 * 覆盖：
 *   detectAlicr          — 探测 alicr CLI（可注入 runCmd）
 *   parseAlicrVersion    — CLI banner 输出解析
 *   resolveReviewEngine — 引擎路由：alicr 在场 → alicr；缺席/禁用 → tech-lead
 *   buildAlicrEnv        — ANTHROPIC_MODEL 注入优先级 flag > env > 默认；
 *                          ANTHROPIC_BASE_URL/AUTH_TOKEN 原样透传
 */

'use strict';

const path = require('path');
const {
  describe, assertEqual, assertOk, printSummary, projectRoot,
} = require('./helpers');

const {
  detectAlicr,
  parseAlicrVersion,
  resolveReviewEngine,
  buildAlicrEnv,
} = require('../scripts/lib/alicr-adapter');

// ── fixtures：注入式 runCmd（不依赖本机真装 alicr）────────────────
const runCmdOk = () => ({
  status: 0,
  stdout: 'open-code-review v1.12.9 (bccbc15f) windows/amd64\nbuilt at: 2026-09-22T11:06:41Z\n',
});
const runCmdMissing = () => ({ status: 127, stdout: '', stderr: 'command not found: ocr' });
const runCmdFail = () => ({ status: 1, stdout: '', stderr: 'boom' });

describe('parseAlicrVersion', () => {
  assertEqual(
    parseAlicrVersion('open-code-review v1.12.9 (bccbc15f) windows/amd64'),
    '1.12.9',
    'parses semver from official banner'
  );
  assertEqual(
    parseAlicrVersion('open-code-review v2.0.0 (abc) darwin/arm64\nbuilt at: 2026-09-22T11:06:41Z'),
    '2.0.0',
    'parses multiline darwin banner'
  );
  assertEqual(parseAlicrVersion('some garbage output'), null, 'non-banner output → null');
  assertEqual(parseAlicrVersion(''), null, 'empty output → null');
});

describe('detectAlicr', () => {
  const ok = detectAlicr({ runCmd: runCmdOk });
  assertOk(ok.available, 'alicr present (exit 0) → available');
  assertEqual(ok.version, '1.12.9', 'version parsed from banner');

  const missing = detectAlicr({ runCmd: runCmdMissing });
  assertEqual(missing.available, false, 'exit 127 → not available');
  assertEqual(missing.version, null, 'no version when missing');

  const failed = detectAlicr({ runCmd: runCmdFail });
  assertEqual(failed.available, false, 'nonzero exit → not available (fail-closed to fallback)');
});

describe('resolveReviewEngine', () => {
  const withAlicr = resolveReviewEngine({ runCmd: runCmdOk });
  assertEqual(withAlicr.engine, 'alicr', 'alicr installed → engine alicr');
  assertOk(withAlicr.version, 'engine alicr carries version');

  const withoutAlicr = resolveReviewEngine({ runCmd: runCmdMissing });
  assertEqual(withoutAlicr.engine, 'tech-lead', 'alicr absent → engine tech-lead (legacy capability)');
  assertOk(
    withoutAlicr.reason && withoutAlicr.reason.length > 0,
    'fallback carries a reason for stderr diagnostics'
  );

  // 显式禁用开关优先于探测结果
  const disabled = resolveReviewEngine({ runCmd: runCmdOk, enabled: false });
  assertEqual(disabled.engine, 'tech-lead', 'enabled:false forces tech-lead even when alicr present');
});

describe('buildAlicrEnv', () => {
  const base = { ANTHROPIC_BASE_URL: 'http://127.0.0.1:5721', ANTHROPIC_AUTH_TOKEN: 'tok' };

  const byDefault = buildAlicrEnv({ env: base });
  assertOk(byDefault.ANTHROPIC_MODEL, 'model always set (alicr 缺 ANTHROPIC_MODEL 是唯一缺口)');
  assertEqual(
    byDefault.ANTHROPIC_BASE_URL, 'http://127.0.0.1:5721',
    'ANTHROPIC_BASE_URL passthrough'
  );
  assertEqual(byDefault.ANTHROPIC_AUTH_TOKEN, 'tok', 'ANTHROPIC_AUTH_TOKEN passthrough');

  const byFlag = buildAlicrEnv({ env: base, model: 'claude-opus-4-8' });
  assertEqual(byFlag.ANTHROPIC_MODEL, 'claude-opus-4-8', 'explicit flag wins');

  const byEnv = buildAlicrEnv({
    env: { ...base, ANTHROPIC_MODEL: 'claude-haiku-4-5' },
  });
  assertEqual(byEnv.ANTHROPIC_MODEL, 'claude-haiku-4-5', 'existing env wins over default');

  const flagOverEnv = buildAlicrEnv({
    env: { ...base, ANTHROPIC_MODEL: 'claude-haiku-4-5' },
    model: 'claude-sonnet-4-6',
  });
  assertEqual(flagOverEnv.ANTHROPIC_MODEL, 'claude-sonnet-4-6', 'priority: flag > env > default');
});

describe('adapter file contract', () => {
  const fs = require('fs');
  const src = fs.readFileSync(path.join(projectRoot(), 'scripts', 'lib', 'alicr-adapter.js'), 'utf8');
  assertOk(!/console\.log/.test(src), 'lib stays pure — no console.log (adapter prints at entry)');
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assertOk(!/process\.exit/.test(codeOnly), 'lib stays pure — no process.exit call (exit mapping at entry layer)');
  // 命名约定：内部代码不得用 Ocr 标识（CLI 命令名 ocr 与 banner 匹配除外）
  assertOk(!/Ocr[A-Z]/.test(codeOnly), 'no Ocr-prefixed identifiers (naming: alicr, not ocr)');
});

describe('entry script contract', () => {
  const fs = require('fs');
  const entry = fs.readFileSync(path.join(projectRoot(), 'scripts', 'alicr-review.js'), 'utf8');
  assertOk(
    /buildAlicrEnv/.test(entry) && /alicr-adapter/.test(entry),
    'entry requires alicr-adapter lib (renamed, not stale ocr-)'
  );
  assertOk(
    /AIREIN_ALICR_DISABLE/.test(entry),
    'disable switch is AIREIN_ALICR_DISABLE (renamed env var)'
  );
});

printSummary();
