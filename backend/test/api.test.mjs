import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { linkAllowed, handle, runDueReminders, scheduleInvoice, reminderText, safeLink, clean, FREE_INVOICE_LIMIT, MAX_SYNC_INVOICES, RUN_LIMIT } from '../src/index.js';

// Minimal D1 shim over node:sqlite
function makeDB() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const prep = sql => {
    let args = [];
    const o = {
      bind: (...a) => { args = a; return o; },
      run: async () => { db.prepare(sql).run(...args); return {}; },
      first: async () => db.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...args) }),
    };
    return o;
  };
  return { prepare: prep, raw: db };
}
const sent = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, init) => {
  if (String(u).includes('brevo')) { const b = JSON.parse(init.body); sent.push(b); return { ok: !globalThis.__failMail, status: globalThis.__failMail ? 500 : 201 }; }
  return realFetch(u, init);
};
const env = () => ({ DB: makeDB(), BREVO_API_KEY: 'k', FROM_EMAIL: 'a@b.co', APP_URL: 'https://x/#', ALLOWED_ORIGIN: 'https://x', UNSUB_SECRET: 'test-secret-0123456789' });
const call = (e, method, path, body, tok) => handle(new Request('https://api' + path, {
  method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) },
  body: body ? JSON.stringify(body) : undefined }), e).then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

async function login(e, email = 'me@x.com') {
  sent.length = 0;
  assert.equal((await call(e, 'POST', '/api/auth/request', { email })).status, 200);
  const token = sent[0].textContent.match(/#login=([0-9a-f]+)/)[1];
  const v = await call(e, 'POST', '/api/auth/verify', { token });
  assert.equal(v.status, 200);
  return { session: v.body.session, token };
}

test('magic link login works once, rejects reuse and bad email', async () => {
  const e = env();
  const { token } = await login(e);
  assert.equal((await call(e, 'POST', '/api/auth/verify', { token })).status, 401);
  assert.equal((await call(e, 'POST', '/api/auth/request', { email: 'nope' })).status, 400);
});

test('stored tokens are hashed, not plain', async () => {
  const e = env(); const { token, session } = await login(e);
  const rows = e.DB.raw.prepare('SELECT token_hash FROM login_tokens UNION SELECT token_hash FROM sessions').all().map(r => r.token_hash);
  assert.ok(!rows.includes(token) && !rows.includes(session));
});

test('login request is rate limited', async () => {
  const e = env(); let last;
  for (let i = 0; i < 7; i++) last = await call(e, 'POST', '/api/auth/request', { email: 'r@x.com' });
  assert.equal(last.status, 429);
});

test('unauthorized without session', async () => {
  assert.equal((await call(env(), 'POST', '/api/invoices/sync', { invoices: [] })).status, 401);
});

test('sync: newest wins, free plan limit of 5 enforced, paid cancels reminders', async () => {
  const e = env(); const { session } = await login(e);
  const mk = i => ({ id: 'i' + i, num: 'N' + i, amt: 10, cur: 'USD', client: 'C', clientEmail: 'c@x.com', due: '2026-01-01', updatedAt: 1000000 + i });
  const r = await call(e, 'POST', '/api/invoices/sync', { invoices: [1, 2, 3, 4, 5, 6].map(mk) }, session);
  assert.equal(r.body.invoices.length, FREE_INVOICE_LIMIT);
  assert.deepEqual(r.body.rejected, ['i6']);
  // older write ignored
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ ...mk(1), amt: 99, updatedAt: 1 }] }, session);
  const again = await call(e, 'POST', '/api/invoices/sync', { invoices: [] }, session);
  assert.equal(again.body.invoices.find(x => x.id === 'i1').amt, 10);
  // schedule then mark paid cancels
  const s = await call(e, 'POST', '/api/invoices/i1/schedule', null, session);
  assert.equal(s.status, 200); assert.ok(s.body.scheduled >= 1);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ ...mk(1), paid: true, updatedAt: 9999999999999 }] }, session);
  const pend = e.DB.raw.prepare("SELECT COUNT(*) c FROM reminders WHERE status='pending'").get().c;
  assert.equal(pend, 0);
});

