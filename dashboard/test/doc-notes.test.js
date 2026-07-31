#!/usr/bin/env node
/**
 * Test: doc-notes.js — selection notes list helpers for Dashboard View mode.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const {
  describe, assertEqual, assertOk, assertContains, printSummary, projectRoot,
} = require('../../test/helpers');

const DOC_NOTES = path.join(projectRoot(), 'dashboard', 'public', 'doc-notes.js');
const notesUi = require(DOC_NOTES);

describe('doc-notes module surface', (suite) => {
  suite.test('exports mountDocNotes and list helper', () => {
    assertEqual(typeof notesUi.mountDocNotes, 'function', 'mountDocNotes');
    assertEqual(typeof notesUi.renderNotesListHtml, 'function', 'renderNotesListHtml');
    assertEqual(typeof notesUi.formatNoteTime, 'function', 'formatNoteTime');
    assertEqual(typeof notesUi.locateQuoteInText, 'function', 'locateQuoteInText');
    assertEqual(typeof notesUi.computeNotesPopPosition, 'function', 'computeNotesPopPosition');
  });

  suite.test('script is loadable as browser global assignment', () => {
    const src = fs.readFileSync(DOC_NOTES, 'utf8');
    assertContains(src, 'window.mountDocNotes', 'window export');
    assertContains(src, 'contextmenu', 'uses contextmenu');
    assertContains(src, 'locateQuoteInText', 'locate helper');
    assertContains(src, 'doc-note-hl', 'highlight class');
  });
});

describe('renderNotesListHtml', (suite) => {
  suite.test('empty → hint', () => {
    const html = notesUi.renderNotesListHtml([], function (s) { return s; });
    assertContains(html, 'No notes yet', 'empty hint');
  });

  suite.test('renders quote and body newest first', () => {
    const html = notesUi.renderNotesListHtml([
      { id: 'n1', quote: 'old quote', body: 'old body', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'n2', quote: 'new quote', body: 'new body', createdAt: '2026-07-01T00:00:00.000Z' },
    ], function (s) { return s; });
    assertContains(html, 'new quote', 'new quote');
    assertContains(html, 'new body', 'new body');
    assertOk(html.indexOf('new quote') < html.indexOf('old quote'), 'newest first');
    assertContains(html, 'data-note-id="n2"', 'id attr');
    assertContains(html, 'doc-note-item', 'clickable class');
  });

  suite.test('escapes HTML in quote/body', () => {
    const html = notesUi.renderNotesListHtml([
      { id: 'n1', quote: '<b>q</b>', body: '<script>x</script>', createdAt: '2026-01-01T00:00:00.000Z' },
    ], function (s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    });
    assertContains(html, '&lt;b&gt;q&lt;/b&gt;', 'escaped quote');
    assertOk(html.indexOf('<script>') < 0, 'no raw script');
  });
});

describe('locateQuoteInText', (suite) => {
  suite.test('prefers contiguous prefix+quote+suffix', () => {
    const text = 'aaa SELECTED bbb SELECTED ccc';
    const loc = notesUi.locateQuoteInText(text, {
      quote: 'SELECTED',
      prefix: 'bbb ',
      suffix: ' ccc',
    });
    assertOk(loc.ok, 'ok');
    assertEqual(loc.index, text.indexOf('bbb SELECTED ccc') + 'bbb '.length, 'index');
    assertEqual(loc.length, 'SELECTED'.length, 'length');
  });

  suite.test('unique quote without context', () => {
    const text = 'hello UNIQUE world';
    const loc = notesUi.locateQuoteInText(text, { quote: 'UNIQUE', prefix: '', suffix: '' });
    assertOk(loc.ok, 'ok');
    assertEqual(loc.index, 6, 'index');
  });

  suite.test('not found → fail', () => {
    const loc = notesUi.locateQuoteInText('abc', { quote: 'zzz', prefix: '', suffix: '' });
    assertEqual(loc.ok, false, 'not ok');
    assertEqual(loc.reason, 'not-found', 'reason');
  });

  suite.test('ambiguous identical quotes without useful context → fail', () => {
    const loc = notesUi.locateQuoteInText('X aa Y aa Z', {
      quote: 'aa',
      prefix: '',
      suffix: '',
    });
    assertEqual(loc.ok, false, 'ambiguous');
    assertEqual(loc.reason, 'ambiguous', 'reason');
  });

  suite.test('scores context to pick among duplicates', () => {
    const text = 'foo TARGET bar TARGET baz';
    const loc = notesUi.locateQuoteInText(text, {
      quote: 'TARGET',
      prefix: 'bar ',
      suffix: ' baz',
    });
    assertOk(loc.ok, 'ok');
    assertEqual(loc.index, text.lastIndexOf('TARGET'), 'second hit');
  });
});


describe('computeNotesPopPosition', (suite) => {
  suite.test('pins to right edge with margin', () => {
    const pos = notesUi.computeNotesPopPosition(
      { width: 1200, height: 800 },
      { width: 360, height: 220 },
      16
    );
    assertEqual(pos.left, 1200 - 360 - 16, 'right aligned');
  });

  suite.test('vertically centers on full viewport height', () => {
    const pos = notesUi.computeNotesPopPosition(
      { width: 1200, height: 800 },
      { width: 360, height: 220 },
      16
    );
    assertEqual(pos.top, Math.round((800 - 220) / 2), 'vertically centered');
  });
});

process.exit(printSummary());