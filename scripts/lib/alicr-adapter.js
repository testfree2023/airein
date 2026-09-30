/**
 * alicr-adapter.js — Alibaba open-code-review 适配层（纯函数）
 *
 * 命名约定：内部标识一律用 **alicr**（AlI + Code Review）；该工具的 CLI
 * 二进制名恰好叫 `ocr`，与光学字符识别（OCR）撞名，为避免误解内部不使用
 * "ocr" 作标识（仅 spawn 命令名与官方 banner 匹配保留原样）。
 *
 * 职责：探测 alicr CLI 是否可用，决定 code review 引擎路由：
 *   alicr 在场 → engine 'alicr'（代跑 `ocr review`，按次注入 ANTHROPIC_MODEL）
 *   alicr 缺席 → engine 'tech-lead'（airein 既有 review 能力，零假设）
 *
 * 分层不变量：本模块是纯函数——不打印、不 process.exit；CLI 探测通过
 * 可注入的 runCmd（默认 spawnSync），副作用只发生在调用方（入口脚本）。
 *
 * 零依赖：child_process 内建。
 */

'use strict';

const { spawnSync } = require('child_process');

// alicr 原生复用 CC 环境变量，唯一缺口是 ANTHROPIC_MODEL（按次注入，
// 不持久化——全局设死会反过来影响 CC 自身会话）。
const DEFAULT_ALICR_MODEL = 'claude-sonnet-4-6';

function defaultRunCmd(cmd) {
  // Windows npm 全局是 .cmd shim，无 shell 时 spawnSync 解析不到
  const result = spawnSync(cmd, ['--version'], {
    encoding: 'utf8',
    windowsHide: true,
    shell: process.platform === 'win32',
    timeout: 8000,
  });
  return {
    status: result.status === null ? 1 : result.status,
    stdout: (result.stdout || '').trim(),
    stderr: (result.stderr || '').trim(),
  };
}

/**
 * 从 `ocr --version` banner 解析 semver（CLI 二进制名，无法改）。
 * banner 形如: `open-code-review v1.12.9 (bccbc15f) windows/amd64`
 * @param {string} stdout
 * @returns {string|null}
 */
function parseAlicrVersion(stdout) {
  if (!stdout || typeof stdout !== 'string') return null;
  const m = stdout.match(/open-code-review\s+v(\d+\.\d+\.\d+)/);
  return m ? m[1] : null;
}

/**
 * 探测 alicr CLI。
 * @param {{ runCmd?: (cmd: string) => { status: number, stdout: string, stderr?: string } }} [opts]
 * @returns {{ available: boolean, version: string|null, stderr?: string }}
 */
function detectAlicr(opts = {}) {
  const runCmd = opts.runCmd || defaultRunCmd;
  try {
    const r = runCmd('ocr');
    if (r.status !== 0) {
      return { available: false, version: null, stderr: r.stderr };
    }
    return { available: true, version: parseAlicrVersion(r.stdout) };
  } catch (e) {
    return { available: false, version: null, stderr: String(e && e.message) };
  }
}

/**
 * 引擎路由：alicr 可用且未被显式禁用 → 'alicr'；否则回退 'tech-lead'。
 * @param {{ runCmd?: Function, enabled?: boolean, env?: object }} [opts]
 *   enabled 默认 true；可被 env AIREIN_CODE_REVIEW_ENGINE=tech-lead 之外的未来
 *   配置接管（本层只吃布尔，配置解析归调用方）。
 * @returns {{ engine: 'alicr'|'tech-lead', version: string|null, reason?: string }}
 */
function resolveReviewEngine(opts = {}) {
  const enabled = opts.enabled !== false;
  if (!enabled) {
    return {
      engine: 'tech-lead',
      version: null,
      reason: 'alicr adapter disabled by caller',
    };
  }
  const det = detectAlicr({ runCmd: opts.runCmd });
  if (det.available) {
    return { engine: 'alicr', version: det.version };
  }
  return {
    engine: 'tech-lead',
    version: null,
    reason: det.stderr
      ? `alicr not available: ${det.stderr}`
      : 'alicr CLI (ocr) not found on PATH',
  };
}

/**
 * 构造 alicr 子进程 env：CC 环境变量原样透传 + ANTHROPIC_MODEL 注入。
 * 优先级：显式 flag > 已有 env > 默认常量（模型变量缺省时 alicr 无法工作）。
 * @param {{ env?: object, model?: string }} [opts]
 * @returns {object} 合并后的 env（浅拷贝，不改入参）
 */
function buildAlicrEnv(opts = {}) {
  const env = { ...(opts.env || {}) };
  if (opts.model) {
    env.ANTHROPIC_MODEL = opts.model;
  } else if (!env.ANTHROPIC_MODEL) {
    env.ANTHROPIC_MODEL = DEFAULT_ALICR_MODEL;
  }
  return env;
}

module.exports = {
  DEFAULT_ALICR_MODEL,
  detectAlicr,
  parseAlicrVersion,
  resolveReviewEngine,
  buildAlicrEnv,
};
