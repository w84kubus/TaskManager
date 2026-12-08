'use strict';

/* ============================================================
   UDOSTĘPNIANIE ZADAŃ PO E-MAILU
   Zadanie zostaje u właściciela (users/{uid}/tasks/{id}) z polem `sharedWith`.
   Odbiorca znajduje je zapytaniem po wszystkich kolekcjach „tasks" i może tylko odhaczać
   (zadanie, podpunkty) albo usunąć je ze swojej listy — pilnują tego reguły w firestore.rules.
   ============================================================ */
const SHARE_MAX = 20;
const APP_URL   = 'https://w84kubus.github.io/TaskManager/';

function canShare() {
  return Boolean(_db && state.currentUser && state.currentUser.provider !== 'guest');
}

function myEmail() {
  return (state.currentUser?.email || '').toLowerCase();
}

/** Dane dla odbiorcy: kto udostępnia i jak wyglądają priorytet/kategoria właściciela (odbiorca nie ma do nich dostępu). */
function buildShareInfo(task) {
  const prio = listItem('priorities', task.priority);
  const cat  = listItem('categories', task.category);
  return {
    ownerName:     cleanText(state.currentUser?.name, 80),
    ownerEmail:    myEmail(),
    priorityName:  prio?.name  || null,     // null = wbudowana pozycja, odbiorca tłumaczy ją po swojemu
    priorityColor: prio?.color || null,
    categoryName:  cat?.name   || null,
    categoryIcon:  cat?.icon   || null,
  };
}

// Reguły wymagają zweryfikowanego adresu w tokenie; zaraz po weryfikacji token bywa jeszcze stary
async function ensureVerifiedToken() {
  const user = _auth?.currentUser;
  if (!user) return;
  const result = await user.getIdTokenResult();
  if (!result.claims.email_verified && user.emailVerified) await user.getIdToken(true);
}

/* ── Nasłuch „Udostępnione dla mnie" ────────────────────────── */
let _sharedUnsubscribe = null;
let _sharedGeneration  = 0;

function normalizeShared(snap) {
  const data = snap.data();
  const task = normalizeTask(data);
  if (!task) return null;
  const info = data.shareInfo || {};
  const text = (value, max) => (typeof value === 'string' ? cleanText(value, max) : '');
  task.path = snap.ref.path;
  task.shareInfo = {
    ownerName:     text(info.ownerName, 80),
    ownerEmail:    text(info.ownerEmail, 200),
    priorityName:  text(info.priorityName, 24) || null,
    priorityColor: PRIORITY_COLORS.includes(info.priorityColor) ? info.priorityColor : null,
    categoryName:  text(info.categoryName, 24) || null,
    categoryIcon:  CATEGORY_ICONS.includes(info.categoryIcon) ? info.categoryIcon : null,
  };
  return task;
}

function stopSharedListener() {
  _sharedGeneration++;
  if (_sharedUnsubscribe) { _sharedUnsubscribe(); _sharedUnsubscribe = null; }
}

function resetShared() {
  stopSharedListener();
  state.shared       = [];
  state.sharedStatus = 'idle';
  state.tasksTab     = 'mine';
}

async function startSharedListener() {
  stopSharedListener();
  if (!canShare()) return;
  const generation = _sharedGeneration;
  state.sharedStatus = 'loading';
  renderSharedViews();

  try { await ensureVerifiedToken(); } catch (e) { console.warn('[Share] token:', e); }
  if (generation !== _sharedGeneration) return;          // w międzyczasie wylogowano / przełączono konto

  const email = myEmail();
  const uid   = state.currentUser.uid;
  let first   = true;

  _sharedUnsubscribe = _db.collectionGroup('tasks').where('sharedWith', 'array-contains', email).onSnapshot(snap => {
    const known = new Set(state.shared.map(s => s.path));
    state.shared = snap.docs
      .filter(d => d.ref.parent.parent?.id !== uid)
      .map(normalizeShared)
      .filter(Boolean);
    state.sharedStatus = 'ready';

    if (!first) {
      state.shared.filter(s => !known.has(s.path)).forEach(s =>
        showToast(t('toast.incoming', { from: s.shareInfo.ownerEmail, name: s.name }), 'success', 5000));
    }
    first = false;
    renderSharedViews();
  }, err => {
    // brak reguł / indeksu w projekcie Firebase albo brak uprawnień
    console.warn('[Share] listener:', err);
    state.shared       = [];
    state.sharedStatus = 'unavailable';
    renderSharedViews();
  });
}

