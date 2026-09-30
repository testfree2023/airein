#!/usr/bin/env node
/**
 * PreToolUse Hook: Bash Timeout Guard
 *
 * 拦截长任务 Bash 命令（alicr review 等）。调用方（模型/subagent）未设
 * ≥10min 超时 → exit 2 阻断并提示正确写法。背景：subagent 默认 2min
 * 超时会杀掉 ocr 审查引擎导致静默回退（见 lib/bash-timeout-guard.js 头注）。
 *
 * 判定逻辑在 lib（纯函数）；本文件只做 stdin → lib → exit 映射。
 *
 * 豁免（dogfood 二轮 review）：
 *   - run_in_background: true —— 后台任务无前台 2min 默认超时约束
 *   - timeout 为数字字符串（如 "600000"）→ Number 归一后判定
 *
 * Exit code 2 = block（stderr 提示重发带 timeout 的调用）
 * Exit code 0 = allow
 */

'use strict';

const {
  MIN_TIMEOUT_MS,
  needsLongTimeout,
} = require('../lib/bash-timeout-guard');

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
  let input = null;
  try {
    input = JSON.parse(data);
  } catch {
    process.exit(0); // 解析失败 fail-open
  }

  const toolInput = input && input.tool_input;
  if (!needsLongTimeout(toolInput)) process.exit(0);

  // 后台任务不受前台默认超时约束，直接放行
  if (toolInput && toolInput.run_in_background === true) process.exit(0);

  // 数字字符串归一（调用方可能以字符串形式传 timeout）
  const rawTimeout = toolInput && toolInput.timeout;
  const timeout = typeof rawTimeout === 'string'
    ? Number(rawTimeout)
    : rawTimeout;

  if (typeof timeout === 'number' && Number.isFinite(timeout) && timeout >= MIN_TIMEOUT_MS) {
    process.exit(0);
  }

  const shown = Number.isFinite(timeout) ? `${timeout}ms` : '未设置或非数值(默认2min)';
  process.stderr.write(
    `[bash-timeout-guard] 长任务命令（alicr/ocr review）需要足够超时：` +
    `当前 timeout=${shown}，低于下限 ${MIN_TIMEOUT_MS}ms（10min）。` +
    `审查引擎跑大 diff 常超 2 分钟，被超时杀掉会静默回退。` +
    `请用 timeout ≥ ${MIN_TIMEOUT_MS}（或 run_in_background）重发该 Bash 调用。\n`
  );
  process.exit(2);
});
