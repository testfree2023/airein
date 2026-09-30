#!/usr/bin/env node
/**
 * PreToolUse Hook: Review Dispatch Marker
 *
 * code-review 报告落盘门禁的上半段：
 *   - Task 派发 tech-lead mode:review → 落 marker .airein/review-pending.json
 *   - Write/Edit docs/reviews/R{YYYYMMDD}-{seq}.md 且内容合规（Engine/
 *     Findings/Verdict）→ 消费（unlink）marker
 *
 * 判定逻辑在 lib/review-report-gate.js（纯函数）；本文件只做
 * stdin → lib → 文件系统副作用 → exit 映射。
 *
 * Exit code 0 = allow（marker hook 永不阻断派发/写入；强制力在 Stop gate）
 */

'use strict';

const fs = require('fs');
const path = require('path');

const {
  REVIEW_MARKER_FILE,
  isReviewDispatch,
  isReviewReportPath,
  hasRequiredReportSections,
  buildMarker,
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
    process.stderr.write(`[review-marker] internal error: ${e.message}\n`);
  }
  process.exit(0);
});

/** 项目根：测试用 AIREIN_GATE_TEST_ROOT 隔离，否则 cwd。 */
function projectRoot() {
  return process.env.AIREIN_GATE_TEST_ROOT || process.cwd();
}

function markerPath(root) {
  return path.join(root, '.airein', REVIEW_MARKER_FILE);
}

function main() {
  let input;
  try {
    input = JSON.parse(data);
  } catch {
    return;
  }

  const root = projectRoot();

  if (isReviewDispatch(input)) {
    const prompt = String((input.tool_input && input.tool_input.prompt) || '');
    fs.mkdirSync(path.join(root, '.airein'), { recursive: true });
    const marker = buildMarker({
      subject: prompt.split('\n')[0].slice(0, 200),
    });
    fs.writeFileSync(markerPath(root), JSON.stringify(marker, null, 2) + '\n');
    process.stderr.write(
      `[review-marker] review 派发已登记：报告必须落盘 docs/reviews/R{YYYYMMDD}-{seq}.md（含 Engine/Findings/Verdict），否则 Stop 会被阻断\n`
    );
    return;
  }

  if (input.tool_name === 'Write' || input.tool_name === 'Edit') {
    const ti = input.tool_input || {};
    const filePath = String(ti.file_path || '');
    if (!isReviewReportPath(filePath)) return;
    const content = typeof ti.content === 'string' ? ti.content : '';
    if (!hasRequiredReportSections(content)) {
      process.stderr.write(
        `[review-marker] ⚠️ ${path.basename(filePath)} 缺少必备章节（## Findings 非空 / - Engine: / - Verdict: APPROVE|REQUEST_CHANGES），marker 不消费\n`
      );
      return;
    }
    const mp = markerPath(root);
    if (fs.existsSync(mp)) fs.unlinkSync(mp);
    process.stderr.write(`[review-marker] review 报告已落盘并登记完成：${path.basename(filePath)}\n`);
  }
}
