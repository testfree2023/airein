/**
 * doc-notes.js — selection → context-menu notes UI for Dashboard View mode.
 * Browser + Node (export for tests). Depends on api()/esc()/t()/toast from SPA when mounted.
 */
'use strict';

function captureSelectionIn(rootEl) {
  const sel = typeof window !== 'undefined' && window.getSelection && window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount < 1) return null;
  const range = sel.getRangeAt(0);
  if (!rootEl.contains(range.commonAncestorContainer)) return null;
  const quote = String(sel.toString() || '').trim();
  if (!quote) return null;

  const preRange = range.cloneRange();
  preRange.selectNodeContents(rootEl);
  preRange.setEnd(range.startContainer, range.startOffset);
  const prefixFull = preRange.toString();
  const postRange = range.cloneRange();
  postRange.selectNodeContents(rootEl);
  postRange.setStart(range.endContainer, range.endOffset);
  const suffixFull = postRange.toString();
  return {
    quote: quote,
    prefix: prefixFull.slice(-40),
    suffix: suffixFull.slice(0, 40),
  };
}


/**
 * Place notes composer on the right, vertically centered in the viewport.
 * @returns {{ left:number, top:number }}
 */
function computeNotesPopPosition(viewport, popSize, margin) {
  margin = margin == null ? 16 : margin;
  const vw = (viewport && viewport.width) || 0;
  const vh = (viewport && viewport.height) || 0;
  const pw = (popSize && popSize.width) || 360;
  const ph = (popSize && popSize.height) || 220;
  const left = Math.max(margin, vw - pw - margin);
  const top = Math.max(margin, Math.round((vh - ph) / 2));
  return { left: left, top: top };
}

function formatNoteTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return String(iso);
  }
}

/**
 * Locate quote in rendered plain text using optional prefix/suffix context.
 * @returns {{ ok:boolean, index:number, length:number, method?:string, reason?:string }}
 */
