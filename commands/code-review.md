---
description: Dispatch airein tech-lead in review mode on the current uncommitted diff. Use after a task or before claiming done.
---

# /code-review

Thin entry — **do not** paste a second checklist here.

1. Dispatch **`tech-lead`** (`agents/tech-lead.md`) with **`mode: review`**.
2. Prompt only: `mode: review` — examine the current git diff (staged + unstaged). **Do not paste the diff** (agent gathers it). Prefer model **haiku**.
3. Engine routing is automatic: the agent first tries `node <kernel>/scripts/alicr-review.js` (Alibaba open-code-review, internal name `alicr`; its CLI binary is `ocr`) if installed; on fallback marker (exit 3) it reviews the diff itself. `AIREIN_ALICR_DISABLE=1` forces the legacy path. The agent's report must carry an `Engine:` line — subagent stdout (banner) is invisible to the user; the report is the only visible surface.
4. **报告落盘（hook 强制）**：dispatch 即登记 marker；review 结束前必须将报告写入 `docs/reviews/R{YYYYMMDD}-{seq}.md`（含 `## Findings` 非空、`- Engine:`、`- Verdict:` 三要素）。未落盘 → Stop 阻断；报告落盘 marker 自动消费。
5. CRITICAL/HIGH → fix before continuing; MEDIUM/LOW → record and proceed per iron rules / `quality.json`.

Canonical rules: `agents/tech-lead.md` → mode:review；`rules/00-iron-rules.md`.
