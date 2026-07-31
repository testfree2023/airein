/**
 * handbook-docs.js — partition docs/*-handbook/ for project dashboard.
 *
 * Pure functions — no DOM. Shared by browser (<script src>) and node tests.
 *
 * Convention: docs/<name>-handbook/** (e.g. memberapp-handbook, adminapp-handbook)
 */

'use strict';

var CORE_PROJECT_DOC_PATHS = {
  'docs/requirements.md': 1,
  'docs/design.md': 1,
  'docs/test-plan.md': 1,
  'docs/deployment.md': 1,
  'docs/roadmap.md': 1,
};

/**
 * @param {string} docPath
 * @returns {string|null} e.g. 'memberapp-handbook'
 */
function matchHandbookDir(docPath) {
  if (!docPath || typeof docPath !== 'string') return null;
  var p = docPath.replace(/\\/g, '/');
  var m = p.match(/^docs\/([^/]+-handbook)(?:\/|$)/);
  return m ? m[1] : null;
}

/**
 * Hide scaffold / legacy trees under a handbook folder.
 * @param {string} docPath
 * @returns {boolean}
 */
function isHandbookNoisePath(docPath) {
  if (!docPath || typeof docPath !== 'string') return false;
  var p = docPath.replace(/\\/g, '/');
  var dir = matchHandbookDir(p);
  if (!dir) return false;
  var prefix = 'docs/' + dir + '/';
  if (p.indexOf(prefix) !== 0) return false;
  var rest = p.slice(prefix.length);
  var top = rest.split('/')[0];
  return top === '_legacy' || top === '_templates';
}

/**
 * @param {{path:string,mtimeMs?:number,modified?:string}[]} docs
 * @returns {{handbooks:{dir:string,docs:object[]}[], tempDocs:object[]}}
 */
function partitionHandbookDocs(docs) {
  var byDir = {};
  var tempDocs = [];
  var list = Array.isArray(docs) ? docs : [];

  for (var i = 0; i < list.length; i++) {
    var d = list[i];
    if (!d || !d.path) continue;
    var pathLower = String(d.path).replace(/\\/g, '/').toLowerCase();
    var pathNorm = String(d.path).replace(/\\/g, '/');
    if (pathLower.indexOf('docs/') !== 0) continue;
    if (pathLower.indexOf('docs/plans/') === 0) continue;
    if (CORE_PROJECT_DOC_PATHS[pathLower]) continue;
    if (!/\.md$/.test(pathLower)) continue;
    var fn = pathLower.split('/').pop();
    if (fn === 'claude.md') continue;

    var dir = matchHandbookDir(pathNorm);
    if (dir) {
      if (isHandbookNoisePath(pathNorm)) continue;
      if (!byDir[dir]) byDir[dir] = [];
      byDir[dir].push(d);
      continue;
    }
    tempDocs.push(d);
  }

  var handbooks = Object.keys(byDir)
    .sort(function (a, b) {
      return a.localeCompare(b);
    })
    .map(function (dir) {
      return { dir: dir, docs: sortHandbookChapterDocs(byDir[dir]) };
    });

  tempDocs.sort(function (a, b) {
    var am = Number(a.mtimeMs) || 0;
    var bm = Number(b.mtimeMs) || 0;
    if (bm !== am) return bm - am;
    return String(b.modified || '').localeCompare(String(a.modified || ''));
  });

  return { handbooks: handbooks, tempDocs: tempDocs };
}

/**
 * README.md first, then filename ascending.
 * @param {object[]} docs
 * @returns {object[]}
 */
function sortHandbookChapterDocs(docs) {
  var copy = (docs || []).slice();
  copy.sort(function (a, b) {
    var fa = String(a.path || '')
      .replace(/\\/g, '/')
      .split('/')
      .pop()
      .toLowerCase();
    var fb = String(b.path || '')
      .replace(/\\/g, '/')
      .split('/')
      .pop()
      .toLowerCase();
    if (fa === 'readme.md' && fb !== 'readme.md') return -1;
    if (fb === 'readme.md' && fa !== 'readme.md') return 1;
    return fa.localeCompare(fb);
  });
  return copy;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    matchHandbookDir: matchHandbookDir,
    isHandbookNoisePath: isHandbookNoisePath,
    partitionHandbookDocs: partitionHandbookDocs,
    sortHandbookChapterDocs: sortHandbookChapterDocs,
    CORE_PROJECT_DOC_PATHS: CORE_PROJECT_DOC_PATHS,
  };
}
if (typeof window !== 'undefined') {
  window.matchHandbookDir = matchHandbookDir;
  window.isHandbookNoisePath = isHandbookNoisePath;
  window.partitionHandbookDocs = partitionHandbookDocs;
  window.sortHandbookChapterDocs = sortHandbookChapterDocs;
}
