/**
 * test-review-report-gate.js — review-report-gate 纯函数契约测试
 *
 * 背景：code-review 流程曾出现「引擎跑完但没有产出报告文档」——子代理
 * stdout 用户不可见，结果散失（dogfood 2026-09-28 用户要求：结束前必须
 * 整理报告并输出文档）。本 lib 提供 marker 生命周期 + 报告路径/内容校验。
 */

'use strict';

const {
  REVIEW_REPORT_DIR,
  isReviewDispatch,
  buildMarker,
  isMarkerStale,
  isReviewReportPath,
  hasRequiredReportSections,
} = require('../scripts/lib/review-report-gate');

const { describe, assertEqual, assertOk, printSummary } = require('./helpers');

describe('isReviewDispatch: Task tool + tech-lead mode review', () => {
  assertOk(
    isReviewDispatch({ tool_name: 'Task', tool_input: { subagent_type: 'tech-lead', prompt: 'mode: review — 审查当前 diff' } }),
    'tech-lead + mode: review → true'
  );
  assertOk(
    isReviewDispatch({ tool_name: 'Task', tool_input: { subagent_type: 'tech-lead', prompt: 'mode:review' } }),
    'mode:review without space → true'
  );
  assertEqual(
    isReviewDispatch({ tool_name: 'Task', tool_input: { subagent_type: 'tech-lead', prompt: 'mode: design — 架构' } }),
    false, 'design mode → false'
  );
  assertEqual(
    isReviewDispatch({ tool_name: 'Task', tool_input: { subagent_type: 'product-expert', prompt: 'mode: review' } }),
    false, 'other agent → false'
  );
  assertEqual(
    isReviewDispatch({ tool_name: 'Bash', tool_input: { command: 'echo mode: review' } }),
    false, 'Bash tool → false'
  );
  assertEqual(isReviewDispatch(null), false, 'null → false');
  assertEqual(isReviewDispatch({}), false, 'empty → false');
});

describe('buildMarker: carries timestamp + dispatch context', () => {
  const marker = buildMarker({ ts: 1234567890, subject: '全面 review' });
  assertEqual(marker.ts, 1234567890, 'ts preserved');
  assertEqual(marker.subject, '全面 review', 'subject preserved');
  const auto = buildMarker();
  assertOk(typeof auto.ts === 'number' && auto.ts > 0, 'auto ts');
});

describe('isMarkerStale: expires after 30 minutes', () => {
  const now = 1700000000000;
  assertEqual(isMarkerStale({ ts: now - 31 * 60 * 1000 }, now), true, '31min old → stale');
  assertEqual(isMarkerStale({ ts: now - 29 * 60 * 1000 }, now), false, '29min old → fresh');
  assertEqual(isMarkerStale(null, now), false, 'no marker → not stale (nothing to expire)');
  assertEqual(isMarkerStale({}, now), false, 'missing ts → not stale (fail-open)');
});

describe('isReviewReportPath: docs/reviews/R{YYYYMMDD}-{seq}.md', () => {
  assertOk(isReviewReportPath('docs/reviews/R20260928-1.md'), 'canonical path → true');
  assertOk(isReviewReportPath('F:\\proj\\docs\\reviews\\R20260928-12.md'), 'windows abs path → true');
  assertEqual(isReviewReportPath('docs/reviews/report.md'), false, 'wrong filename pattern → false');
  assertEqual(isReviewReportPath('docs/plans/P001-x/design.md'), false, 'other docs → false');
  assertEqual(isReviewReportPath(''), false, 'empty → false');
  assertEqual(isReviewReportPath(null), false, 'null → false');
});

describe('hasRequiredReportSections: Engine + Findings + Verdict', () => {
  const full = [
    '# Code Review R20260928-1',
    '## Findings',
    '- [LOW] x:1 — y',
    '## Summary',
    '- Engine: alicr v1.12.9',
    '- Verdict: APPROVE',
  ].join('\n');
  assertOk(hasRequiredReportSections(full), 'complete report passes');

  const noEngine = full.replace('- Engine: alicr v1.12.9\n', '');
  assertEqual(hasRequiredReportSections(noEngine), false, 'missing Engine line → fail');

  const noVerdict = full.replace('- Verdict: APPROVE', '');
  assertEqual(hasRequiredReportSections(noVerdict), false, 'missing Verdict line → fail');

  const noFindings = full.replace('## Findings\n- [LOW] x:1 — y\n', '## Findings\n');
  assertEqual(hasRequiredReportSections(noFindings), false, 'empty Findings body → fail');

  assertEqual(hasRequiredReportSections(''), false, 'empty content → fail');
});

describe('REVIEW_REPORT_DIR contract', () => {
  assertOk(
    REVIEW_REPORT_DIR === 'docs/reviews',
    'report dir is docs/reviews'
  );
});

printSummary();
