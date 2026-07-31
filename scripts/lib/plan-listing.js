/**
 * plan-listing — standard plan id / sort / max-active helpers (pure).
 *
 * Standard plan dir/file id: P{NNN}-{slug} (e.g. P010-bug-patrol-spawn).
 * Non-P prefixes are ignored by Dashboard listing and findActivePlan.
 */

'use strict';

const STANDARD_PLAN_ID = /^P(\d{3})-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * @param {string} id
 * @returns {boolean}
 */
function isStandardPlanId(id) {
  if (!id || typeof id !== 'string') return false;
  return STANDARD_PLAN_ID.test(id.trim());
}

/**
 * @param {string} id
 * @returns {number}
 */
function planOrdinal(id) {
  if (!id || typeof id !== 'string') return 0;
  const m = id.trim().match(/^P(\d{3})/i);
  return m ? parseInt(m[1], 10) : 0;
}

/**
 * @param {string[]} ids
 * @returns {string[]}
 */
function sortPlanIdsDesc(ids) {
  return (ids || []).slice().sort(function(a, b) {
    const diff = planOrdinal(b) - planOrdinal(a);
    if (diff !== 0) return diff;
    return String(b).localeCompare(String(a));
  });
}

const ARCHIVED_STATUSES = {
  archived: true,
  completed: true,
  cancelled: true,
  abandoned: true
};

/**
 * @param {string} status
 * @returns {boolean}
 */
function isArchivedPlanStatus(status) {
  if (!status) return false;
  return !!ARCHIVED_STATUSES[String(status).trim().toLowerCase()];
}

/**
 * When maxActivePlans is unset/0/negative → unlimited.
 * When activeCount >= max → block new plan (must archive first).
 *
 * @param {number} activeCount
 * @param {number|null|undefined} maxActivePlans
 * @returns {{ allowed: boolean, max: number, activeCount: number, message?: string }}
 */
function checkMaxActivePlans(activeCount, maxActivePlans) {
  const active = Number(activeCount) || 0;
  const max = Number(maxActivePlans);
  if (!Number.isFinite(max) || max <= 0) {
    return { allowed: true, max: 0, activeCount: active };
  }
  if (active < max) {
    return { allowed: true, max: max, activeCount: active };
  }
  return {
    allowed: false,
    max: max,
    activeCount: active,
    message:
      '活跃计划已达上限 ' + max + '（当前 ' + active + '）。请先归档较早的标准计划（PNNN-*）后再启动新计划。'
  };
}

/**
 * Count plans that are standard + not archived-bucket.
 * @param {Array<{id?: string, status?: string}>} plans
 * @returns {number}
 */
function countActiveStandardPlans(plans) {
  let n = 0;
  (plans || []).forEach(function(p) {
    if (!p || !isStandardPlanId(p.id)) return;
    if (isArchivedPlanStatus(p.status)) return;
    n += 1;
  });
  return n;
}

module.exports = {
  isStandardPlanId,
  planOrdinal,
  sortPlanIdsDesc,
  isArchivedPlanStatus,
  checkMaxActivePlans,
  countActiveStandardPlans,
  STANDARD_PLAN_ID
};