test('scheduler sends due reminders once, skips paid, retries failures then gives up', async () => {
  const e = env(); const { session } = await login(e);
  const inv = { id: 'a', num: 'A1', amt: 50, cur: 'EUR', client: 'Bob', clientEmail: 'bob@x.com', link: 'https://pay.x.com/x', me: 'Sam', due: '2020-01-01', updatedAt: 5 };
  await call(e, 'POST', '/api/invoices/sync', { invoices: [inv] }, session);
  await call(e, 'POST', '/api/invoices/a/schedule', null, session);
  sent.length = 0;
  const r1 = await runDueReminders(e);
  assert.ok(r1.sent >= 1); assert.equal(sent[0].to[0].email, 'bob@x.com');
  assert.match(sent[0].textContent, /Pay here: https:\/\/pay\.x\.com\/x/);
  const r2 = await runDueReminders(e); assert.equal(r2.sent, 0); // no double send
  // failure path (second invoice, so the first one's sent stage stays untouched)
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ ...inv, id: 'f', num: 'F1', clientEmail: 'fail@x.com', updatedAt: 6 }] }, session);
  await call(e, 'POST', '/api/invoices/f/schedule', null, session);
  globalThis.__failMail = true;
  try {
    const f = await runDueReminders(e); assert.ok(f.failed >= 1);
    e.DB.raw.exec('UPDATE reminders SET send_at=0');
    await runDueReminders(e); e.DB.raw.exec('UPDATE reminders SET send_at=0'); await runDueReminders(e);
  } finally { globalThis.__failMail = false; }
  assert.ok(e.DB.raw.prepare("SELECT COUNT(*) c FROM reminders WHERE status='failed'").get().c >= 1);
});

test('REGRESSION: rescheduling after the current stage was sent does not create or send it again', async () => {
  const e = env(); const { session } = await login(e);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 'r', num: 'R1', amt: 5, cur: 'USD', client: 'Bob', clientEmail: 'bob@x.com', due: '2020-01-01', updatedAt: 5 }] }, session);
  assert.equal((await call(e, 'POST', '/api/invoices/r/schedule', null, session)).body.scheduled, 1);
  sent.length = 0; assert.equal((await runDueReminders(e)).sent, 1);
  const stageSent = e.DB.raw.prepare("SELECT stage FROM reminders WHERE status='sent'").get().stage;
  // reschedule: same stage must not be inserted again
  assert.equal((await call(e, 'POST', '/api/invoices/r/schedule', null, session)).body.scheduled, 0);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) c FROM reminders WHERE invoice_id='r' AND stage=?").get(stageSent).c, 1);
  sent.length = 0; assert.equal((await runDueReminders(e)).sent, 0); assert.equal(sent.length, 0);
});

test('REGRESSION: rescheduling after an earlier stage was sent keeps future stages and skips the sent one', async () => {
  const e = env(); const { session } = await login(e);
  const due = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10); // 2 days late: stage 1 past, stages 2..4 future
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 'q', num: 'Q1', amt: 5, cur: 'USD', client: 'Bob', clientEmail: 'bob@x.com', due, updatedAt: 5 }] }, session);
  const first = await call(e, 'POST', '/api/invoices/q/schedule', null, session);
  assert.equal(first.body.scheduled, 4); // stage 1 now + stages 2, 3, 4 in the future
  sent.length = 0; assert.equal((await runDueReminders(e)).sent, 1); // only stage 1 is due
  const again = await call(e, 'POST', '/api/invoices/q/schedule', null, session);
  assert.equal(again.body.scheduled, 3); // stage 1 not recreated, stages 2..4 rescheduled
  const rows = e.DB.raw.prepare("SELECT stage, status FROM reminders WHERE invoice_id='q' ORDER BY stage, id").all();
  assert.equal(rows.filter(r => r.stage === 1).length, 1);
  assert.deepEqual(rows.filter(r => r.status === 'pending').map(r => r.stage), [2, 3, 4]);
  sent.length = 0; assert.equal((await runDueReminders(e)).sent, 0);
});

