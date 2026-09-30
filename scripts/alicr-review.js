#!/usr/bin/env node
/**
 * alicr-review.js — code review 引擎入口：alicr 优先，tech-lead 回退
 *
 * 命名约定：内部标识用 alicr（见 lib/alicr-adapter.js 头注释）；CLI 二进制
 * 名为 `ocr`（Alibaba open-code-review），spawn 时保留原命令名。
 *
 * 用法（由 tech-lead agent / 调用方执行）:
 *   node scripts/alicr-review.js [--model <id>] [ocr review 参数透传…]
 *
 * 行为:
 *   1. resolveReviewEngine 探测 alicr CLI
 *   2. alicr 可用 → 以 buildAlicrEnv 注入 env 代跑 `ocr review …`，
 *      stdio 直连（交互/彩色输出不截断），exit code 透传
 *   3. alicr 缺席 → stdout 打一行机器可读标记
 *      {"engine":"tech-lead","reason":"…"} 后 exit 3，
 *      调用方（tech-lead mode:review）按既有能力自采 diff 审查
 *
 * env AIREIN_ALICR_DISABLE=1 → 强制回退（排障用）。
 */

'use strict';

const { spawnSync } = require('child_process');
const {
  resolveReviewEngine,
  buildAlicrEnv,
} = require('./lib/alicr-adapter');

const EXIT_FALLBACK = 3;

function main() {
  const argv = process.argv.slice(2);

  // --model <id> 只属于本入口，摘出后余参透传 alicr
  let model = null;
  const passthrough = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--model' && argv[i + 1]) {
      model = argv[i + 1];
      i++;
    } else {
      passthrough.push(argv[i]);
    }
  }
  if (passthrough.length === 0) passthrough.push('review');

  const enabled = process.env.AIREIN_ALICR_DISABLE !== '1';
  const resolved = resolveReviewEngine({ enabled });

  if (resolved.engine !== 'alicr') {
    process.stdout.write(
      JSON.stringify({ engine: 'tech-lead', reason: resolved.reason || 'alicr unavailable' }) + '\n'
    );
    process.stderr.write(`[alicr-review] fallback → tech-lead (${resolved.reason || 'disabled'})\n`);
    process.exit(EXIT_FALLBACK);
  }

  const versionSuffix = resolved.version ? ` v${resolved.version}` : '';
  process.stdout.write(
    `[alicr-review] 使用 Alibaba open-code-review${versionSuffix} 进行代码审查（引擎：alicr；回退开关 AIREIN_ALICR_DISABLE=1）\n`
  );

  const env = buildAlicrEnv({ env: process.env, model });
  const result = spawnSync('ocr', passthrough, {
    stdio: 'inherit',
    env,
    windowsHide: false,
    shell: process.platform === 'win32',
  });

  if (result.error) {
    // alicr 探测通过但 spawn 失败（如 PATH 竞态）→ 回退而非崩溃
    process.stdout.write(
      JSON.stringify({ engine: 'tech-lead', reason: `alicr spawn failed: ${result.error.message}` }) + '\n'
    );
    process.stderr.write(`[alicr-review] alicr spawn failed → tech-lead fallback\n`);
    process.exit(EXIT_FALLBACK);
  }
  process.exit(result.status === null ? 1 : result.status);
}

main();