/* ── Lista odbiorcy ─────────────────────────────────────────── */
function sharedLabel(kind, task) {
  const info = task.shareInfo;
  const own  = kind === 'priorities' ? info.priorityName : info.categoryName;
  const id   = kind === 'priorities' ? task.priority : task.category;
  if (own) return own;
  return isBuiltinId(kind, id) ? t(`${LIST_KIND[kind].labelDict}.${id}`) : t('lists.unknown');
}

function visibleShared() {
  let list = [...state.shared];
  if (state.filter === 'active') list = list.filter(x => !x.done);
  if (state.filter === 'done')   list = list.filter(x =>  x.done);
  const q = state.search.trim().toLowerCase();
  if (q) list = list.filter(x => taskMatches(x, q));

  // najpierw bliższe terminy, potem nowsze; ukończone na końcu
  return list.sort((a, b) => (a.done - b.done)
    || (a.dueDate || '9999').localeCompare(b.dueDate || '9999')
    || b.createdAt - a.createdAt);
}

function renderSharedList() {
  const ul = document.getElementById('shared-list');
  const ui = snapshotListUi(ul);
  ul.innerHTML = '';

  visibleShared().forEach(task => {
    const builtinColor = DEFAULT_PRIORITIES.find(p => p.id === task.priority)?.color;
    const builtinIcon  = DEFAULT_CATEGORIES.find(c => c.id === task.category)?.icon;
    ul.appendChild(buildTaskCard(task, {
      key:   task.path,
      prio:  { color: task.shareInfo.priorityColor || builtinColor, label: sharedLabel('priorities', task) },
      cat:   { icon: task.shareInfo.categoryIcon || builtinIcon || 'icon-package', label: sharedLabel('categories', task) },
      owner: false,
      from:  task.shareInfo.ownerName ? `${task.shareInfo.ownerName} (${task.shareInfo.ownerEmail})` : task.shareInfo.ownerEmail,
    }));
  });
  restoreListUi(ul, ui);
}

