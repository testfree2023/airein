/**
 * test-review-dispatch-marker.js — review-dispatch-marker hook 契约测试
 *
 * hook 含 IO（stdin/markers 文件系统），测静态接线 + runtime 生命周期：
 * 派发落 marker / 合规报告消费 marker / 不合规报告不消费。
 * 用 AIREIN_GATE_TEST_ROOT 指向隔离临时目录，不污染真实项目。
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { describe, assertOk, assertEqual, printSummary } = require('./helpers');

const ROOT = path.resolve(__dirname, '..');
const HOOK = path.join(ROOT, 'scripts', 'hooks', 'review-dispatch-marker.js');

describe('review-dispatch-marker static contract', () => {
  const src = fs.readFileSync(HOOK, 'utf8');
  assertOk(
    /require\('\.\.\/lib\/review-report-gate'\)/.test(src),
    'requires lib ../lib/review-report-gate'
  );
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assertOk(!/console\.log/.test(codeOnly), 'no console.log in hook logic');
});

describe('marker lifecycle runtime (isolated temp project)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'airein-rdm-'));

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

  const dispatch = { tool_name: 'Task', tool_input: { subagent_type: 'tech-lead', prompt: 'mode: review — 审查 diff' } };
  const markerPath = path.join(tmp, '.airein', 'review-pending.json');

  const m1 = runHook(dispatch);
  assertEqual(m1.status, 0, 'dispatch passes through');
  assertOk(fs.existsSync(markerPath), 'marker written on dispatch');
  assertOk(JSON.parse(fs.readFileSync(markerPath, 'utf8')).ts > 0, 'marker has ts');

  const reportPath = path.join(tmp, 'docs', 'reviews', 'R20260928-1.md');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  const reportBody = '# Code Review\n## Findings\n- [LOW] x:1 — y\n## Summary\n- Engine: alicr v1.12.9\n- Verdict: APPROVE\n';
  const w1 = runHook({ tool_name: 'Write', tool_input: { file_path: reportPath, content: reportBody } });
  assertEqual(w1.status, 0, 'report write passes through');
  assertEqual(fs.existsSync(markerPath), false, 'marker consumed after conforming report');

  const m2 = runHook(dispatch);
  assertEqual(m2.status, 0, 're-dispatch passes');
  assertOk(fs.existsSync(markerPath), 'marker re-written');
  const badReport = '# no sections';
  const w2 = runHook({ tool_name: 'Write', tool_input: { file_path: path.join(tmp, 'docs', 'reviews', 'R20260928-2.md'), content: badReport } });
  assertEqual(w2.status, 0, 'non-conforming write still passes (advisory)');
  assertOk(fs.existsSync(markerPath), 'non-conforming report does NOT consume marker');

  const irrelevant = runHook({ tool_name: 'Write', tool_input: { file_path: path.join(tmp, 'README.md'), content: 'x' } });
  assertEqual(irrelevant.status, 0, 'irrelevant write passes');
  assertOk(fs.existsSync(markerPath), 'irrelevant write does not consume marker');

  fs.rmSync(tmp, { recursive: true, force: true });
});

printSummary();