test('Stage names, days and text match the app (Friendly +1, Firm +7, Final notice +14, Formal request +30)', async () => {
  const { STAGE_DAYS, STAGE_NAMES } = await import('../src/index.js');
  assert.deepEqual(STAGE_DAYS, [1, 7, 14, 30]);
  assert.deepEqual(STAGE_NAMES, ['Friendly', 'Firm', 'Final notice', 'Formal request']);
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  for (const [d, n] of [[1, 'Friendly'], [7, 'Firm'], [14, 'Final notice'], [30, 'Formal request']]) assert.ok(html.includes(`['Day +${d}: ${n}'`), `index.html lacks Day +${d}: ${n}`);
  const e = env(); const { session } = await login(e);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 's4', num: 'S4', amt: 9, cur: 'USD', client: 'Bob', clientEmail: 'bob@x.com', due: '2020-01-01', updatedAt: 5 }] }, session);
  await call(e, 'POST', '/api/invoices/s4/schedule', null, session);
  sent.length = 0; await runDueReminders(e);
  assert.equal(sent[0].subject, 'Formal payment request: invoice S4');
  assert.match(sent[0].textContent, /within 14 days/);
  assert.equal(reminderText(4, { num: 'S4' }).includes('final notice'), false);
});

test('schedule refuses missing client email and paid invoices', async () => {
  const e = env(); const { session } = await login(e);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 'n', updatedAt: 5 }, { id: 'p', clientEmail: 'c@x.com', paid: true, updatedAt: 5 }] }, session);
  assert.equal((await call(e, 'POST', '/api/invoices/n/schedule', null, session)).body.error, 'no_client_email');
  assert.equal((await call(e, 'POST', '/api/invoices/p/schedule', null, session)).body.error, 'already_paid');
});

test('account deletion removes everything', async () => {
  const e = env(); const { session } = await login(e);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 'z', clientEmail: 'c@x.com', updatedAt: 5 }] }, session);
  assert.equal((await call(e, 'DELETE', '/api/account', null, session)).body.deleted, true);
  for (const t of ['users', 'invoices', 'sessions', 'reminders']) assert.equal(e.DB.raw.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c, 0);
});

test('reminder text escalates', () => {
  assert.notEqual(reminderText(1, { num: 'A' }), reminderText(4, { num: 'A' }));
});

test('per-user daily cap defers, per-recipient cap defers, unsubscribe stops and blocks', async () => {
  const { DAILY_CAP, PER_RECIPIENT_DAILY, unsubLink } = await import('../src/index.js');
  const e = env(); e.UNSUB_SECRET = 'test-secret-0123456789'; e.API_URL = 'https://api';
  const { session } = await login(e);
  const mk = (id, to) => ({ id, num: id, clientEmail: to, due: '2020-01-01', updatedAt: 5 });
  await call(e, 'POST', '/api/invoices/sync', { invoices: [mk('a', 'x@x.com'), mk('b', 'x@x.com'), mk('c', 'x@x.com'), mk('d', 'y@x.com')] }, session);
  for (const i of ['a', 'b', 'c', 'd']) await call(e, 'POST', `/api/invoices/${i}/schedule`, null, session);
  sent.length = 0;
  const r = await runDueReminders(e);
  const toX = sent.filter(m => m.to[0].email === 'x@x.com').length;
  assert.equal(toX, PER_RECIPIENT_DAILY); assert.ok(r.deferred >= 1);
  assert.match(sent[0].textContent, /Stop these reminders: https:\/\/api\/u\?e=/);
  // user cap
  e.DB.raw.exec("UPDATE users SET plan='free'");
  for (let i = 0; i < DAILY_CAP.free; i++) e.DB.raw.prepare('INSERT INTO sent_log(user_id,to_email,ts) VALUES((SELECT id FROM users),?,?)').run('z' + i + '@x.com', Math.floor(Date.now() / 1000));
  e.DB.raw.exec('UPDATE reminders SET send_at=0');
  sent.length = 0; const r2 = await runDueReminders(e); assert.equal(r2.sent, 0);
  // unsubscribe: bad sig rejected, good sig suppresses and cancels
  assert.equal((await handle(new Request('https://api/u?e=y%40x.com&s=bad'), e)).status, 400);
  const link = await unsubLink(e, 'y@x.com');
  assert.equal((await handle(new Request(link), e)).status, 200);
  assert.equal((await call(e, 'POST', '/api/invoices/d/schedule', null, session)).body.error, 'recipient_opted_out');
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) c FROM reminders r JOIN invoices i ON i.id=r.invoice_id WHERE i.client_email='y@x.com' AND r.status='pending'").get().c, 0);
});

