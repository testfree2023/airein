/**
 * test-review-report-stop-gate.js — review-report-stop-gate hook 契约测试
 *
 * Stop hook 含 IO，测静态接线 + runtime：marker 在 → exit 2；无 marker → 0；
 * marker 过期（30min TTL）→ 放行。AIREIN_GATE_TEST_ROOT 隔离。
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { describe, assertOk, assertEqual, printSummary } = require('./helpers');

const ROOT = path.resolve(__dirname, '..');
const HOOK = path.join(ROOT, 'scripts', 'hooks', 'review-report-stop-gate.js');

describe('review-report-stop-gate static contract', () => {
  const src = fs.readFileSync(HOOK, 'utf8');
  assertOk(
    /require\('\.\.\/lib\/review-report-gate'\)/.test(src),
    'requires lib ../lib/review-report-gate'
  );
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assertOk(!/console\.log/.test(codeOnly), 'no console.log in hook logic');
});

describe('stop gate runtime (isolated temp project)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'airein-rsg-'));

  function runHook(payload) {
    const r = spawnSync('node', [HOOK], {
      input: JSON.stringify(payload),
      encoding: 'utf8',
      windowsHide: true,
      timeout: 20000,
      env: { ...process.env, AIREIN_GATE_TEST_ROOT: tmp },
    });
    return { status: r.status, stderr: r.stderr || '' };
  }

  function writeMarker(ts) {
    fs.mkdirSync(path.join(tmp, '.airein'), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, '.airein', 'review-pending.json'),
      JSON.stringify({ ts, subject: 'test' })
    );
  }

  // 无 marker → 放行
  assertEqual(runHook({}).status, 0, 'no marker → stop allowed');

  // 新鲜 marker → 阻断
  writeMarker(Date.now() - 60 * 1000);
  const blocked = runHook({});
  assertEqual(blocked.status, 2, 'fresh marker → stop blocked');
  assertOk(/review/i.test(blocked.stderr), 'block reason mentions review');

  // 过期 marker（31min）→ 放行
  writeMarker(Date.now() - 31 * 60 * 1000);
  assertEqual(runHook({}).status, 0, 'stale marker → stop allowed (TTL)');

  // 畸形 marker → 放行（fail-open）
  fs.writeFileSync(path.join(tmp, '.airein', 'review-pending.json'), 'not json');
  assertEqual(runHook({}).status, 0, 'malformed marker → stop allowed');

  fs.rmSync(tmp, { recursive: true, force: true });
});

printSummary();
