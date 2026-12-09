import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { handle } from '../src/index.js';
const require = createRequire(import.meta.url);

function makeDB() {
  const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  return { raw: db, prepare: sql => { let a = []; const o = { bind: (...x) => { a = x; return o; }, run: async () => { db.prepare(sql).run(...a); return {}; }, first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }) }; return o; } };
}
const sentMail = [];
function device(env) { // one browser: its own localStorage, talking to the Worker in-process
  const store = {};
  const root = { UNPAIDLY_API: 'https://api', location: { hash: '', pathname: '/', search: '' }, history: { replaceState() {} },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    fetch: async (u, init) => { const r = await handle(new Request(u, init), env); return { status: r.status, json: () => r.json() }; } };
  delete require.cache[require.resolve('../../sync.js')];
  const g = globalThis; const keep = g.window; g.window = root;
  // module reads `window` at load time
  const S = require('../../sync.js'); g.window = keep; return { root, S, store };
}
const origFetch = globalThis.fetch;
globalThis.fetch = async (u, init) => { if (String(u).includes('brevo')) { sentMail.push(JSON.parse(init.body)); return { ok: true, status: 201 }; } return origFetch(u, init); };
const mkEnv = () => ({ DB: makeDB(), BREVO_API_KEY: 'k', FROM_EMAIL: 'a@b.co', APP_URL: 'https://x/', ALLOWED_ORIGIN: '*' });
async function signIn(d, email) {
  sentMail.length = 0; assert.ok((await d.S.signIn(email)).ok);
  d.root.location.hash = '#login=' + sentMail[0].textContent.match(/#login=([0-9a-f]+)/)[1];
  assert.ok((await d.S.completeLoginFromUrl()).ok);
}
const inv = (id, extra = {}) => ({ id, client: 'Bob', email: 'bob@x.com', phone: '', num: 'N' + id, amt: '10', cur: 'USD', due: '2020-01-01', link: 'https://pay', me: 'Sam', lang: 'en', paid: false, ...extra });

test('signed out: nothing is sent', async () => {
  const d = device(mkEnv()); assert.equal((await d.S.syncNow()).error, 'signed_out'); assert.equal(d.S.isSignedIn(), false);
});

test('two devices converge, edits and deletes propagate', async () => {
  const env = mkEnv(); const a = device(env), b = device(env);
  await signIn(a, 'u@x.com'); await signIn(b, 'u@x.com');
  a.root.localStorage.setItem('ic_invoices_v1', JSON.stringify([inv('1'), inv('2')]));
  assert.equal((await a.S.syncNow()).total, 2);
  const rb = await b.S.syncNow(); assert.equal(rb.total, 2); assert.equal(JSON.parse(b.store.ic_invoices_v1)[0].email, 'bob@x.com');
  // b marks paid, a gets it
  const lb = JSON.parse(b.store.ic_invoices_v1); lb[0].paid = true; b.store.ic_invoices_v1 = JSON.stringify(lb);
  await b.S.syncNow(); await a.S.syncNow();
  assert.equal(JSON.parse(a.store.ic_invoices_v1).find(x => x.id === '1').paid, true);
  // a deletes 2, b loses it
  a.store.ic_invoices_v1 = JSON.stringify(JSON.parse(a.store.ic_invoices_v1).filter(x => x.id !== '2'));
  await a.S.syncNow(); await b.S.syncNow();
  assert.deepEqual(JSON.parse(b.store.ic_invoices_v1).map(x => x.id), ['1']);
});

test('free plan limit: sixth open invoice is rejected and reported', async () => {
  const env = mkEnv(); const a = device(env); await signIn(a, 'f@x.com');
  a.store.ic_invoices_v1 = JSON.stringify([1, 2, 3, 4, 5, 6].map(i => inv(String(i))));
  const r = await a.S.syncNow(); assert.deepEqual(r.rejected, ['6']); assert.equal(r.limit, 5);
});

test('autoSend schedules reminders; delete account wipes server and session', async () => {
  const env = mkEnv(); const a = device(env); await signIn(a, 'g@x.com');
  a.store.ic_invoices_v1 = JSON.stringify([inv('1')]);
  const r = await a.S.autoSend('1'); assert.ok(r.ok && r.scheduled >= 1);
  assert.ok(env.DB.raw.prepare("SELECT COUNT(*) c FROM reminders").get().c >= 1);
  assert.ok((await a.S.deleteAccount()).ok);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) c FROM users').get().c, 0); assert.equal(a.S.isSignedIn(), false);
});

test('login token is removed from the URL after use', async () => {
  const env = mkEnv(); const a = device(env); let replaced = false; a.root.history.replaceState = () => { replaced = true; };
  await signIn(a, 'h@x.com'); assert.ok(replaced);
});

test('more than 12 invoices: the client sends chunks of 12 and all of them sync (no starvation)', async () => {
  const env = mkEnv(); const a = device(env), b = device(env);
  await signIn(a, 'big@x.com'); await signIn(b, 'big@x.com');
  const list = Array.from({ length: 30 }, (_, i) => inv(String(i + 1), { paid: true }));
  a.store.ic_invoices_v1 = JSON.stringify(list);
  assert.equal((await a.S.syncNow()).total, 30);
  assert.equal((await b.S.syncNow()).total, 30);
});