test('global daily cap defers everything', async () => {
  const e = env(); e.GLOBAL_REMINDER_CAP = '1'; const { session } = await login(e);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 'a', clientEmail: 'a@x.com', due: '2020-01-01', updatedAt: 5 }, { id: 'b', clientEmail: 'b@x.com', due: '2020-01-01', updatedAt: 5 }] }, session);
  await call(e, 'POST', '/api/invoices/a/schedule', null, session); await call(e, 'POST', '/api/invoices/b/schedule', null, session);
  sent.length = 0; const r = await runDueReminders(e); assert.equal(r.sent, 1); assert.ok(r.deferred >= 1);
});

const hdr = (e, origin, method = 'GET', path = '/api/health') => handle(new Request('https://api' + path, { method, headers: origin ? { origin } : {} }), e);

test('CORS: exact allow-list, fails closed when ALLOWED_ORIGIN is unset, never *', async () => {
  const e = env();
  assert.equal((await hdr(e, 'https://x')).headers.get('access-control-allow-origin'), 'https://x');
  assert.equal((await hdr(e, 'https://evil.example')).headers.get('access-control-allow-origin'), null);
  const open = { ...env(), ALLOWED_ORIGIN: undefined };
  assert.equal((await hdr(open, 'https://x')).headers.get('access-control-allow-origin'), null);
  const star = { ...env(), ALLOWED_ORIGIN: '*' };
  assert.equal((await hdr(star, 'https://x')).headers.get('access-control-allow-origin'), null);
  assert.equal((await hdr(e, 'https://x', 'OPTIONS')).status, 204);
});

test('missing UNSUB_SECRET: no reminder is sent and unsubscribe is refused (no default key)', async () => {
  const e = env(); const { session } = await login(e);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 'a', num: 'A', amt: 1, cur: 'USD', client: 'B', clientEmail: 'b@x.com', due: '2020-01-01', updatedAt: 5 }] }, session);
  await call(e, 'POST', '/api/invoices/a/schedule', null, session);
  sent.length = 0;
  const bare = { ...e, UNSUB_SECRET: undefined };
  const r = await runDueReminders(bare);
  assert.equal(r.error, 'missing_unsub_secret'); assert.equal(sent.length, 0);
  const short = { ...e, UNSUB_SECRET: 'dev-secret' };
  assert.equal((await runDueReminders(short)).error, 'missing_unsub_secret');
  const u = await handle(new Request('https://api/u?e=b%40x.com&s=abc'), bare);
  assert.equal(u.status, 503);
});