function locateQuoteInText(fullText, note) {
  const text = String(fullText || '');
  const quote = String((note && note.quote) || '');
  if (!quote) return { ok: false, index: -1, length: 0, reason: 'empty-quote' };
  const prefix = String((note && note.prefix) || '');
  const suffix = String((note && note.suffix) || '');

  if (prefix || suffix) {
    const needle = prefix + quote + suffix;
    const i = text.indexOf(needle);
    if (i >= 0) {
      return {
        ok: true,
        index: i + prefix.length,
        length: quote.length,
        method: 'context',
      };
    }
  }

  const hits = [];
  let from = 0;
  while (true) {
    const i = text.indexOf(quote, from);
    if (i < 0) break;
    hits.push(i);
    from = i + Math.max(1, quote.length);
  }
  if (!hits.length) return { ok: false, index: -1, length: 0, reason: 'not-found' };
  if (hits.length === 1) {
    return { ok: true, index: hits[0], length: quote.length, method: 'unique' };
  }

  let best = null;
  let bestScore = 0;
  for (let h = 0; h < hits.length; h++) {
    const i = hits[h];
    let score = 0;
    if (prefix) {
      const before = text.slice(Math.max(0, i - prefix.length), i);
      if (before === prefix) score += 100;
      else {
        for (let n = Math.min(prefix.length, before.length); n > 0; n--) {
          if (before.slice(-n) === prefix.slice(-n)) {
            score += n;
            break;
          }
        }
      }
    }
    if (suffix) {
      const after = text.slice(i + quote.length, i + quote.length + suffix.length);
      if (after === suffix) score += 100;
      else {
        for (let n = Math.min(suffix.length, after.length); n > 0; n--) {
          if (after.slice(0, n) === suffix.slice(0, n)) {
            score += n;
            break;
          }
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best != null && bestScore > 0) {
    return { ok: true, index: best, length: quote.length, method: 'scored' };
  }
  return { ok: false, index: -1, length: 0, reason: 'ambiguous' };
}

function clearNoteHighlights(rootEl) {
  if (!rootEl || !rootEl.querySelectorAll) return;
  const marks = rootEl.querySelectorAll('mark.doc-note-hl');
  for (let i = 0; i < marks.length; i++) {
    const mark = marks[i];
    const parent = mark.parentNode;
    if (!parent) continue;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  }
}

/**
 * Highlight [start, start+length) within rootEl textContent offsets.
 * @returns {boolean}
 */
function highlightQuoteInRoot(rootEl, start, length) {
  if (!rootEl || typeof document === 'undefined') return false;
  clearNoteHighlights(rootEl);
  if (start < 0 || length <= 0) return false;

  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let startNode = null;
  let startOff = 0;
  let endNode = null;
  let endOff = 0;
  let node;
  while ((node = walker.nextNode())) {
    const len = node.nodeValue ? node.nodeValue.length : 0;
    if (!startNode && offset + len > start) {
      startNode = node;
      startOff = start - offset;
    }
    if (startNode && offset + len >= start + length) {
      endNode = node;
      endOff = start + length - offset;
      break;
    }
    offset += len;
  }
  if (!startNode || !endNode) return false;

  const range = document.createRange();
  range.setStart(startNode, startOff);
  range.setEnd(endNode, endOff);
  const mark = document.createElement('mark');
  mark.className = 'doc-note-hl';
  mark.style.cssText = 'background:#fff3a3;padding:0 .15em;border-radius:2px';
  try {
    range.surroundContents(mark);
  } catch (e) {
    const frag = range.extractContents();
    mark.appendChild(frag);
    range.insertNode(mark);
  }
  if (typeof mark.scrollIntoView === 'function') {
    mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  return true;
}

function jumpToNoteInRoot(rootEl, note) {
  const fullText = rootEl && (rootEl.textContent || '');
  const loc = locateQuoteInText(fullText, note);
  if (!loc.ok) return { ok: false, reason: loc.reason || 'not-found' };
  const painted = highlightQuoteInRoot(rootEl, loc.index, loc.length);
  if (!painted) return { ok: false, reason: 'dom-miss' };
  return { ok: true, index: loc.index, method: loc.method };
}

function renderNotesListHtml(notes, escFn) {
  const esc = escFn || function (s) { return String(s); };
  const list = Array.isArray(notes) ? notes.slice() : [];
  if (!list.length) {
    return '<p class="hint" style="margin:0">' + esc('No notes yet.') + '</p>';
  }
  return list
    .slice()
    .reverse()
    .map(function (n) {
      return (
        '<div class="doc-note-item" data-note-id="' +
        esc(n.id) +
        '" style="border-bottom:1px solid var(--border);padding:.6rem 0;cursor:pointer" title="Click to locate">' +
        '<div style="font-size:.8rem;color:var(--text-muted);margin-bottom:.25rem">' +
        esc(formatNoteTime(n.createdAt)) +
        (n.author ? ' · ' + esc(n.author) : '') +
        '</div>' +
        '<blockquote style="margin:.2rem 0;padding-left:.6rem;border-left:3px solid var(--primary);color:var(--text-muted);font-size:.85rem">' +
        esc(n.quote) +
        '</blockquote>' +
        '<div style="white-space:pre-wrap">' +
        esc(n.body) +
        '</div>' +
        '</div>'
      );
    })
    .join('');
}

/**
 * @param {{
 *   hostEl: HTMLElement,
 *   renderedEl: HTMLElement,
 *   notesApiPath: string,
 *   isViewMode?: () => boolean,
 *   api: Function,
 *   t?: Function,
 *   esc?: Function,
 *   toast?: Function
 * }} opts
 */
function mountDocNotes(opts) {
  if (!opts || !opts.hostEl || !opts.renderedEl || !opts.notesApiPath) return null;
  if (typeof document === 'undefined') return null;

  const api = opts.api;
  const t = opts.t || function (k) { return k; };
  const esc = opts.esc || function (s) { return String(s); };
  const toast = opts.toast || function () {};
  const isViewMode = opts.isViewMode || function () { return true; };
  let notesApiPath = opts.notesApiPath;
  let notesById = {};

  let panel = opts.hostEl.querySelector('#doc-notes-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'doc-notes-panel';
    panel.innerHTML =
      '<h3 style="margin:1.5rem 0 .5rem;font-size:1rem;border-top:1px solid var(--border);padding-top:1rem">' +
      esc(t('notes.section') || 'Notes') +
      ' <span id="doc-notes-count" style="color:var(--text-muted);font-size:.85rem;font-weight:normal"></span></h3>' +
      '<div class="hint" style="margin-bottom:.5rem">' +
      esc(t('notes.hint') || 'Select text in View mode, then right-click to add a note. Click a note to jump.') +
      '</div>' +
      '<div id="doc-notes-list"></div>';
    opts.hostEl.appendChild(panel);
  }

  let menu = document.getElementById('doc-notes-menu');
  if (!menu) {
    menu = document.createElement('div');
    menu.id = 'doc-notes-menu';
    menu.style.cssText =
      'display:none;position:fixed;z-index:10000;background:var(--bg-card,#fff);border:1px solid var(--border,#ccc);border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,.18);padding:.25rem;min-width:140px';
    menu.innerHTML =
      '<button type="button" id="doc-notes-menu-add" class="btn btn-sm" style="width:100%;justify-content:flex-start">' +
      esc(t('notes.add') || 'Add note') +
      '</button>';
    document.body.appendChild(menu);
  }

  let pop = document.getElementById('doc-notes-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'doc-notes-pop';
    pop.style.cssText =
      'display:none;position:fixed;z-index:10001;background:var(--bg-card,#fff);border:1px solid var(--border,#ccc);border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.22);padding:0.9rem 1rem;width:min(360px,92vw)';
    pop.innerHTML =
      '<div style="font-size:.85rem;color:var(--text-muted);margin-bottom:.35rem">' +
      esc(t('notes.quoteLabel') || 'Selection') +
      '</div>' +
      '<blockquote id="doc-notes-pop-quote" style="margin:0 0 .6rem;padding-left:.5rem;border-left:3px solid var(--primary);max-height:5rem;overflow:auto;font-size:.85rem"></blockquote>' +
      '<label style="font-size:.8rem">' +
      esc(t('notes.bodyLabel') || 'Note') +
      '</label>' +
      '<textarea id="doc-notes-pop-body" rows="3" style="width:100%;margin:.25rem 0 .5rem;box-sizing:border-box;padding:.4rem;border:1px solid var(--border);border-radius:6px"></textarea>' +
      '<div style="display:flex;gap:.4rem;justify-content:flex-end">' +
      '<button type="button" class="btn btn-sm" id="doc-notes-pop-cancel">' +
      esc(t('common.cancel') || 'Cancel') +
      '</button>' +
      '<button type="button" class="btn btn-sm btn-primary" id="doc-notes-pop-save">' +
      esc(t('notes.save') || 'Save note') +
      '</button>' +
      '</div>';
    document.body.appendChild(pop);
  }

  let pending = null;

  function hideMenu() {
    menu.style.display = 'none';
  }
  function hidePop() {
    pop.style.display = 'none';
    pending = null;
  }

  function bindNoteClicks(listEl) {
    if (!listEl) return;
    const items = listEl.querySelectorAll('.doc-note-item');
    for (let i = 0; i < items.length; i++) {
      (function (item) {
        item.title = t('notes.jumpHint') || 'Click to locate in document';
        item.onclick = function () {
          const id = item.getAttribute('data-note-id');
          const note = notesById[id];
          if (!note) return;
          if (!isViewMode()) {
            toast(t('notes.needView') || 'Switch to View mode to locate', 'error');
            return;
          }
          const result = jumpToNoteInRoot(opts.renderedEl, note);
          if (!result.ok) {
            toast(t('notes.locateFailed') || '原文已变更，无法定位', 'error');
          }
        };
      })(items[i]);
    }
  }

  function refreshList() {
    return api('GET', notesApiPath).then(function (data) {
      const list = (data && data.notes) || [];
      notesById = {};
      for (let i = 0; i < list.length; i++) {
        if (list[i] && list[i].id) notesById[list[i].id] = list[i];
      }
      const el = panel.querySelector('#doc-notes-list');
      const count = panel.querySelector('#doc-notes-count');
      if (el) {
        el.innerHTML = renderNotesListHtml(list, esc);
        bindNoteClicks(el);
      }
      if (count) count.textContent = '(' + list.length + ')';
      return list;
    });
  }

  function openPop(sel) {
    pending = sel;
    const q = pop.querySelector('#doc-notes-pop-quote');
    const body = pop.querySelector('#doc-notes-pop-body');
    if (q) q.textContent = sel.quote;
    if (body) body.value = '';
    pop.style.display = 'block';
    pop.style.right = 'auto';
    // Measure after show so height reflects content; fall back to defaults.
    const rect = pop.getBoundingClientRect();
    const pos = computeNotesPopPosition(
      { width: window.innerWidth, height: window.innerHeight },
      { width: rect.width || 360, height: rect.height || 220 },
      16
    );
    pop.style.left = pos.left + 'px';
    pop.style.top = pos.top + 'px';
    if (body) body.focus();
  }

  function onContextMenu(ev) {
    if (!isViewMode()) return;
    if (opts.renderedEl.style && opts.renderedEl.style.display === 'none') return;
    const sel = captureSelectionIn(opts.renderedEl);
    if (!sel) return;
    ev.preventDefault();
    pending = sel;
    menu.style.display = 'block';
    menu.style.left = ev.clientX + 'px';
    menu.style.top = ev.clientY + 'px';
  }

  opts.renderedEl.addEventListener('contextmenu', onContextMenu);

  const addBtn = menu.querySelector('#doc-notes-menu-add');
  if (addBtn) {
    addBtn.onclick = function (ev) {
      ev.preventDefault();
      hideMenu();
      if (!pending) return;
      openPop(pending);
    };
  }

  const cancelBtn = pop.querySelector('#doc-notes-pop-cancel');
  const saveBtn = pop.querySelector('#doc-notes-pop-save');
  if (cancelBtn) cancelBtn.onclick = function () { hidePop(); };
  if (saveBtn) {
    saveBtn.onclick = function () {
      if (!pending) return;
      const bodyEl = pop.querySelector('#doc-notes-pop-body');
      const body = bodyEl ? bodyEl.value : '';
      saveBtn.disabled = true;
      api('POST', notesApiPath, {
        quote: pending.quote,
        prefix: pending.prefix,
        suffix: pending.suffix,
        body: body,
      }).then(function (res) {
        saveBtn.disabled = false;
        if (res && res.ok) {
          hidePop();
          refreshList();
          toast(t('notes.saved') || 'Note saved', 'success');
        } else {
          toast((res && res.error) || (t('notes.saveFailed') || 'Save failed'), 'error');
        }
      });
    };
  }

  function onDocClick(ev) {
    if (menu.style.display !== 'none' && !menu.contains(ev.target)) hideMenu();
  }
  document.addEventListener('click', onDocClick);

  refreshList();
  return {
    refresh: refreshList,
    setApiPath: function (p) {
      notesApiPath = p;
      return refreshList();
    },
    jumpToNote: function (note) {
      return jumpToNoteInRoot(opts.renderedEl, note);
    },
    destroy: function () {
      clearNoteHighlights(opts.renderedEl);
      opts.renderedEl.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('click', onDocClick);
    },
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    captureSelectionIn: captureSelectionIn,
    renderNotesListHtml: renderNotesListHtml,
    mountDocNotes: mountDocNotes,
    formatNoteTime: formatNoteTime,
    locateQuoteInText: locateQuoteInText,
    computeNotesPopPosition: computeNotesPopPosition,
    clearNoteHighlights: clearNoteHighlights,
    highlightQuoteInRoot: highlightQuoteInRoot,
    jumpToNoteInRoot: jumpToNoteInRoot,
  };
}
if (typeof window !== 'undefined') {
  window.captureSelectionIn = captureSelectionIn;
  window.renderNotesListHtml = renderNotesListHtml;
  window.mountDocNotes = mountDocNotes;
  window.locateQuoteInText = locateQuoteInText;
  window.computeNotesPopPosition = computeNotesPopPosition;
  window.jumpToNoteInRoot = jumpToNoteInRoot;
}