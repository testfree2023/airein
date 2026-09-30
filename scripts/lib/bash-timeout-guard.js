/**
 * bash-timeout-guard.js — 长任务 Bash 命令识别（纯函数）
 *
 * 背景：alicr review 引擎（ocr CLI）审查大 diff 常超 2 分钟，subagent
 * 默认 Bash 超时会把引擎杀掉并静默回退到手工审查（dogfood 实锤
 * 2026-09-28）。PreToolUse hook 用本 lib 判定命令是否需要超时下限，
 * 命中且调用方未设足超时 → exit 2 阻断，强制重发带 timeout 的调用。
 *
 * 匹配策略（dogfood 二轮 2026-09-28：review HIGH finding 后收紧）：
 * 引擎调用的特征是「执行」目标文件——即路径后紧跟参数/结尾，且该
 * token 是命令位置（前面是路径分隔或空白）。仅作为参数提及（如
 * `node test/test-alicr-review.js`、`git diff scripts/alicr-review.js`）
 * 不是引擎调用，不得误伤。故正则锚定「词首边界 + 文件名」，并用
 * READ_ONLY_PREFIXES 排除只读消费场景。
 *
 * 纯函数约定：无 stdin/stdout/exit 副作用（见 docs/conventions-javascript.md §3）。
 */

'use strict';

/**
 * 长任务特征（正则源）。锚定说明：
 *   - `alicr-review\.js`：前后均须是路径分隔/空白/引号/行边界，
 *     排除 `test-alicr-review.js`（前有连字符接 test- 词）这类文件名内嵌
 *   - `ocr`：命令位置（含 npx ocr@latest、引号包裹、bash -c 内层）
 */
const LONG_TASK_COMMANDS = [
  '(^|[\\s/\'"=\\\\])alicr-review\\.js(?=$|[\\s\'"])', // 执行 airein alicr 引擎入口
  '(^|[\\s/\'"=\\\\])ocr([\\s@]|$)',                   // 执行 Alibaba open-code-review CLI
  '(^|[\\s/\'"=\\\\])open-code-review(?=$|[\\s\'"])',  // npm 全名执行
];

/** 长任务命令的 Bash 超时下限（10 分钟，单位 ms）。 */
const MIN_TIMEOUT_MS = 600000;

/**
 * 只读消费命令：其参数中的 alicr-review.js / ocr 只是文件名提及，
 * 不是执行（dogfood 二轮：`git diff scripts/alicr-review.js` 被误拦）。
 */
const READ_ONLY_PREFIXES = [
  /^(git\s+(diff|log|show|blame|cat-file|grep))\b/i,
  /^(grep|rg|find|ls|cat|less|more|head|tail|sed\s+-n|awk|where(\.exe)?|which|type)\b/i,
  /^(echo|printf)\b/i,
];

/** 判定命令是否为只读消费（提及文件名而非执行引擎）。 */
function isReadOnlyCommand(command) {
  return READ_ONLY_PREFIXES.some((re) => re.test(command));
}

/**
 * 判定一条 Bash 命令是否属于需要长超时的任务。
 *
 * @param {{command?: unknown}} input - 工具调用载荷（PreToolUse stdin 的 tool_input）。
 * @returns {boolean} 命中长任务特征返回 true；输入缺失/类型异常返回 false（fail-open，
 *   hook 层据此放行——识别不了总比误杀普通命令好）。
 */
function needsLongTimeout(input) {
  if (!input || typeof input !== 'object') return false;
  const command = input.command;
  if (typeof command !== 'string' || command.length === 0) return false;
  if (isReadOnlyCommand(command)) return false;
  return LONG_TASK_COMMANDS.some((re) => new RegExp(re).test(command));
}

module.exports = {
  LONG_TASK_COMMANDS,
  MIN_TIMEOUT_MS,
  READ_ONLY_PREFIXES,
  needsLongTimeout,
};
