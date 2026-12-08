// Testy reguł bezpieczeństwa Firestore na lokalnym emulatorze (bez zależności npm).
// Uruchomienie:
//   firebase emulators:exec --only firestore --project demo-taskmanager "node tests/firestore-rules.test.mjs"

const PROJECT = 'demo-taskmanager';
const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const BASE = `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;

// Emulator przyjmuje niepodpisane tokeny, więc można udawać dowolne konto
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(uid, email, verified = true) {
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: uid, user_id: uid,
    iat: now, exp: now + 3600, email, email_verified: verified, firebase: { sign_in_provider: 'password' },
  })}.`;
}

const OWNER      = { uid: 'owner1',  email: 'owner@example.com'  };
const FRIEND     = { uid: 'friend1', email: 'friend@example.com' };
const FRIEND2    = { uid: 'friend2', email: 'second@example.com' };
const STRANGER   = { uid: 'x1',      email: 'stranger@example.com' };
const auth = u => token(u.uid, u.email, true);
const UNVERIFIED_FRIEND = token('fake1', FRIEND.email, false);   // ktoś zarejestrował się na cudzy adres

const enc = v => {
  if (v === null) return { nullValue: null };
  if (typeof v === 'string')  return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number')  return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v))       return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
};
const fields = o => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) });

async function call(method, url, tok, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { ok: res.ok, status: res.status, json: await res.json().catch(() => null) };
}
const doc    = path => `${BASE}/${path}`;
const get    = (path, tok) => call('GET', doc(path), tok);
const set    = (path, tok, data) => call('PATCH', doc(path), tok, fields(data));
const update = (path, tok, data) =>
  call('PATCH', `${doc(path)}?${Object.keys(data).map(k => `updateMask.fieldPaths=${k}`).join('&')}&currentDocument.exists=true`, tok, fields(data));
const del    = (path, tok) => call('DELETE', doc(path), tok);
const sharedQuery = (tok, email) => call('POST', `${BASE}:runQuery`, tok, {
  structuredQuery: {
    from: [{ collectionId: 'tasks', allDescendants: true }],
    ...(email ? { where: { fieldFilter: { field: { fieldPath: 'sharedWith' }, op: 'ARRAY_CONTAINS', value: { stringValue: email } } } } : {}),
  },
});

let passed = 0, failed = 0;
async function expect(name, wanted, promise, check) {
  const r = await promise;
  const allowed = r.ok;
  const good = (allowed === (wanted === 'allow')) && (!check || check(r));
  if (good) passed++; else failed++;
  console.log(`${good ? 'OK  ' : 'FAIL'} [${wanted}] ${name}${good ? '' : `  → HTTP ${r.status} ${JSON.stringify(r.json)?.slice(0, 200)}`}`);
}
const docsIn = r => (r.json || []).filter(x => x.document).length;

const OT = `users/${OWNER.uid}/tasks`;
const base = { id: 't1', name: 'Wspólne zadanie', done: false, createdAt: 1, description: 'opis', doneSubtasks: [] };
const info = { ownerName: 'Właściciel', ownerEmail: OWNER.email };

await call('DELETE', `http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`);

console.log('— właściciel (zachowanie bez zmian) —');
await expect('właściciel tworzy zadanie',               'allow', set(`${OT}/t1`, auth(OWNER), base));
await expect('właściciel tworzy drugie, prywatne',      'allow', set(`${OT}/private`, auth(OWNER), { ...base, id: 'private' }));
await expect('właściciel zapisuje ustawienia',          'allow', set(`users/${OWNER.uid}`, auth(OWNER), { darkMode: true }));
await expect('właściciel czyta swoje zadanie',          'allow', get(`${OT}/t1`, auth(OWNER)));
await expect('obcy czyta cudze zadanie',                'deny',  get(`${OT}/t1`, auth(STRANGER)));
await expect('obcy nadpisuje cudze zadanie',            'deny',  set(`${OT}/t1`, auth(STRANGER), base));
await expect('obcy zapisuje cudze ustawienia',          'deny',  set(`users/${OWNER.uid}`, auth(STRANGER), { darkMode: false }));
await expect('niezalogowany czyta zadanie',             'deny',  get(`${OT}/t1`, null));

console.log('— udostępnianie przez właściciela —');
await expect('bez shareInfo',                           'deny',  update(`${OT}/t1`, auth(OWNER), { sharedWith: [FRIEND.email] }));
await expect('podszycie się pod cudzy adres',           'deny',  update(`${OT}/t1`, auth(OWNER), { sharedWith: [FRIEND.email], shareInfo: { ownerName: 'Szef', ownerEmail: 'szef@example.com' } }));
await expect('21 odbiorców',                            'deny',  update(`${OT}/t1`, auth(OWNER), { sharedWith: Array.from({ length: 21 }, (_, i) => `u${i}@example.com`), shareInfo: info }));
await expect('niezweryfikowany właściciel udostępnia',  'deny',  update(`${OT}/t1`, token(OWNER.uid, OWNER.email, false), { sharedWith: [FRIEND.email], shareInfo: info }));
await expect('poprawne udostępnienie 2 osobom',         'allow', update(`${OT}/t1`, auth(OWNER), { sharedWith: [FRIEND.email, FRIEND2.email], shareInfo: info }));

