'use strict';

/* ============================================================
   RĘCZNA KOLEJNOŚĆ ZADAŃ — przeciąganie (mysz i dotyk) + klawiatura
   ============================================================ */

// Ranga: mniejsza = wyżej. Zadania bez `order` (np. nowe) mają -createdAt, czyli trafiają na górę, od najnowszych.
function taskRank(task) {
  return Number.isFinite(task.order) ? task.order : -task.createdAt;
}

function compareManual(a, b) {
  return taskRank(a) - taskRank(b) || b.createdAt - a.createdAt || a.id.localeCompare(b.id);
}

/**
 * Wstawia zadanie tuż po `prevId` (albo tuż przed `nextId`) w pełnej kolejności — także gdy lista jest
 * przefiltrowana. Zwykle zmienia się jedna liczba; gdy między sąsiadami nie ma miejsca, numerujemy od nowa.
 */
function moveTask(id, prevId, nextId) {
  const ordered = [...state.tasks].sort(compareManual);
  const moved   = ordered.find(x => x.id === id);
  if (!moved) return;
  const rest = ordered.filter(x => x.id !== id);

  const anchor = rest.findIndex(x => x.id === (prevId || nextId));
  if (anchor === -1) return;
  const index = prevId ? anchor + 1 : anchor;

  const before = rest[index - 1];
  const after  = rest[index];
  const order  = before && after ? (taskRank(before) + taskRank(after)) / 2
               : before ? taskRank(before) + 1000
               : taskRank(after) - 1000;

  const fits = (!before || order > taskRank(before)) && (!after || order < taskRank(after));
  if (fits) {
    moved.order = order;
    firestorePatchTask(moved, ['order']);
  } else {
    rest.splice(index, 0, moved);
    rest.forEach((task, i) => {
      if (task.order === i * 1000) return;
      task.order = i * 1000;
      firestorePatchTask(task, ['order']);
    });
  }
  saveState();
}

/* ── Przeciąganie ───────────────────────────────────────────── */
let _drag = null;   // { li, handle, pointerId, changed }

function isDragging() { return _drag !== null; }

const sameGroup = (a, b) => a.classList.contains('done') === b.classList.contains('done');

function onDragStart(e) {
  const handle = e.target.closest('[data-drag]');
  if (!handle || e.button !== 0 || _drag) return;
  e.preventDefault();

  const li = handle.closest('.task-item');
  _drag = { li, handle, pointerId: e.pointerId, changed: false };
  li.classList.add('dragging');
  handle.focus({ preventScroll: true });
  try { handle.setPointerCapture(e.pointerId); } catch { /* brak przechwytywania — wystarczą zdarzenia window */ }

  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragEnd);
  window.addEventListener('pointercancel', cancelDrag);
}

function onDragMove(e) {
  if (!_drag || e.pointerId !== _drag.pointerId) return;
  const { li } = _drag;
  const middle = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };

  // Przesuwamy SĄSIADÓW, a nie trzymaną kartę — element z przechwyconym wskaźnikiem zostaje w DOM
  let prev = li.previousElementSibling;
  while (prev && sameGroup(prev, li) && e.clientY < middle(prev)) {
    li.after(prev);
    _drag.changed = true;
    prev = li.previousElementSibling;
  }
  let next = li.nextElementSibling;
  while (next && sameGroup(next, li) && e.clientY > middle(next)) {
    li.before(next);
    _drag.changed = true;
    next = li.nextElementSibling;
  }

  // przewijanie przy krawędziach ekranu ('instant', bo CSS włącza płynne przewijanie, które by je dławiło)
  if (e.clientY < 90) window.scrollBy({ top: -14, behavior: 'instant' });
  else if (e.clientY > window.innerHeight - 70) window.scrollBy({ top: 14, behavior: 'instant' });
}

function endDragListeners() {
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragEnd);
  window.removeEventListener('pointercancel', cancelDrag);
}

function onDragEnd(e) {
  if (!_drag || e.pointerId !== _drag.pointerId) return;
  const { li, changed } = _drag;
  endDragListeners();
  _drag = null;

  if (changed) {
    const prev = li.previousElementSibling, next = li.nextElementSibling;
    moveTask(li.dataset.id,
      prev && sameGroup(prev, li) ? prev.dataset.id : null,
      next && sameGroup(next, li) ? next.dataset.id : null);
    announceMove(li.dataset.id);
  }
  renderTaskList();
  focusHandle(li.dataset.id);
}

function cancelDrag() {
  if (!_drag) return;
  const id = _drag.li.dataset.id;
  endDragListeners();
  _drag = null;
  renderTaskList();
  focusHandle(id);
}

/* ── Klawiatura: strzałki na uchwycie ───────────────────────── */
function focusHandle(id) {
  [...document.querySelectorAll('#task-list .task-item')]
    .find(li => li.dataset.id === id)?.querySelector('[data-drag]')?.focus({ preventScroll: true });
}

function announceMove(id) {
  const visible = getVisibleTasks();
  const index   = visible.findIndex(x => x.id === id);
  if (index === -1) return;
  document.getElementById('reorder-status').textContent =
    t('tasks.movedAnnounce', { name: visible[index].name, pos: index + 1, total: visible.length });
}

function onHandleKey(e) {
  if (!e.target.matches('[data-drag]') || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();

  const li = e.target.closest('.task-item');
  const up = e.key === 'ArrowUp';
  const neighbor = up ? li.previousElementSibling : li.nextElementSibling;
  if (!neighbor || !sameGroup(neighbor, li)) return;

  const id = li.dataset.id;
  moveTask(id, up ? null : neighbor.dataset.id, up ? neighbor.dataset.id : null);
  renderTaskList();
  focusHandle(id);
  announceMove(id);
}

function setupReorder() {
  const list = document.getElementById('task-list');
  list.addEventListener('pointerdown', onDragStart);
  list.addEventListener('keydown', onHandleKey);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cancelDrag(); });
}
