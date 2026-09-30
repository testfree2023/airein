#!/usr/bin/env node
/**
 * Stop Hook: Review Report Gate
 *
 * code-review 报告落盘门禁的下半段：Stop（会话宣称完成）时若
 * .airein/review-pending.json 存在且未过期 → exit 2 阻断，强制补齐
 * docs/reviews/R{YYYYMMDD}-{seq}.md 报告（含 Engine/Findings/Verdict）。
 *
 * 判定逻辑在 lib/review-report-gate.js（纯函数）；本文件只做
 * stdin → lib → exit 映射。
 *
 * marker TTL 30 分钟（引擎故障/会话崩溃的流程死亡保险，防永久卡死 Stop）。
 *
 * Exit code 2 = block stop（stderr 提示补报告路径与格式）
 * Exit code 0 = allow stop
 */

'use strict';

const fs = require('fs');
const path = require('path');

const {
  REVIEW_MARKER_FILE,
  MARKER_TTL_MS,
  isMarkerStale,
} = require('../lib/review-report-gate');

const MAX_STDIN = 1024 * 1024;
let data = '';

process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => {
  if (data.length < MAX_STDIN) {
    const remaining = MAX_STDIN - data.length;
    data += c.substring(0, remaining);
  }
});
process.stdin.on('end', () => {
  try {
    main();
  } catch (e) {
    process.stderr.write(`[review-report-gate] internal error: ${e.message}\n`);
    process.exit(0); // 门禁自身故障 fail-open
  }
  process.exit(0);
});

/** 项目根：测试用 AIREIN_GATE_TEST_ROOT 隔离，否则 cwd。 */
function projectRoot() {
  return process.env.AIREIN_GATE_TEST_ROOT || process.cwd();
}

function main() {
  const root = projectRoot();
  const mp = path.join(root, '.airein', REVIEW_MARKER_FILE);
  if (!fs.existsSync(mp)) return;

  let marker;
  try {
    marker = JSON.parse(fs.readFileSync(mp, 'utf8'));
  } catch {
    return; // 畸形 marker fail-open
  }
  if (isMarkerStale(marker)) {
    process.stderr.write(
      `[review-report-gate] marker 超过 ${Math.round(MARKER_TTL_MS / 60000)}min TTL，视为流程死亡，放行\n`
    );
    return;
  }

  const subject = typeof marker.subject === 'string' ? marker.subject : 'tech-lead mode:review';
  process.stderr.write(
    `[review-report-gate] ⛔ code-review 派发（${subject}…）尚未产出报告文档。\n` +
    `code-review 不能没有报告：请将审查结果整理落盘 docs/reviews/R{YYYYMMDD}-{seq}.md，\n` +
    `必须包含：## Findings（非空分级列表）、- Engine: 行、- Verdict: APPROVE|REQUEST_CHANGES。\n` +
    `报告落盘后 marker 自动消费，Stop 放行。\n`
  );
  process.exit(2);
}
