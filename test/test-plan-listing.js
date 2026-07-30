/**
 * Tests for scripts/lib/plan-listing.js
 */
const path = require('path');
const {
  describe, assertOk, assertEqual, assertContains, projectRoot, printSummary
} = require('./helpers');

const lib = require(path.join(projectRoot(), 'scripts', 'lib', 'plan-listing.js'));

describe('plan-listing: isStandardPlanId', suite => {
  suite.test('accepts PNNN-slug', () => {
    assertOk(lib.isStandardPlanId('P010-bug-patrol-spawn'), 'P010');
    assertOk(lib.isStandardPlanId('P001-cross-platform'), 'P001');
  });
  suite.test('rejects non-P and malformed', () => {
    assertEqual(lib.isStandardPlanId('bug-patrol'), false, 'no P');
    assertEqual(lib.isStandardPlanId('p010-x'), false, 'lowercase p');
    assertEqual(lib.isStandardPlanId('P10-x'), false, 'not 3 digits');
    assertEqual(lib.isStandardPlanId('P010'), false, 'no slug');
    assertEqual(lib.isStandardPlanId(''), false, 'empty');
  });
});

describe('plan-listing: planOrdinal + sort', suite => {
  suite.test('extracts ordinal', () => {
    assertEqual(lib.planOrdinal('P010-foo'), 10, '10');
    assertEqual(lib.planOrdinal('P001-a'), 1, '1');
    assertEqual(lib.planOrdinal('x'), 0, '0');
  });
  suite.test('sortPlanIdsDesc', () => {
    assertEqual(
      lib.sortPlanIdsDesc(['P001-a', 'P010-b', 'P003-c']).join(','),
      'P010-b,P003-c,P001-a',
      'desc'
    );
  });
});

describe('plan-listing: status buckets', suite => {
  suite.test('isArchivedPlanStatus', () => {
    assertOk(lib.isArchivedPlanStatus('archived'), 'archived');
    assertOk(lib.isArchivedPlanStatus('completed'), 'completed');
    assertOk(lib.isArchivedPlanStatus('cancelled'), 'cancelled');
    assertEqual(lib.isArchivedPlanStatus('in_progress'), false, 'active');
  });
});

describe('plan-listing: maxActivePlans', suite => {
  suite.test('0 or unset = unlimited', () => {
    assertEqual(lib.checkMaxActivePlans(99, 0).allowed, true, '0');
    assertEqual(lib.checkMaxActivePlans(99, null).allowed, true, 'null');
    assertEqual(lib.checkMaxActivePlans(99, undefined).allowed, true, 'undef');
  });
  suite.test('blocks when at or over max', () => {
    const r = lib.checkMaxActivePlans(3, 3);
    assertEqual(r.allowed, false, 'at max');
    assertContains(r.message || '', '归档', 'mentions archive');
  });
  suite.test('allows when under max', () => {
    assertEqual(lib.checkMaxActivePlans(2, 3).allowed, true, 'under');
  });
});

printSummary();