console.log('— odbiorca: odczyt —');
await expect('odbiorca czyta udostępnione',             'allow', get(`${OT}/t1`, auth(FRIEND)));
await expect('zapytanie „udostępnione dla mnie”',       'allow', sharedQuery(auth(FRIEND), FRIEND.email), r => docsIn(r) === 1);
await expect('wielkość liter w adresie bez znaczenia',  'allow', get(`${OT}/t1`, token(FRIEND.uid, 'Friend@Example.com')));
await expect('zapytanie o cudzy adres',                 'deny',  sharedQuery(auth(FRIEND), STRANGER.email));
await expect('zapytanie bez filtra (wszystkie zadania)','deny',  sharedQuery(auth(FRIEND), null));
await expect('obcy: jego lista jest pusta',             'allow', sharedQuery(auth(STRANGER), STRANGER.email), r => docsIn(r) === 0);
await expect('niezweryfikowane konto na cudzy adres',   'deny',  get(`${OT}/t1`, UNVERIFIED_FRIEND));
await expect('niezweryfikowane: zapytanie',             'deny',  sharedQuery(UNVERIFIED_FRIEND, FRIEND.email));
await expect('odbiorca czyta INNE zadanie właściciela', 'deny',  get(`${OT}/private`, auth(FRIEND)));
await expect('odbiorca czyta ustawienia właściciela',   'deny',  get(`users/${OWNER.uid}`, auth(FRIEND)));

console.log('— odbiorca: zmiany —');
const activity = by => ({ by, at: 123 });
await expect('odhacza zadanie i podpunkt',              'allow', update(`${OT}/t1`, auth(FRIEND), { done: true, doneSubtasks: ['s1'], lastActivity: activity(FRIEND.email) }));
await expect('podpisuje zmianę cudzym adresem',         'deny',  update(`${OT}/t1`, auth(FRIEND), { done: false, lastActivity: activity(OWNER.email) }));
await expect('dokleja śmieci do lastActivity',          'deny',  update(`${OT}/t1`, auth(FRIEND), { done: false, lastActivity: { ...activity(FRIEND.email), extra: 'x' } }));
await expect('zmienia nazwę',                           'deny',  update(`${OT}/t1`, auth(FRIEND), { name: 'Zhakowane' }));
await expect('zmienia opis przy okazji odhaczania',     'deny',  update(`${OT}/t1`, auth(FRIEND), { done: false, description: 'x', lastActivity: activity(FRIEND.email) }));
await expect('dodaje kolejnego odbiorcę',               'deny',  update(`${OT}/t1`, auth(FRIEND), { sharedWith: [FRIEND.email, FRIEND2.email, STRANGER.email] }));
await expect('usuwa innego odbiorcę',                   'deny',  update(`${OT}/t1`, auth(FRIEND), { sharedWith: [FRIEND.email] }));
await expect('kasuje zadanie',                          'deny',  del(`${OT}/t1`, auth(FRIEND)));
await expect('tworzy zadanie u właściciela',            'deny',  set(`${OT}/t9`, auth(FRIEND), base));
await expect('obcy odhacza cudze zadanie',              'deny',  update(`${OT}/t1`, auth(STRANGER), { done: false, lastActivity: activity(STRANGER.email) }));
// pole wymienione w masce, a nieobecne w danych = usunięcie pola
const leave = (tok, sharedWith) => call('PATCH', `${doc(`${OT}/t1`)}?updateMask.fieldPaths=sharedWith&updateMask.fieldPaths=lastActivity&currentDocument.exists=true`, tok, fields({ sharedWith }));
await expect('drugi odbiorca kasuje CUDZY wpis o zmianie', 'deny',  leave(auth(FRIEND2), [FRIEND.email]));
await expect('usuwa SIEBIE i swój wpis o zmianie',      'allow', leave(auth(FRIEND), [FRIEND2.email]));
await expect('po odejściu nie ma śladu jego adresu',    'allow', get(`${OT}/t1`, auth(OWNER)), r => !JSON.stringify(r.json).includes(FRIEND.email));
await expect('po usunięciu siebie nie ma dostępu',      'deny',  get(`${OT}/t1`, auth(FRIEND)));
await expect('drugi odbiorca nadal ma dostęp',          'allow', get(`${OT}/t1`, auth(FRIEND2)));

console.log('— cofnięcie i usunięcie —');
await expect('właściciel zmienia treść udostępnionego', 'allow', update(`${OT}/t1`, auth(OWNER), { name: 'Nowa nazwa' }));
await expect('właściciel cofa udostępnienie',           'allow', update(`${OT}/t1`, auth(OWNER), { sharedWith: [] }));
await expect('po cofnięciu brak dostępu',               'deny',  get(`${OT}/t1`, auth(FRIEND2)));
await expect('właściciel usuwa zadanie',                'allow', del(`${OT}/t1`, auth(OWNER)));

console.log(`\n${passed} OK, ${failed} FAIL`);
process.exit(failed ? 1 : 0);