test('unsubscribe cancels only reminders for invoices sent to that address, per user (same invoice id for two users)', async () => {
  const e = env();
  const a = await login(e, 'a@x.com'); const b = await login(e, 'b@x.com');
  const inv = to => ({ id: 'same-id', num: 'N', amt: 1, cur: 'USD', client: 'C', clientEmail: to, due: '2099-01-01', updatedAt: 5 });
  await call(e, 'POST', '/api/invoices/sync', { invoices: [inv('victim@x.com')] }, a.session);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [inv('other@x.com')] }, b.session);
  await call(e, 'POST', '/api/invoices/same-id/schedule', null, a.session);
  await call(e, 'POST', '/api/invoices/same-id/schedule', null, b.session);
  const { unsubLink } = await import('../src/index.js');
  const link = (await unsubLink(e, 'victim@x.com')).replace('/u?', 'https://api/u?');
  assert.equal((await handle(new Request(link), e)).status, 200);
  const rows = e.DB.raw.prepare("SELECT u.email, r.status FROM reminders r JOIN users u ON u.id=r.user_id").all();
  assert.ok(rows.filter(x => x.email === 'a@x.com').every(x => x.status === 'cancelled'));
  assert.ok(rows.filter(x => x.email === 'b@x.com').every(x => x.status === 'pending'));
});

test('sync rejects oversized or malformed invoices instead of storing truncated JSON', async () => {
  const e = env(); const { session } = await login(e);
  const big = { id: 'big', num: 'N', amt: 1, cur: 'USD', client: 'C', notes: 'x'.repeat(9000), updatedAt: 5 };
  const badDue = { id: 'bd', num: 'N', amt: 1, cur: 'USD', client: 'C', due: 'not-a-date', updatedAt: 5 };
  const ok = { id: 'ok', num: 'N', amt: 1, cur: 'USD', client: 'C', due: '2099-01-01', updatedAt: 5 };
  const r = await call(e, 'POST', '/api/invoices/sync', { invoices: [big, badDue, ok] }, session);
  assert.deepEqual(r.body.rejected.sort(), ['bd', 'big']);
  assert.deepEqual(r.body.invoices.map(x => x.id), ['ok']);
  const stored = e.DB.raw.prepare('SELECT data FROM invoices').all();
  for (const row of stored) JSON.parse(row.data);
});

test('safeLink accepts only plain https links on a real domain', () => {
  assert.equal(safeLink('https://pay.example.com/x'), 'https://pay.example.com/x');
  for (const bad of ['http://pay.example.com', 'javascript:alert(1)', 'https://user:pw@pay.example.com', 'https://127.0.0.1/x', 'https://localhost/x', 'https://pay.example.com:8443/x', 'https://' + 'a'.repeat(250) + '.com', 'ftp://a.com', 'not a url', null, 42])
    assert.equal(safeLink(bad), '', String(bad));
});

test('reminder text is single-line, length limited and drops unsafe links', () => {
  const t = reminderText(1, { num: 'A1\nBcc: evil@x.com', amt: '9'.repeat(100), cur: 'EUR', client: 'Bob', me: 'Sam' + 'x'.repeat(500), link: 'http://evil.test' });
  assert.ok(!t.includes('Pay here'));
  assert.ok(!/A1\nBcc/.test(t));
  assert.ok(t.length < 900);
  assert.equal(clean('a\r\nb\u0000c', 10), 'a b c');
});

test('sync handles at most MAX_SYNC_INVOICES per call and reports the rest as deferred', async () => {
  const e = env(); const { session } = await login(e);
  const invoices = Array.from({ length: MAX_SYNC_INVOICES + 3 }, (_, i) => ({ id: 'i' + i, num: 'N' + i, updatedAt: Date.now(), paid: true }));
  const r = await call(e, 'POST', '/api/invoices/sync', { invoices }, session);
  assert.equal(r.status, 200);
  assert.equal(r.body.invoices.length, MAX_SYNC_INVOICES);
  assert.deepEqual(r.body.deferred, ['i12', 'i13', 'i14']);
});

test('global sign-in cap per hour blocks new logins across users', async () => {
  const e = env(); e.GLOBAL_LOGIN_CAP_HOUR = 3;
  for (let i = 0; i < 3; i++) assert.equal((await call(e, 'POST', '/api/auth/request', { email: `u${i}@x.com` })).status, 200);
  assert.equal((await call(e, 'POST', '/api/auth/request', { email: 'u9@x.com' })).status, 429);
});

