'use strict';

/* ============================================================
   SZCZEGÓŁY ZADANIA — opis, termin, podpunkty + karta zadania
   (wspólne globalne `state`, `t()`, `escHtml()` itd. z app.js)
   ============================================================ */
const DESC_MAX     = 2000;
const SUBTASKS_MAX = 30;
const SUBTASK_LEN  = 120;

// Jak w nazwie zadania, plus nowe linie i tabulatory. Niewidoczne znaki są po cichu usuwane
// (częste przy wklejaniu ze stron www), zamiast blokować zapis całego opisu.
const TEXT_STRIP = /[^\p{L}\p{M}\p{N}\p{P}\p{S}\p{Zs}‌‍\n\t]/gu;

function cleanText(value, max, multiline = false) {
  let s = String(value ?? '').replace(/\r\n?/g, '\n').replace(TEXT_STRIP, '');
  if (!multiline) s = s.replace(/[\n\t]+/g, ' ');
  return s.trim().slice(0, max);
}

/** 'RRRR-MM-DD' istniejącego dnia albo '' */
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? value : '';
}

function newSubtaskId() {
  return `s_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeSubtasks(raw) {
  const seen = new Set();
  const out  = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    if (!s || typeof s.id !== 'string' || !LIST_ID_RE.test(s.id) || seen.has(s.id)) continue;
    const text = cleanText(s.text, SUBTASK_LEN);
    if (!text) continue;
    seen.add(s.id);
    out.push({ id: s.id, text });
    if (out.length === SUBTASKS_MAX) break;
  }
  return out;
}

/**
 * Zadanie z localStorage / Firestore (także cudze, udostępnione) → bezpieczny, kompletny obiekt.
 * Pola opcjonalne dostają puste wartości (Firestore nie przyjmuje `undefined`).
 */
function normalizeTask(raw) {
  if (!raw || typeof raw.id !== 'string' || !raw.id || typeof raw.name !== 'string') return null;

  const subtasks = normalizeSubtasks(raw.subtasks);
  const ids      = new Set(subtasks.map(s => s.id));
  const task = {
    id:           raw.id,
    name:         raw.name.slice(0, 120),
    priority:     typeof raw.priority === 'string' ? raw.priority : 'medium',
    category:     typeof raw.category === 'string' ? raw.category : 'other',
    done:         raw.done === true,
    createdAt:    Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    description:  cleanText(raw.description, DESC_MAX, true),
    dueDate:      validDate(raw.dueDate),
    subtasks,
    doneSubtasks: (Array.isArray(raw.doneSubtasks) ? raw.doneSubtasks : []).filter(id => ids.has(id)),
  };

  if (Number.isFinite(raw.order)) task.order = raw.order;

  const shared = (Array.isArray(raw.sharedWith) ? raw.sharedWith : [])
    .filter(e => typeof e === 'string' && EMAIL_REGEX.test(e))
    .slice(0, 20);
  if (shared.length) {
    task.sharedWith = shared;
    if (raw.shareInfo && typeof raw.shareInfo === 'object') task.shareInfo = raw.shareInfo;
  }

  const act = raw.lastActivity;
  if (act && typeof act.by === 'string' && Number.isFinite(act.at)) {
    task.lastActivity = { by: act.by.slice(0, 200), at: act.at };
  }
  return task;
}

function normalizeTasks(list) {
  return (Array.isArray(list) ? list : []).map(normalizeTask).filter(Boolean);
}

function taskMatches(task, query) {
  return [task.name, task.description, ...task.subtasks.map(s => s.text)]
    .some(text => text.toLowerCase().includes(query));
}

/* ── Termin ─────────────────────────────────────────────────── */
function dueInfo(dueDate, done) {
  if (!dueDate) return null;
  const [y, m, d] = dueDate.split('-').map(Number);
  const date  = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff   = Math.round((date - today) / 86_400_000);
  const locale = LOCALE_MAP[state.lang] || 'pl-PL';

  const opts = { day: 'numeric', month: 'short' };
  if (y !== today.getFullYear()) opts.year = 'numeric';

  let label = date.toLocaleDateString(locale, opts);
  if (diff === 0)  label = t('tasks.dueToday');
  if (diff === 1)  label = t('tasks.dueTomorrow');
  if (diff === -1) label = t('tasks.dueYesterday');

  const status = done ? '' : diff < 0 ? 'overdue' : diff === 0 ? 'today' : '';
  const full   = date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return { label, full, status };
}

/* ── Karta zadania ──────────────────────────────────────────── */
function indicatorsHtml(task) {
  const parts = [];
  const due = dueInfo(task.dueDate, task.done);
  if (due) {
    const title = due.status === 'overdue' ? `${t('tasks.overdue')}: ${due.full}` : due.full;
    parts.push(`<span class="badge badge-due${due.status ? ` is-${due.status}` : ''}" title="${escAttr(title)}">
      ${iconSvg('icon-calendar')} ${escHtml(due.label)}${due.status === 'overdue' ? `<span class="sr-only"> (${escHtml(t('tasks.overdue'))})</span>` : ''}</span>`);
  }
  if (task.subtasks.length) {
    const vars = { done: task.doneSubtasks.length, total: task.subtasks.length };
    parts.push(`<span class="badge badge-cat" title="${escAttr(t('tasks.progressAria', vars))}">
      ${iconSvg('icon-checklist')} ${vars.done}/${vars.total}<span class="sr-only"> ${escHtml(t('tasks.progressAria', vars))}</span></span>`);
  }
  if (task.description) {
    parts.push(`<span class="task-flag" title="${escAttr(t('tasks.hasNotes'))}">${iconSvg('icon-notes')}<span class="sr-only">${escHtml(t('tasks.hasNotes'))}</span></span>`);
  }
  return parts.join('');
}

function subtaskHtml(task, sub, owner) {
  const checked = task.doneSubtasks.includes(sub.id);
  return `<li class="subtask${checked ? ' done' : ''}">
    <button type="button" class="subtask-check" role="checkbox" aria-checked="${checked}"
            data-action="subtask" data-sid="${escAttr(sub.id)}"
            aria-label="${escAttr(t('tasks.checkSubtask', { name: sub.text }))}">${checked ? iconSvg('icon-check') : ''}</button>
    <span class="subtask-text">${escHtml(sub.text)}</span>
    ${owner ? `<button type="button" class="task-btn delete" data-action="subtask-delete" data-sid="${escAttr(sub.id)}"
            aria-label="${escAttr(t('tasks.removeSubtask', { name: sub.text }))}">${iconSvg('icon-x')}</button>` : ''}
  </li>`;
}

function actionButton(action, icon, label, aria, extraClass = '') {
  return `<button type="button" class="task-btn ${extraClass}" data-action="${action}"
    aria-label="${escAttr(aria)}" title="${escAttr(label)}">${iconSvg(icon)}</button>`;
}

function taskActionsHtml(task, owner) {
  if (!owner) {
    return actionButton('leave', 'icon-x', t('share.leave'), t('share.leaveAria', { name: task.name }), 'delete');
  }
  return actionButton('share',  'icon-share', t('share.share'),     t('share.shareAria',  { name: task.name }))
       + actionButton('edit',   'icon-edit',  t('tasks.editTitle'),   t('tasks.editAria',   { name: task.name }), 'edit')
       + actionButton('delete', 'icon-trash', t('tasks.deleteTitle'), t('tasks.deleteAria', { name: task.name }), 'delete');
}

function detailsHtml(task, owner, id) {
  const due   = dueInfo(task.dueDate, task.done);
  const empty = !task.description && !task.subtasks.length && !due;
  const act   = task.lastActivity;
  const me    = (state.currentUser?.email || '').toLowerCase();

  return `<div class="task-details" id="${id}">
    ${task.description ? `<p class="task-desc">${escHtml(task.description)}</p>` : ''}
    ${due ? `<p class="task-line">${iconSvg('icon-calendar')} <span>${escHtml(t('tasks.dueLabel'))}:
        <strong class="${due.status ? `is-${due.status}` : ''}">${escHtml(due.full)}</strong></span></p>` : ''}
    ${task.subtasks.length ? `<ul class="subtasks" role="list">${task.subtasks.map(s => subtaskHtml(task, s, owner)).join('')}</ul>` : ''}
    ${owner ? `<form class="subtask-add" novalidate>
        <input type="text" maxlength="${SUBTASK_LEN}" autocomplete="off"
               placeholder="${escAttr(t('tasks.subtaskPlaceholder'))}" aria-label="${escAttr(t('tasks.subtaskPlaceholder'))}">
        <button type="submit" class="btn btn-secondary">${iconSvg('icon-plus')} <span>${escHtml(t('tasks.addSubtask'))}</span></button>
      </form>` : ''}
    ${empty && !owner ? `<p class="task-line muted">${escHtml(t('tasks.noDetails'))}</p>` : ''}
    ${act && act.by !== me ? `<p class="task-line muted">${iconSvg('icon-users')}
        <span>${escHtml(t('tasks.lastChange', { by: act.by, when: relativeTime(act.at) }))}</span></p>` : ''}
    <div class="task-details-actions">${taskActionsHtml(task, owner)}</div>
  </div>`;
}

let _detailsSeq = 0;

/**
 * Jedna karta zadania — dla listy własnej i „Udostępnione dla mnie".
 * opts: { key, prio:{color,label}, cat:{icon,label}, owner, draggable, from }
 */
function buildTaskCard(task, opts) {
  const { key, prio, cat, owner, draggable, from } = opts;
  const open      = state.expanded.has(key);
  const detailsId = `task-details-${++_detailsSeq}`;
  const toggleAria = t(open ? 'tasks.collapseAria' : 'tasks.expandAria', { name: task.name });

  const li = document.createElement('li');
  // klasa pc-<kolor> ustawia --pc: kolor lewej krawędzi i badge'a priorytetu (kolor z białej listy, nie z danych)
  li.className  = ['task-item', task.done && 'done', open && 'expanded', prio.color && `pc-${prio.color}`].filter(Boolean).join(' ');
  li.dataset.id = key;
  li.setAttribute('role', 'listitem');

  li.innerHTML = `
    <div class="task-main">
      ${draggable ? `<button type="button" class="drag-handle" data-drag data-action="drag"
          aria-label="${escAttr(t('tasks.dragAria', { name: task.name }))}"
          title="${escAttr(t('tasks.dragTitle'))}">${iconSvg('icon-drag')}</button>` : ''}
      <button type="button" class="task-checkbox" data-action="toggle"
        aria-label="${escAttr(task.done ? t('tasks.toggleToActive') : t('tasks.toggleToDone'))}"
        title="${escAttr(task.done ? t('tasks.titleDone') : t('tasks.titleUndone'))}"
      >${task.done ? iconSvg('icon-check') : ''}</button>

      <div class="task-content">
        <button type="button" class="task-name" data-action="expand" aria-expanded="${open}">${escHtml(task.name)}</button>
        <div class="task-meta">
          <span class="badge badge-prio">${iconSvg('icon-dot')} ${escHtml(prio.label)}</span>
          <span class="badge badge-cat badge-category">${iconSvg(cat.icon)} ${escHtml(cat.label)}</span>
          ${indicatorsHtml(task)}
          ${owner && task.sharedWith?.length ? `<span class="badge badge-shared"
              title="${escAttr(task.sharedWith.join(', '))}">${iconSvg('icon-users')} ${task.sharedWith.length}<span class="sr-only"> ${escHtml(t('share.sharedBadgeAria', { n: task.sharedWith.length }))}</span></span>` : ''}
          ${from ? `<span class="task-from">${escHtml(t('share.from', { from }))}</span>` : ''}
          <span class="task-date">${escHtml(relativeTime(task.createdAt))}</span>
        </div>
      </div>

      <div class="task-actions">${taskActionsHtml(task, owner)}</div>
      <button type="button" class="task-btn task-expand" data-action="expand" aria-expanded="${open}"
              aria-label="${escAttr(toggleAria)}" title="${escAttr(toggleAria)}">${iconSvg(open ? 'icon-caret-up' : 'icon-caret-down')}</button>
    </div>
    ${open ? detailsHtml(task, owner, detailsId) : ''}
  `;
  return li;
}

/* ── Zachowanie focusu i wpisywanego tekstu między przerysowaniami (np. po synchronizacji) ── */
function snapshotListUi(list) {
  const drafts = new Map();
  list.querySelectorAll('.task-item .subtask-add input').forEach(input => {
    if (input.value) drafts.set(input.closest('.task-item').dataset.id, input.value);
  });

  // które karty już były na ekranie / były otwarte — tych nie animujemy ponownie
  const present = new Set([...list.children].map(li => li.dataset.id));
  const opened  = new Set([...list.querySelectorAll('.task-item.expanded')].map(li => li.dataset.id));

  const el = document.activeElement;
  const li = el && list.contains(el) ? el.closest('.task-item') : null;
  const focus = li && {
    key:    li.dataset.id,
    action: el.dataset.action || '',
    sid:    el.dataset.sid || '',
    cls:    el.classList.contains('task-expand') ? '.task-expand' : el.classList.contains('task-name') ? '.task-name' : '',
    input:  el.matches('.subtask-add input'),
  };
  return { drafts, focus, present, opened };
}

function restoreListUi(list, { drafts, focus, present, opened }) {
  const row = key => [...list.children].find(li => li.dataset.id === key);

  // przerysowanie po kliknięciu nie ma „wjeżdżać" całą listą — animują się tylko nowe karty i świeżo otwarte szczegóły
  [...list.children].forEach(li => {
    if (present.has(li.dataset.id)) li.style.animation = 'none';
    if (opened.has(li.dataset.id)) li.querySelector('.task-details')?.style.setProperty('animation', 'none');
  });

  drafts.forEach((value, key) => {
    const input = row(key)?.querySelector('.subtask-add input');
    if (input) input.value = value;
  });
  if (!focus) return;

  const li = row(focus.key);
  if (!li) return;
  let target = null;
  if (focus.input)       target = li.querySelector('.subtask-add input');
  else if (focus.sid)    target = [...li.querySelectorAll('[data-sid]')].find(b => b.dataset.sid === focus.sid && b.dataset.action === focus.action)
                               || li.querySelector('.subtask-add input');
  else if (focus.cls)    target = li.querySelector(focus.cls);
  else if (focus.action) target = li.querySelector(`.task-main [data-action="${focus.action}"]`);
  target?.focus({ preventScroll: true });
}

function toggleExpanded(key) {
  if (!state.expanded.delete(key)) state.expanded.add(key);
}

/* ── Podpunkty własnych zadań ───────────────────────────────── */
function addSubtask(taskId, value) {
  const task = state.tasks.find(x => x.id === taskId);
  const text = cleanText(value, SUBTASK_LEN);
  if (!task || !text) return false;
  if (task.subtasks.length >= SUBTASKS_MAX) {
    showToast(t('tasks.subtasksLimit', { max: SUBTASKS_MAX }), 'warning');
    return false;
  }
  editTask(taskId, { subtasks: [...task.subtasks, { id: newSubtaskId(), text }] });
  return true;
}

function toggleSubtask(taskId, subId) {
  const task = state.tasks.find(x => x.id === taskId);
  if (!task) return;
  const done = new Set(task.doneSubtasks);
  if (!done.delete(subId)) done.add(subId);
  editTask(taskId, { doneSubtasks: [...done] });
}

function removeSubtask(taskId, subId) {
  const task = state.tasks.find(x => x.id === taskId);
  if (!task) return;
  editTask(taskId, {
    subtasks:     task.subtasks.filter(s => s.id !== subId),
    doneSubtasks: task.doneSubtasks.filter(id => id !== subId),
  });
}

/* ── Edytor podpunktów w oknie edycji ───────────────────────── */
function subtaskEditorRow(sub = { id: '', text: '' }) {
  const row = document.createElement('div');
  row.className   = 'subtask-row';
  row.dataset.sid = sub.id;

  const input = document.createElement('input');
  input.type      = 'text';
  input.maxLength = SUBTASK_LEN;
  input.value     = sub.text;
  input.setAttribute('aria-label', t('tasks.subtaskPlaceholder'));
  input.placeholder = t('tasks.subtaskPlaceholder');

  const remove = document.createElement('button');
  remove.type      = 'button';
  remove.className = 'task-btn delete';
  remove.innerHTML = iconSvg('icon-x');
  remove.setAttribute('aria-label', t('tasks.removeSubtask', { name: sub.text || '…' }));
  remove.addEventListener('click', () => row.remove());

  row.append(input, remove);
  return row;
}

function renderSubtaskEditor(subtasks) {
  const box = document.getElementById('edit-subtasks');
  box.innerHTML = '';
  subtasks.forEach(s => box.appendChild(subtaskEditorRow(s)));
}

function readSubtaskEditor() {
  return [...document.querySelectorAll('#edit-subtasks .subtask-row')]
    .map(row => ({ id: row.dataset.sid || newSubtaskId(), text: cleanText(row.querySelector('input').value, SUBTASK_LEN) }))
    .filter(s => s.text)
    .slice(0, SUBTASKS_MAX);
}

function setupDetailsEvents() {
  // „Szczegóły" w formularzu dodawania
  const toggle = document.getElementById('details-toggle');
  const fields = document.getElementById('add-details');
  toggle.addEventListener('click', () => {
    fields.hidden = !fields.hidden;
    toggle.setAttribute('aria-expanded', String(!fields.hidden));
    if (!fields.hidden) document.getElementById('task-desc').focus();
  });

  // „Dodaj podpunkt" w oknie edycji
  document.getElementById('edit-add-subtask').addEventListener('click', () => {
    const box = document.getElementById('edit-subtasks');
    if (box.children.length >= SUBTASKS_MAX) {
      showToast(t('tasks.subtasksLimit', { max: SUBTASKS_MAX }), 'warning');
      return;
    }
    const row = box.appendChild(subtaskEditorRow());
    row.querySelector('input').focus();
  });
  // Enter w polu podpunktu dodaje następny zamiast zapisywać całe okno
  document.getElementById('edit-subtasks').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    document.getElementById('edit-add-subtask').click();
  });
}
