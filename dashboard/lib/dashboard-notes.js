/**
 * dashboard-notes.js — side-path review notes for Dashboard doc views.
 *
 * Storage (does not rewrite markdown bodies):
 *   plan:    <project>/docs/plans/<planId>/.notes/<doc>.json
 *   project: <project>/docs/.notes/<rel-from-docs>.json
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const NOTES_VERSION = 1;
const MAX_QUOTE = 2000;
const MAX_BODY = 4000;
const MAX_CONTEXT = 80;

function validatePlanId(planId) {
  return typeof planId === 'string' && /^P\d{3}-[a-z0-9-]+$/.test(planId);
}

function validateDocName(docName) {
  return typeof docName === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(docName);
}

function safeJoin(base, relative) {
  const absBase = path.resolve(base);
  const resolved = path.resolve(absBase, relative);
  const rel = path.relative(absBase, resolved);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return resolved;
}

/**
 * @param {string} projectPath
 * @param {string} planId
 * @param {string} docName - without .md
 * @returns {string|null}
 */
function planNotesPath(projectPath, planId, docName) {
  if (!projectPath || !validatePlanId(planId) || !validateDocName(docName)) return null;
  const base = path.join(projectPath, 'docs', 'plans', planId, '.notes');
  return safeJoin(base, docName + '.json');
}

/**
 * @param {string} projectPath
 * @param {string} docPath - e.g. docs/foo/bar.md
 * @returns {string|null}
 */
function projectDocNotesPath(projectPath, docPath) {
  if (!projectPath || typeof docPath !== 'string') return null;
  const norm = docPath.replace(/\\/g, '/');
  if (norm.indexOf('docs/') !== 0) return null;
  if (norm.indexOf('..') >= 0) return null;
  const rel = norm.slice('docs/'.length);
  if (!rel || rel.endsWith('/')) return null;
  if (!/\.(md|txt)$/i.test(rel)) return null;
  const withoutExt = rel.replace(/\.(md|txt)$/i, '');
  const base = path.join(projectPath, 'docs', '.notes');
  return safeJoin(base, withoutExt.split('/').join(path.sep) + '.json');
}

function emptyStore() {
  return { version: NOTES_VERSION, notes: [] };
}

function readNotesFile(storePath) {
  if (!storePath || !fs.existsSync(storePath)) return emptyStore();
  try {
    const raw = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    const notes = Array.isArray(raw.notes) ? raw.notes : [];
    return { version: NOTES_VERSION, notes: notes };
  } catch {
    return emptyStore();
  }
}

function writeNotesFile(storePath, data) {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  const payload = {
    version: NOTES_VERSION,
    notes: Array.isArray(data.notes) ? data.notes : [],
  };
  fs.writeFileSync(storePath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

function newNoteId() {
  return 'n_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex');
}

function clampStr(s, max) {
  const t = String(s == null ? '' : s);
  if (t.length <= max) return t;
  return t.slice(0, max);
}

/**
 * @param {string} storePath
 * @param {{ quote:string, body:string, prefix?:string, suffix?:string, author?:string }} input
 */
function addNote(storePath, input) {
  if (!storePath) return { ok: false, error: 'Invalid notes path' };
  const quote = clampStr(input && input.quote, MAX_QUOTE).trim();
  const body = clampStr(input && input.body, MAX_BODY).trim();
  if (!quote) return { ok: false, error: 'quote required' };
  if (!body) return { ok: false, error: 'body required' };

  const store = readNotesFile(storePath);
  const note = {
    id: newNoteId(),
    quote: quote,
    prefix: clampStr(input.prefix, MAX_CONTEXT),
    suffix: clampStr(input.suffix, MAX_CONTEXT),
    body: body,
    author: clampStr(input.author, 80).trim(),
    createdAt: new Date().toISOString(),
  };
  store.notes.push(note);
  writeNotesFile(storePath, store);
  return { ok: true, note: note, notes: store.notes };
}

/**
 * Build note fields from a selection inside fullText.
 */
function buildNoteFromSelection(opts) {
  opts = opts || {};
  const fullText = String(opts.fullText || '');
  const quote = String(opts.quote || '');
  const body = String(opts.body || '');
  const contextChars = opts.contextChars != null ? opts.contextChars : 40;
  let prefix = '';
  let suffix = '';
  const idx = fullText.indexOf(quote);
  if (idx >= 0 && quote) {
    prefix = fullText.slice(Math.max(0, idx - contextChars), idx);
    suffix = fullText.slice(idx + quote.length, idx + quote.length + contextChars);
  }
  return {
    quote: quote,
    prefix: prefix,
    suffix: suffix,
    body: body,
    author: opts.author || '',
  };
}

module.exports = {
  NOTES_VERSION,
  planNotesPath,
  projectDocNotesPath,
  readNotesFile,
  writeNotesFile,
  addNote,
  buildNoteFromSelection,
  validatePlanId,
  validateDocName,
};