/** Zakładki „Moje / Udostępnione dla mnie" i wszystko, co od nich zależy. */
function renderSharedViews() {
  const tabs = document.getElementById('tasks-tabs');
  if (!tabs) return;
  const available = canShare();
  if (!available) state.tasksTab = 'mine';
  const shared = state.tasksTab === 'shared';

  tabs.hidden = !available;
  tabs.querySelectorAll('[data-tasks-tab]').forEach(btn => {
    const on = btn.dataset.tasksTab === state.tasksTab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  const count = document.getElementById('shared-count');
  const open  = state.shared.filter(s => !s.done).length;
  count.textContent = open;
  count.hidden      = open === 0;

  document.getElementById('task-form').hidden    = shared;
  document.getElementById('sort-select').hidden  = shared;
  document.querySelector('.attr-filters').hidden = shared;
  document.getElementById('task-list').hidden    = shared;
  document.getElementById('shared-list').hidden  = !shared;

  // nagłówek widoku odpowiada temu, czyje zadania widać
  document.querySelector('#tasks .view-header h1').textContent = t(shared ? 'share.tabShared' : 'tasks.title');
  document.querySelector('#tasks .view-header .subtitle').textContent = t(shared ? 'share.subtitle' : 'tasks.subtitle');

  if (shared) renderSharedList();
  renderEmptyState();
}

function renderEmptyState() {
  const box    = document.getElementById('empty-state');
  const title  = document.getElementById('empty-title');
  const hint   = document.getElementById('empty-hint');
  const shared = state.tasksTab === 'shared';
  const count  = shared ? visibleShared().length : getVisibleTasks().length;

  box.hidden = count > 0;
  if (count > 0) return;

  let titleKey = 'tasks.emptyTitle', hintKey = 'tasks.emptyHint';
  if (shared) {
    if (state.sharedStatus === 'loading')          { titleKey = 'share.loading';       hintKey = null; }
    else if (state.sharedStatus === 'unavailable') { titleKey = 'share.unavailable';   hintKey = 'share.unavailableHint'; }
    else if (state.shared.length)                  { titleKey = 'share.emptyFiltered'; hintKey = null; }
    else                                           { titleKey = 'share.emptyTitle';    hintKey = 'share.emptyHint'; }
  }
  title.textContent = t(titleKey);
  hint.textContent  = hintKey ? t(hintKey, { email: myEmail() }) : '';
}

/* ── Działania odbiorcy ─────────────────────────────────────── */
function updateShared(path, patch) {
  return _db.doc(path)
    .update({ ...patch, lastActivity: { by: myEmail(), at: Date.now() } })
    .catch(err => {
      console.warn('[Share] update:', err);
      showToast(t('share.errWrite'), 'error');
    });
}

// Zmiana zdejmująca mnie z udostępnienia; kasuje też mój adres z wpisu o ostatniej zmianie
function leavePatch(lastActivity) {
  const { FieldValue } = firebase.firestore;
  const patch = { sharedWith: FieldValue.arrayRemove(myEmail()) };
  if (lastActivity?.by === myEmail()) patch.lastActivity = FieldValue.delete();
  return patch;
}

function leaveShared(path) {
  const task = state.shared.find(s => s.path === path);
  if (!task) return;
  openConfirm(t('share.leaveTitle'), t('share.leaveMsg', { name: task.name }), () => {
    const current = state.shared.find(s => s.path === path) || task;
    _db.doc(path).update(leavePatch(current.lastActivity))
      .then(() => showToast(t('toast.left'), 'warning'))
      .catch(err => { console.warn('[Share] leave:', err); showToast(t('share.errWrite'), 'error'); });
    state.expanded.delete(path);
  });
}

/** Przy usuwaniu konta: zdejmij swój adres z cudzych udostępnień (RODO). */
async function leaveAllShares() {
  if (!canShare()) return;
  try {
    const snap = await _db.collectionGroup('tasks').where('sharedWith', 'array-contains', myEmail()).get();
    await Promise.all(snap.docs.map(d => d.ref.update(leavePatch(d.data().lastActivity))));
  } catch (e) {
    console.warn('[Share] leaveAll:', e);
  }
}

/* ── Okno „Udostępnij" ──────────────────────────────────────── */
let _shareTaskId = null;

function openShareModal(taskId) {
  const task = state.tasks.find(x => x.id === taskId);
  if (!task) return;
  _shareTaskId = taskId;

  const input = document.getElementById('share-email');
  input.value = '';
  clearError(input, document.getElementById('share-email-error'));
  document.getElementById('share-modal').hidden = false;
  renderShareModal();
  (canShare() ? input : document.getElementById('share-login')).focus();
}

function closeShareModal() {
  document.getElementById('share-modal').hidden = true;
  _shareTaskId = null;
}

function renderShareModal() {
  const task = state.tasks.find(x => x.id === _shareTaskId);
  if (!task) { closeShareModal(); return; }

  document.getElementById('share-task-name').textContent = task.name;
  document.getElementById('share-guest').hidden = canShare();
  document.getElementById('share-body').hidden  = !canShare();

  const list = document.getElementById('share-list');
  const recipients = task.sharedWith || [];
  list.innerHTML = '';

  if (!recipients.length) {
    const li = document.createElement('li');
    li.className   = 'share-none';
    li.textContent = t('share.none');
    list.appendChild(li);
    return;
  }

  recipients.forEach(email => {
    const li = document.createElement('li');
    const mail = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(t('share.mailSubject'))}`
               + `&body=${encodeURIComponent(t('share.mailBody', { name: task.name, email, url: APP_URL }))}`;
    li.innerHTML = `
      <span class="share-email">${escHtml(email)}</span>
      <a class="task-btn" href="${escAttr(mail)}" title="${escAttr(t('share.mail'))}"
         aria-label="${escAttr(t('share.mailAria', { email }))}">${iconSvg('icon-mail')}</a>
      <button type="button" class="task-btn delete" data-email="${escAttr(email)}" title="${escAttr(t('share.remove'))}"
         aria-label="${escAttr(t('share.removeAria', { email }))}">${iconSvg('icon-x')}</button>
    `;
    list.appendChild(li);
  });
}

function validateRecipient(task, email) {
  if (!EMAIL_REGEX.test(email) || email.length > 200)  return t('share.errInvalid');
  if (email === myEmail())                             return t('share.errSelf');
  if (task.sharedWith?.includes(email))                return t('share.errDuplicate');
  if ((task.sharedWith?.length || 0) >= SHARE_MAX)     return t('share.errLimit', { max: SHARE_MAX });
  if (!navigator.onLine)                               return t('share.errOffline');
  return null;
}

async function addRecipient() {
  const input = document.getElementById('share-email');
  const error = document.getElementById('share-email-error');
  const btn   = document.getElementById('share-submit');
  const task  = state.tasks.find(x => x.id === _shareTaskId);
  if (!task || !canShare() || btn.disabled) return;

  const email = input.value.trim().toLowerCase();
  const problem = validateRecipient(task, email);
  if (problem) { setError(input, error, problem); input.focus(); return; }
  clearError(input, error);

  btn.disabled    = true;
  btn.textContent = t('share.submitting');
  const sharedWith = [...(task.sharedWith || []), email];

  try {
    await ensureVerifiedToken();
    // Cały dokument: zadanie mogło jeszcze nie trafić do chmury
    const updated = { ...task, sharedWith, shareInfo: buildShareInfo(task) };
    await tasksCol().doc(task.id).set(updated);

    const current = state.tasks.find(x => x.id === task.id);
    if (current) Object.assign(current, { sharedWith, shareInfo: updated.shareInfo });
    saveState();
    input.value = '';
    showToast(t('toast.shared', { email }), 'success');
  } catch (e) {
    console.warn('[Share] add:', e);
    setError(input, error, t('share.errFailed'));
  } finally {
    btn.disabled    = false;
    btn.textContent = t('share.submit');
    renderTaskList();
    if (_shareTaskId) renderShareModal();
  }
}

function removeRecipient(email) {
  const task = state.tasks.find(x => x.id === _shareTaskId);
  if (!task || !task.sharedWith) return;
  const rest = task.sharedWith.filter(e => e !== email);

  const patch = { sharedWith: rest };
  if (rest.length) {
    task.sharedWith = rest;
  } else {
    delete task.sharedWith;
    delete task.shareInfo;
    delete task.lastActivity;
    patch.shareInfo    = firebase.firestore.FieldValue.delete();
    patch.lastActivity = firebase.firestore.FieldValue.delete();
  }
  tasksCol()?.doc(task.id).update(patch).catch(e => {
    console.warn('[Share] remove:', e);
    showToast(t('share.errWrite'), 'error');
  });

  saveState();
  renderTaskList();
  renderShareModal();
  showToast(t('toast.unshared', { email }), 'warning');
}

function setupSharingEvents() {
  document.getElementById('tasks-tabs').addEventListener('click', e => {
    const btn = e.target.closest('[data-tasks-tab]');
    if (!btn) return;
    state.tasksTab = btn.dataset.tasksTab;
    renderTaskList();
  });

  document.getElementById('shared-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    const key = btn?.closest('.task-item')?.dataset.id;
    const task = state.shared.find(s => s.path === key);
    if (!task) return;

    switch (btn.dataset.action) {
      case 'expand':
        toggleExpanded(key);
        renderSharedList();
        break;
      case 'toggle':
        updateShared(key, { done: !task.done });
        break;
      case 'subtask': {
        const done = new Set(task.doneSubtasks);
        if (!done.delete(btn.dataset.sid)) done.add(btn.dataset.sid);
        updateShared(key, { doneSubtasks: [...done] });
        break;
      }
      case 'leave':
        leaveShared(key);
        break;
    }
  });

  document.getElementById('share-form').addEventListener('submit', e => {
    e.preventDefault();
    addRecipient();
  });
  document.getElementById('share-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-email]');
    if (btn) removeRecipient(btn.dataset.email);
  });
  document.getElementById('share-close').addEventListener('click', closeShareModal);
  document.getElementById('share-overlay').addEventListener('click', closeShareModal);
  document.getElementById('share-login').addEventListener('click', () => {
    closeShareModal();
    document.getElementById('guest-banner-login').click();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.getElementById('share-modal').hidden) closeShareModal();
  });
}
