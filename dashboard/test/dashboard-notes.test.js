#!/usr/bin/env node
/**
 * Test: dashboard-notes.js — side-path review notes for plan/project docs.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  describe, assertEqual, assertOk, assertContains, printSummary, projectRoot,
} = require('../../test/helpers');

const notes = require(path.join(projectRoot(), 'dashboard', 'lib', 'dashboard-notes.js'));

describe('planNotesPath', (suite) => {
  suite.test('resolves under docs/plans/<id>/.notes/', () => {
    const p = notes.planNotesPath('/proj', 'P110-member-app-e2e-handbook', 'requirements');
    assertOk(p.replace(/\\/g, '/').endsWith(
      'docs/plans/P110-member-app-e2e-handbook/.notes/requirements.json'
    ), 'path shape');
  });

  suite.test('rejects bad plan/doc ids', () => {
    assertEqual(notes.planNotesPath('/proj', '../x', 'requirements'), null, 'bad plan');
    assertEqual(notes.planNotesPath('/proj', 'P001-ok', '../x'), null, 'bad doc');
  });
});

describe('projectDocNotesPath', (suite) => {
  suite.test('docs/foo/bar.md → docs/.notes/foo/bar.json', () => {
    const p = notes.projectDocNotesPath('/proj', 'docs/foo/bar.md');
    assertOk(p.replace(/\\/g, '/').endsWith('docs/.notes/foo/bar.json'), 'nested');
  });

  suite.test('rejects escape / non-docs', () => {
    assertEqual(notes.projectDocNotesPath('/proj', 'docs/../secret.md'), null, 'escape');
    assertEqual(notes.projectDocNotesPath('/proj', 'CLAUDE.md'), null, 'non-docs');
  });
});

describe('read/write/addNote', (suite) => {
  suite.test('empty file → empty list; add then persist', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-notes-'));
    const store = notes.planNotesPath(dir, 'P001-test-plan', 'design');
    assertOk(store, 'store path');
    const empty = notes.readNotesFile(store);
    assertEqual(empty.notes.length, 0, 'empty');

    const added = notes.addNote(store, {
      quote: 'selected text',
      prefix: 'before ',
      suffix: ' after',
      body: 'please clarify',
      author: 'reviewer',
    });
    assertOk(added.ok, 'add ok');
    assertOk(added.note.id, 'id');
    assertEqual(added.note.quote, 'selected text', 'quote');

    const again = notes.readNotesFile(store);
    assertEqual(again.notes.length, 1, 'one note');
    assertEqual(again.notes[0].body, 'please clarify', 'body');
    assertContains(fs.readFileSync(store, 'utf8'), 'please clarify', 'on disk');
  });

  suite.test('rejects empty quote or body', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-notes-'));
    const store = notes.planNotesPath(dir, 'P001-test-plan', 'tasks');
    const a = notes.addNote(store, { quote: '', body: 'x' });
    const b = notes.addNote(store, { quote: 'q', body: '  ' });
    assertEqual(a.ok, false, 'empty quote');
    assertEqual(b.ok, false, 'empty body');
  });
});

describe('buildNoteFromSelection', (suite) => {
  suite.test('captures quote and context windows', () => {
    const n = notes.buildNoteFromSelection({
      fullText: 'aaa SELECTED bbb',
      quote: 'SELECTED',
      body: 'note',
      contextChars: 4,
    });
    assertEqual(n.quote, 'SELECTED', 'quote');
    assertEqual(n.prefix, 'aaa ', 'prefix');
    assertEqual(n.suffix, ' bbb', 'suffix');
    assertEqual(n.body, 'note', 'body');
  });
});

describe('dashboard wires doc-notes UI', (suite) => {
  suite.test('index loads doc-notes.js and mount helper', () => {
    const html = fs.readFileSync(
      path.join(projectRoot(), 'dashboard', 'public', 'index.html'),
      'utf8'
    );
    assertContains(html, 'doc-notes.js', 'script');
    assertContains(html, 'mountDocNotes', 'mount');
    assertContains(html, 'notes.section', 'i18n key usage or notes section');
  });
});

process.exit(printSummary());
