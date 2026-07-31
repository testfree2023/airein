#!/usr/bin/env node
/**
 * Test: handbook-docs.js — partition docs/*-handbook/ for project dashboard.
 */
'use strict';

const path = require('path');
const {
  describe, assertEqual, assertOk, assertContains, printSummary, projectRoot,
} = require('../../test/helpers');

const MOD = require(path.join(projectRoot(), 'dashboard', 'public', 'handbook-docs.js'));
const {
  matchHandbookDir,
  isHandbookNoisePath,
  partitionHandbookDocs,
  sortHandbookChapterDocs,
} = MOD;

describe('matchHandbookDir', (suite) => {
  suite.test('docs/memberapp-handbook/README.md → memberapp-handbook', () => {
    assertEqual(
      matchHandbookDir('docs/memberapp-handbook/README.md'),
      'memberapp-handbook',
      'memberapp'
    );
  });

  suite.test('docs/adminapp-handbook/01-auth.md → adminapp-handbook', () => {
    assertEqual(
      matchHandbookDir('docs/adminapp-handbook/01-auth.md'),
      'adminapp-handbook',
      'adminapp'
    );
  });

  suite.test('docs/foo-handbook/nested/a.md → foo-handbook', () => {
    assertEqual(
      matchHandbookDir('docs/foo-handbook/nested/a.md'),
      'foo-handbook',
      'nested'
    );
  });

  suite.test('non-handbook paths → null', () => {
    assertEqual(matchHandbookDir('docs/roadmap.md'), null, 'roadmap');
    assertEqual(matchHandbookDir('docs/plans/P001-x/tasks.md'), null, 'plan');
    assertEqual(matchHandbookDir('docs/handbook.md'), null, 'flat file');
    assertEqual(matchHandbookDir('docs/memberapp/README.md'), null, 'no -handbook suffix');
  });
});

describe('isHandbookNoisePath', (suite) => {
  suite.test('hides _legacy / _templates under handbook', () => {
    assertOk(isHandbookNoisePath('docs/memberapp-handbook/_legacy/02-mall.md'), '_legacy');
    assertOk(
      isHandbookNoisePath('docs/memberapp-handbook/_templates/uc-section.md'),
      '_templates'
    );
  });

  suite.test('keeps live chapters and README', () => {
    assertOk(!isHandbookNoisePath('docs/memberapp-handbook/README.md'), 'README');
    assertOk(!isHandbookNoisePath('docs/memberapp-handbook/01-auth.md'), 'chapter');
    assertOk(!isHandbookNoisePath('docs/memberapp-handbook/COVERAGE.md'), 'coverage');
  });
});

describe('partitionHandbookDocs', (suite) => {
  suite.test('splits handbooks from other temp md; drops noise', () => {
    const docs = [
      { path: 'docs/memberapp-handbook/README.md', mtimeMs: 1 },
      { path: 'docs/memberapp-handbook/01-auth.md', mtimeMs: 2 },
      { path: 'docs/memberapp-handbook/_legacy/x.md', mtimeMs: 9 },
      { path: 'docs/adminapp-handbook/00-intro.md', mtimeMs: 3 },
      { path: 'docs/notes.md', mtimeMs: 4 },
      { path: 'docs/roadmap.md', mtimeMs: 5 },
      { path: 'docs/plans/P001-a/tasks.md', mtimeMs: 6 },
      { path: 'docs/memberapp-handbook/screenshots/x.png', mtimeMs: 7 },
    ];
    const out = partitionHandbookDocs(docs);
    assertEqual(out.handbooks.length, 2, 'two handbook folders');
    assertEqual(out.handbooks[0].dir, 'adminapp-handbook', 'sorted by dir name');
    assertEqual(out.handbooks[1].dir, 'memberapp-handbook', 'second handbook');
    assertEqual(out.handbooks[1].docs.length, 2, 'noise + png excluded');
    assertEqual(out.tempDocs.length, 1, 'only notes.md remains as temp');
    assertEqual(out.tempDocs[0].path, 'docs/notes.md', 'temp path');
  });
});

describe('sortHandbookChapterDocs', (suite) => {
  suite.test('README first then filename asc', () => {
    const sorted = sortHandbookChapterDocs([
      { path: 'docs/x-handbook/02-b.md' },
      { path: 'docs/x-handbook/COVERAGE.md' },
      { path: 'docs/x-handbook/README.md' },
      { path: 'docs/x-handbook/01-a.md' },
    ]);
    assertEqual(sorted[0].path, 'docs/x-handbook/README.md', 'readme first');
    assertEqual(sorted[1].path, 'docs/x-handbook/01-a.md', '01 next');
    assertEqual(sorted[2].path, 'docs/x-handbook/02-b.md', '02 next');
    assertEqual(sorted[3].path, 'docs/x-handbook/COVERAGE.md', 'coverage last-ish');
  });
});

describe('dashboard wires handbook-docs', (suite) => {
  suite.test('index.html loads handbook-docs.js and uses partition', () => {
    const fs = require('fs');
    const html = fs.readFileSync(
      path.join(projectRoot(), 'dashboard', 'public', 'index.html'),
      'utf8'
    );
    assertContains(html, 'handbook-docs.js', 'script tag');
    assertContains(html, 'partitionHandbookDocs', 'calls partition');
    assertContains(html, 'projectDashboard.handbooks', 'handbooks i18n');
    assertContains(html, 'handbook-docs-group', 'handbook group id');
  });
});

process.exit(printSummary());