test('cron run sends at most RUN_LIMIT, survives one bad row, and marks sending before the send', async () => {
  const e = env(); const { session } = await login(e);
  const t = Math.floor(Date.now() / 1000);
  const raw = e.DB.raw;
  for (let i = 0; i < 8; i++) {
    raw.prepare('INSERT INTO invoices(id,user_id,data,client_email,due_at,paid,updated_at,deleted) VALUES(?,?,?,?,?,0,1,0)')
      .run('v' + i, raw.prepare('SELECT id FROM users').get().id, i === 2 ? '{bad json' : JSON.stringify({ num: 'N' + i, amt: '1', cur: 'EUR', client: 'C', me: 'Me' }), `c${i}@x.com`, t - 9 * 86400);
    raw.prepare('INSERT INTO reminders(user_id,invoice_id,send_at,stage) VALUES((SELECT id FROM users),?,?,1)').run('v' + i, t - 10);
  }
  sent.length = 0;
  const r = await runDueReminders(e, 50);
  assert.ok(r.sent + r.failed <= RUN_LIMIT, JSON.stringify(r));
  assert.equal(r.failed, 1);
  assert.equal(r.sent, RUN_LIMIT - 1);
  assert.equal(raw.prepare("SELECT COUNT(*) c FROM reminders WHERE status='sending'").get().c, 0);
  assert.equal(raw.prepare("SELECT COUNT(*) c FROM reminders WHERE status='failed'").get().c, 1);
});

test('pay link must sit on the sender account domain or an owner-listed host', () => {
  assert.equal(linkAllowed('https://pay.x.com/a', 'me@x.com'), 'https://pay.x.com/a');
  assert.equal(linkAllowed('https://x.com/a', 'me@x.com'), 'https://x.com/a');
  assert.equal(linkAllowed('https://evilx.com/a', 'me@x.com'), '');
  assert.equal(linkAllowed('https://x.com.evil.test/a', 'me@x.com'), '');
  assert.equal(linkAllowed('https://paypal.me/a', 'me@gmail.com'), '');
  assert.equal(linkAllowed('https://paypal.me/a', 'me@gmail.com', 'paypal.me'), 'https://paypal.me/a');
  const t = reminderText(1, { num: 'A1', amt: 5, cur: 'USD', client: 'Bob', me: 'Sam', link: 'https://evil.test/x' }, { ownerEmail: 'me@x.com' });
  assert.ok(!t.includes('Pay here') && !t.includes('evil'));
});

test('typed text cannot carry a link or domain into the email', () => {
  const t = reminderText(1, { num: 'A1 http://evil.test/x', amt: 5, cur: 'USD', client: 'Bob www.evil.test pay now', me: 'Sam evil.com/login' });
  assert.ok(!/evil/.test(t), t);
});

test('login request does not say ok when the mail did not go out, and leaves no usable token', async () => {
  const e = env(); globalThis.__failMail = true;
  try {
    const r = await call(e, 'POST', '/api/auth/request', { email: 'q@x.com' });
    assert.equal(r.status, 502); assert.equal(r.body.error, 'mail_failed');
  } finally { globalThis.__failMail = false; }
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) c FROM login_tokens').get().c, 0);
  const e2 = env(); delete e2.BREVO_API_KEY;
  assert.equal((await call(e2, 'POST', '/api/auth/request', { email: 'q@x.com' })).status, 502);
});

test('a reminder is marked sending before the mail call (a crash cannot cause a double send)', async () => {
  const e = env(); const { session } = await login(e);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 'z', num: 'Z1', amt: 5, cur: 'USD', client: 'Bob', clientEmail: 'bob@x.com', due: '2020-01-01', updatedAt: 5 }] }, session);
  await call(e, 'POST', '/api/invoices/z/schedule', null, session);
  let seen;
  const orig = globalThis.fetch;
  globalThis.fetch = async (u, init) => { if (String(u).includes('brevo')) { seen = e.DB.raw.prepare("SELECT status FROM reminders WHERE invoice_id='z' ORDER BY id").all().map(r => r.status); return { ok: true, status: 201 }; } return orig(u, init); };
  try { await runDueReminders(e); } finally { globalThis.fetch = orig; }
  assert.ok(seen.includes('sending'), JSON.stringify(seen));
});

