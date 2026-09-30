/**
 * test-alicr-review.js — alicr-review 入口脚本契约测试
 *
 * 入口含 IO（spawn/exit），不走纯函数单测；本套验证：
 *   - 与 alicr-adapter 的接线（renamed、无 stale ocr require）
 *   - AIREIN_ALICR_DISABLE 强制回退路径的 stdout 标记 + exit 3
 *   - 文档接线无 stale ocr-review 引用
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const {
  describe, assertEqual, assertOk, printSummary, projectRoot,
} = require('./helpers');

const ENTRY = path.join(projectRoot(), 'scripts', 'alicr-review.js');

describe('entry script static contract', () => {
  const src = fs.readFileSync(ENTRY, 'utf8');
  assertOk(
    /require\('\.\/lib\/alicr-adapter'\)/.test(src),
    'requires renamed lib ./lib/alicr-adapter'
  );
  assertOk(!/ocr-adapter|buildOcrEnv/.test(src), 'no stale ocr identifiers in entry');
  assertOk(/AIREIN_ALICR_DISABLE/.test(src), 'disable switch is AIREIN_ALICR_DISABLE');
});

describe('entry script runtime: forced fallback', () => {
  // AIREIN_ALICR_DISABLE=1 → 不探测、不 spawn，直接回退标记
  const r = spawnSync('node', [ENTRY], {
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, AIREIN_ALICR_DISABLE: '1' },
    timeout: 15000,
  });
  const stdoutLine = (r.stdout || '').split('\n').find((l) => l.trim().startsWith('{'));
  assertEqual(r.status, 3, 'forced disable → exit 3 fallback marker');
  let parsed = null;
  try { parsed = JSON.parse(stdoutLine); } catch (e) { /* asserted below */ }
  assertOk(parsed, 'stdout prints one JSON marker line');
  assertEqual(parsed && parsed.engine, 'tech-lead', 'marker engine is tech-lead');
  assertOk(
    parsed && typeof parsed.reason === 'string' && parsed.reason.length > 0,
    'marker carries reason'
  );
});

describe('entry script runtime: banner-first when alicr active', () => {
  // alicr 可用时（本机已装；CI 无 alicr 则跳过本组）——第一条 stdout 输出
  // 必须是引擎身份提示，用户要求「命令启动第一句给出提示」
  const { resolveReviewEngine } = require(path.join(projectRoot(), 'scripts', 'lib', 'alicr-adapter'));
  const available = resolveReviewEngine().engine === 'alicr';
  if (!available) {
    console.log('  (skipped: alicr CLI not installed on this machine)');
  } else {
    // --version 让 ocr 快速退出，不打 LLM；首行必须是引擎提示
    const r = spawnSync('node', [ENTRY, '--version'], {
      encoding: 'utf8', windowsHide: true, timeout: 30000,
    });
    const firstLine = (r.stdout || '').split('\n')[0] || '';
    assertOk(
      firstLine.includes('Alibaba open-code-review') && firstLine.startsWith('[alicr-review]'),
      'first stdout line announces Alibaba open-code-review engine'
    );
    assertOk(
      /v\d+\.\d+\.\d+/.test(firstLine),
      'banner carries detected version'
    );
  }
});

describe('docs wiring has no stale ocr-review references', () => {
  const targets = [
    path.join(projectRoot(), 'agents', 'tech-lead.md'),
    path.join(projectRoot(), 'commands', 'code-review.md'),
    path.join(projectRoot(), 'scripts', 'update', 'sync-airein.sh'),
  ];
  for (const t of targets) {
    const src = fs.readFileSync(t, 'utf8');
    assertOk(
      !/ocr-review\.js|ocr-adapter/.test(src),
      `${path.relative(projectRoot(), t)} references renamed entry (alicr-review.js)`
    );
  }
});

printSummary();
