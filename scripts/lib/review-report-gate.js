/**
 * review-report-gate.js — code-review 报告落盘门禁（纯函数）
 *
 * 背景：code-review 流程曾出现「引擎跑完但没有产出报告文档」——子代理
 * stdout 用户不可见，结果散失。用户要求（2026-09-28）：code-review 结束前
 * 必须整理报告并输出文档。按 airein 哲学（Prompt 是建议，Hook 是法律），
 * 用 marker + Stop gate 强制：
 *
 *   1. PreToolUse(Task tech-lead mode:review) → 落 marker .airein/review-pending.json
 *   2. 报告落盘 docs/reviews/R{YYYYMMDD}-{seq}.md（须含 Engine/Findings/Verdict）
 *   3. Stop hook：marker 在且无新报告 → exit 2 阻断
 *   4. 报告 Write 时消费 marker（unlink）
 *
 * marker TTL 30 分钟：review 派发后正常 10 分钟内出报告；超时视为流程
 * 死亡（引擎故障/会话崩溃），放行避免永久卡死 Stop。
 *
 * 纯函数约定：无 stdin/stdout/exit 副作用（见 docs/conventions-javascript.md §3）。
 */

'use strict';

/** 报告目录（相对项目根）。 */
const REVIEW_REPORT_DIR = 'docs/reviews';

/** marker 文件名（位于项目 .airein/ 下，运行时状态，不入 git）。 */
const REVIEW_MARKER_FILE = 'review-pending.json';

/** marker 过期时长（30 分钟，单位 ms）。 */
const MARKER_TTL_MS = 30 * 60 * 1000;

/**
 * 判定一次 Task 工具调用是否为 tech-lead 的 review 派发。
 *
 * @param {{tool_name?: unknown, tool_input?: {subagent_type?: unknown, prompt?: unknown}}} input
 * @returns {boolean}
 */
function isReviewDispatch(input) {
  if (!input || typeof input !== 'object') return false;
  if (input.tool_name !== 'Task') return false;
  const ti = input.tool_input;
  if (!ti || typeof ti !== 'object') return false;
  if (ti.subagent_type !== 'tech-lead') return false;
  const prompt = ti.prompt;
  if (typeof prompt !== 'string') return false;
  return /mode\s*:\s*review\b/i.test(prompt);
}

/**
 * 构造 marker 内容。
 * @param {{ts?: number, subject?: string}} [opts]
 * @returns {{ts: number, subject: string}}
 */
function buildMarker(opts) {
  const o = opts || {};
  return {
    ts: typeof o.ts === 'number' && Number.isFinite(o.ts) ? o.ts : Date.now(),
    subject: typeof o.subject === 'string' ? o.subject.slice(0, 200) : 'tech-lead mode:review',
  };
}

/**
 * 判定 marker 是否过期（流程死亡，放行 Stop）。
 * @param {{ts?: number}|null} marker
 * @param {number} [now]
 * @returns {boolean} 无 marker / 无 ts → false（fail-open）
 */
function isMarkerStale(marker, now) {
  if (!marker || typeof marker !== 'object') return false;
  if (typeof marker.ts !== 'number' || !Number.isFinite(marker.ts)) return false;
  const t = typeof now === 'number' ? now : Date.now();
  return (t - marker.ts) > MARKER_TTL_MS;
}

/**
 * 判定路径是否为本门禁认可的 review 报告文档。
 * 形态：<...>/docs/reviews/R{YYYYMMDD}-{seq}.md（seq ≥ 1）。
 * @param {unknown} filePath
 * @returns {boolean}
 */
function isReviewReportPath(filePath) {
  if (typeof filePath !== 'string' || filePath.length === 0) return false;
  const normalized = filePath.replace(/\\/g, '/');
  return /(^|\/)docs\/reviews\/R\d{8}-\d+\.md$/i.test(normalized);
}

/**
 * 校验报告正文含必备章节：Findings（非空）、Engine 行、Verdict 行。
 * @param {unknown} content
 * @returns {boolean}
 */
function hasRequiredReportSections(content) {
  if (typeof content !== 'string' || content.length === 0) return false;
  // Findings 正文非空：## Findings 后第一个非空行不是另一个 # 标题
  const hasFindings = /##\s*Findings[^\n]*\n(?!\s*#)[^\n]*\S/.test(content);
  const hasEngine = /^[-*]\s*Engine\s*:/m.test(content);
  const hasVerdict = /^[-*]\s*Verdict\s*:\s*(APPROVE|REQUEST_CHANGES)\s*$/m.test(content);
  return hasFindings && hasEngine && hasVerdict;
}

module.exports = {
  REVIEW_REPORT_DIR,
  REVIEW_MARKER_FILE,
  MARKER_TTL_MS,
  isReviewDispatch,
  buildMarker,
  isMarkerStale,
  isReviewReportPath,
  hasRequiredReportSections,
};