test('D1 Free budget: one sync call (12 new invoices) and one cron run (5 reminders) stay under 50 queries each', async () => {
  const e = env(); const { session } = await login(e);
  let n = 0; const real = e.DB.prepare; e.DB.prepare = sql => { n++; return real(sql); };
  const mk = i => ({ id: 'b' + i, num: 'B' + i, amt: 10, cur: 'USD', client: 'C', clientEmail: 'c' + i + '@x.com', due: '2020-01-01', paid: true, updatedAt: 1000 + i });
  n = 0; const r = await call(e, 'POST', '/api/invoices/sync', { invoices: Array.from({ length: MAX_SYNC_INVOICES }, (_, i) => mk(i)) }, session);
  assert.equal(r.status, 200); assert.ok(n < 50, 'sync used ' + n + ' queries');
  // five open invoices, all due now, each to a different recipient
  const open = i => ({ ...mk(i), id: 'o' + i, paid: false, updatedAt: 5000 + i });
  await call(e, 'POST', '/api/invoices/sync', { invoices: [0, 1, 2, 3, 4].map(open) }, session);
  for (let i = 0; i < 5; i++) await call(e, 'POST', `/api/invoices/o${i}/schedule`, null, session);
  n = 0; const run = await runDueReminders(e, 50);
  assert.ok(run.sent >= 1 && run.sent <= RUN_LIMIT); assert.ok(n < 50, 'cron run used ' + n + ' queries');
});

test('typed text: generic domain-looking text is removed for any TLD, including //host', () => {
  for (const bad of ['evil.shop', 'evil.pw', 'pay-evil.cc', '//evil.zip/a', 'see evil.xyz/login now', 'a.b.cd/x']) {
    const out = clean('Sam ' + bad, 80);
    assert.ok(!/evil|\.cd|\/\//.test(out), bad + ' -> ' + out);
  }
  assert.equal(clean('INV-2026.12 No. 5 Sam', 40), 'INV-2026.12 No. 5 Sam');
});

test("'sending' counts as sent when scheduling, and a 'sending' older than 1 hour becomes 'failed' (never retried)", async () => {
  const e = env(); const { session } = await login(e);
  await call(e, 'POST', '/api/invoices/sync', { invoices: [{ id: 'w', num: 'W1', amt: 5, cur: 'USD', client: 'Bob', clientEmail: 'bob@x.com', due: '2020-01-01', updatedAt: 5 }] }, session);
  await call(e, 'POST', '/api/invoices/w/schedule', null, session);
  e.DB.raw.exec("UPDATE reminders SET status='sending', send_at=" + (Math.floor(Date.now() / 1000) - 60));
  const again = await call(e, 'POST', '/api/invoices/w/schedule', null, session);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) c FROM reminders WHERE status='pending' AND stage=(SELECT stage FROM reminders WHERE status='sending')").get().c, 0, JSON.stringify(again.body));
  sent.length = 0; await runDueReminders(e); assert.equal(sent.length, 0); // recent 'sending' is left alone
  e.DB.raw.exec("UPDATE reminders SET send_at=" + (Math.floor(Date.now() / 1000) - 7200) + " WHERE status='sending'");
  await runDueReminders(e);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) c FROM reminders WHERE status='failed'").get().c, 1);
  assert.equal(sent.length, 0);
});

test('free-mail sign-in domains do not unlock an owner-domain pay link', () => {
  assert.equal(linkAllowed('https://gmail.com/pay', 'me@gmail.com'), '');
  assert.equal(linkAllowed('https://pay.yahoo.com/a', 'me@yahoo.com'), '');
  assert.equal(linkAllowed('https://pay.mybiz.com/a', 'me@mybiz.com'), 'https://pay.mybiz.com/a');
  assert.equal(linkAllowed('https://pay.me.io/a', 'me@gmail.com', 'pay.me.io'), 'https://pay.me.io/a');
});
