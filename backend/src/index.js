// Unpaidly backend: Cloudflare Worker + D1. Optional accounts (magic link),
// invoice sync, scheduled reminder emails. The web app stays local-first;
// this only runs when a user signs in.
export const FREE_INVOICE_LIMIT = 5;
export const DAILY_CAP = { free: 20, pro: 200 }; // reminder emails per user per 24h
export const GLOBAL_REMINDER_CAP = 200; // Brevo free = 300 sends/day total; keep 100 for sign-in emails
export const PER_RECIPIENT_DAILY = 2; // max emails to one address per 24h across all users
// Same ladder as the app (index.html): Friendly day +1, Firm +7, Final notice +14, Formal request +30.
export const STAGE_DAYS = [1, 7, 14, 30]; // days after due date for stages 1..4
export const STAGE_NAMES = ['Friendly', 'Firm', 'Final notice', 'Formal request'];
const DAY = 86400;
export const MAX_INVOICE_JSON = 8000;
const now = () => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();

export async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const rand = () => {
  const a = new Uint8Array(32); crypto.getRandomValues(a);
  return [...a].map(x => x.toString(16).padStart(2, '0')).join('');
};
const validEmail = e => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// CORS: exact allow-list from ALLOWED_ORIGIN (comma separated). Fails closed: if it is
// unset or the request Origin is not listed, no allow-origin header is sent.
function allowedOrigin(env, req) {
  const list = String(env.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).filter(x => x && x !== '*');
  const origin = req && req.headers ? req.headers.get('origin') : null;
  return origin && list.includes(origin) ? origin : null;
}
function cors(env, extra = {}, req = null) {
  const o = allowedOrigin(env, req);
  return {
    ...(o ? { 'access-control-allow-origin': o, vary: 'origin' } : {}),
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    ...extra,
  };
}
const json = (env, data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: cors(env, { 'content-type': 'application/json' }, env.__req) });

export async function sendEmail(env, to, subject, text) {
  if (!env.BREVO_API_KEY) return { ok: false, error: 'no_provider' };
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { email: env.FROM_EMAIL, name: env.FROM_NAME || 'Unpaidly' },
      to: [{ email: to }], subject, textContent: text,
    }),
  });
  return { ok: r.ok, status: r.status };
}

function secret(env) {
  if (typeof env.UNSUB_SECRET !== 'string' || env.UNSUB_SECRET.length < 16) throw new Error('missing_unsub_secret');
  return env.UNSUB_SECRET;
}
async function hmac(env, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const b = await crypto.subtle.sign('HMAC', k, enc.encode(msg));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
export async function unsubLink(env, to) {
  return `${env.API_URL || ''}/u?e=${encodeURIComponent(to)}&s=${await hmac(env, 'unsub:' + to.toLowerCase())}`;
}
async function unsubscribe(url, env) {
  const e = (url.searchParams.get('e') || '').toLowerCase(), sig = url.searchParams.get('s') || '';
  let expect;
  try { expect = await hmac(env, 'unsub:' + e); } catch { return new Response('Unavailable', { status: 503 }); }
  if (!validEmail(e) || sig !== expect) return new Response('Invalid link', { status: 400 });
  await env.DB.prepare('INSERT OR IGNORE INTO suppressed(email,created_at) VALUES(?,?)').bind(e, now()).run();
  await env.DB.prepare("UPDATE reminders SET status='cancelled' WHERE status='pending' AND EXISTS (SELECT 1 FROM invoices i WHERE i.user_id=reminders.user_id AND i.id=reminders.invoice_id AND lower(i.client_email)=?)").bind(e).run();
  return new Response('You will not get more payment reminders from Unpaidly at this address.', { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

async function auth(req, env) {
  const h = req.headers.get('authorization') || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!t) return null;
  const row = await env.DB.prepare(
    'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?'
  ).bind(await sha256(t), now()).first();
  return row || null;
}

async function requestLogin(req, env) {
  const { email } = await req.json().catch(() => ({}));
  if (!validEmail(email)) return json(env, { error: 'bad_email' }, 400);
  const e = email.toLowerCase();
  const recent = await env.DB.prepare(
    'SELECT COUNT(*) c FROM login_tokens WHERE email=? AND expires_at>?'
  ).bind(e, now() + 900 - 3600).first();
  if (recent.c >= 5) return json(env, { error: 'rate_limited' }, 429);
  const token = rand();
  await env.DB.prepare('INSERT INTO login_tokens(token_hash,email,expires_at) VALUES(?,?,?)')
    .bind(await sha256(token), e, now() + 900).run();
  const link = `${env.APP_URL}#login=${token}`;
  await sendEmail(env, e, 'Your Unpaidly sign-in link', `Open this link to sign in (valid 15 minutes):\n${link}\n\nIf you did not ask for it, ignore this email.`);
  return json(env, { ok: true }); // same answer whether or not the email exists
}

async function verifyLogin(req, env) {
  const { token } = await req.json().catch(() => ({}));
  if (typeof token !== 'string' || token.length < 20) return json(env, { error: 'bad_token' }, 400);
  const h = await sha256(token);
  const row = await env.DB.prepare('SELECT * FROM login_tokens WHERE token_hash=? AND used=0 AND expires_at>?').bind(h, now()).first();
  if (!row) return json(env, { error: 'invalid_or_expired' }, 401);
  await env.DB.prepare('UPDATE login_tokens SET used=1 WHERE token_hash=?').bind(h).run();
  let user = await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(row.email).first();
  if (!user) {
    const id = rand().slice(0, 24);
    await env.DB.prepare('INSERT INTO users(id,email,created_at) VALUES(?,?,?)').bind(id, row.email, now()).run();
    user = { id, email: row.email, plan: 'free' };
  }
  const session = rand();
  await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)')
    .bind(await sha256(session), user.id, now() + 30 * DAY).run();
  return json(env, { session, plan: user.plan, email: user.email });
}

// Sync: client sends its invoices with updatedAt (ms). Newest write wins per id.
async function syncInvoices(req, env, user) {
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.invoices) || body.invoices.length > 500) return json(env, { error: 'bad_body' }, 400);
  const live = await env.DB.prepare('SELECT COUNT(*) c FROM invoices WHERE user_id=? AND deleted=0 AND paid=0').bind(user.id).first();
  let count = live.c;
  const rejected = [];
  for (const inv of body.invoices) {
    if (!inv || typeof inv.id !== 'string' || inv.id.length > 64) continue;
    const upd = Math.floor(Number(inv.updatedAt) || Date.now()); // ms
    const cur = await env.DB.prepare('SELECT updated_at, deleted FROM invoices WHERE user_id=? AND id=?').bind(user.id, inv.id).first();
    if (cur && cur.updated_at >= upd) continue;
    const isNew = !cur || cur.deleted;
    // Free limit matches the app: 5 open (unpaid) invoices
    if (isNew && !inv.deleted && !inv.paid && user.plan === 'free' && count >= FREE_INVOICE_LIMIT) { rejected.push(inv.id); continue; }
    const data = JSON.stringify(inv);
    if (data.length > MAX_INVOICE_JSON) { rejected.push(inv.id); continue; } // never store truncated JSON
    if (inv.due != null && inv.due !== '' && !(typeof inv.due === 'string' && Number.isFinite(new Date(inv.due).getTime()))) { rejected.push(inv.id); continue; }
    if (inv.updatedAt != null && !Number.isFinite(Number(inv.updatedAt))) { rejected.push(inv.id); continue; }
    const due = inv.due ? Math.floor(new Date(inv.due).getTime() / 1000) || null : null;
    const ce = validEmail(inv.clientEmail) ? inv.clientEmail : null;
    await env.DB.prepare(
      `INSERT INTO invoices(id,user_id,data,client_email,due_at,paid,updated_at,deleted) VALUES(?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id,id) DO UPDATE SET data=excluded.data,client_email=excluded.client_email,due_at=excluded.due_at,paid=excluded.paid,updated_at=excluded.updated_at,deleted=excluded.deleted`
    ).bind(inv.id, user.id, data, ce, due, inv.paid ? 1 : 0, upd, inv.deleted ? 1 : 0).run();
    if (isNew && !inv.deleted && !inv.paid) count++;
    if (inv.deleted || inv.paid) {
      await env.DB.prepare("UPDATE reminders SET status='cancelled' WHERE user_id=? AND invoice_id=? AND status='pending'").bind(user.id, inv.id).run();
    }
  }
  const all = await env.DB.prepare('SELECT data, updated_at, deleted FROM invoices WHERE user_id=?').bind(user.id).all();
  return json(env, {
    invoices: all.results.map(r => ({ ...JSON.parse(r.data), updatedAt: r.updated_at, deleted: !!r.deleted })),
    rejected, limit: user.plan === 'free' ? FREE_INVOICE_LIMIT : null,
  });
}

// Schedule the escalating email ladder for one invoice (needs client email, not paid).
export async function scheduleInvoice(env, user, invoiceId) {
  const inv = await env.DB.prepare('SELECT * FROM invoices WHERE user_id=? AND id=? AND deleted=0').bind(user.id, invoiceId).first();
  if (!inv) return { status: 404, body: { error: 'not_found' } };
  if (!inv.client_email) return { status: 400, body: { error: 'no_client_email' } };
  if (inv.paid) return { status: 400, body: { error: 'already_paid' } };
  if (await env.DB.prepare('SELECT 1 x FROM suppressed WHERE email=?').bind(inv.client_email.toLowerCase()).first()) return { status: 400, body: { error: 'recipient_opted_out' } };
  // Stages already sent for this invoice are never created again; only unsent stages are (re)scheduled.
  const sentRows = await env.DB.prepare("SELECT stage FROM reminders WHERE user_id=? AND invoice_id=? AND status='sent'").bind(user.id, invoiceId).all();
  const sentStages = new Set(sentRows.results.map(r => r.stage));
  await env.DB.prepare("UPDATE reminders SET status='cancelled' WHERE user_id=? AND invoice_id=? AND status='pending'").bind(user.id, invoiceId).run();
  const base = inv.due_at || now();
  let n = 0, lastPast = -1;
  for (let i = 0; i < STAGE_DAYS.length; i++) {
    const t = base + STAGE_DAYS[i] * DAY;
    if (t < now()) { lastPast = i; continue; }
    if (sentStages.has(i + 1)) continue;
    await env.DB.prepare('INSERT INTO reminders(user_id,invoice_id,send_at,stage) VALUES(?,?,?,?)').bind(user.id, invoiceId, t, i + 1).run();
    n++;
  }
  // Already overdue: send only the latest stage that applies, now (no burst of old stages),
  // and only if that stage or a later one was not already sent.
  if (lastPast >= 0 && ![...sentStages].some(st => st >= lastPast + 1)) {
    await env.DB.prepare('INSERT INTO reminders(user_id,invoice_id,send_at,stage) VALUES(?,?,?,?)').bind(user.id, invoiceId, now(), lastPast + 1).run();
    n++;
  }
  return { status: 200, body: { scheduled: n } };
}

const SUBJECTS = ['Friendly reminder: invoice {n}', 'Follow-up: invoice {n} is overdue', 'Final notice: invoice {n}', 'Formal payment request: invoice {n}'];
// Wording mirrors the app's stage texts (en): Friendly, Firm, Final notice, Formal request.
export function reminderText(stage, d) {
  const amt = `${d.amt || ''} ${d.cur || ''}`.trim();
  const body = [
    `A quick reminder that invoice ${d.num || ''} for ${amt} is now overdue.`,
    `Invoice ${d.num || ''} for ${amt} is overdue. Please pay as soon as you can, or tell me if something is blocking it.`,
    `This is a final notice for invoice ${d.num || ''} (${amt}). Unless payment is received within 7 days, I will have to take further steps. I would much rather settle this directly.`,
    `Our records show invoice ${d.num || ''} for ${amt} remains unpaid after earlier reminders. Please pay in full within 14 days of this message, or contact me before then to agree a payment date.`,
  ][stage - 1];
  const lines = [`Hello ${d.client || ''},`.replace(/ ,$/, ','), body, d.link ? `Pay here: ${d.link}` : '', '', 'Regards,', d.me || ''];
  return lines.filter((x, i) => x !== '' || i > 3).join('\n');
}

export async function runDueReminders(env, limit = 50) {
  try { secret(env); } catch { return { sent: 0, failed: 0, skipped: 0, deferred: 0, error: 'missing_unsub_secret' }; }
  const due = await env.DB.prepare(
    "SELECT r.*, i.data, i.client_email, i.paid, i.deleted, u.plan FROM reminders r JOIN invoices i ON i.user_id=r.user_id AND i.id=r.invoice_id JOIN users u ON u.id=r.user_id WHERE r.status='pending' AND r.send_at<=? ORDER BY r.send_at LIMIT ?"
  ).bind(now(), limit).all();
  let sent = 0, failed = 0, skipped = 0, deferred = 0;
  try { secret(env); } catch { return { sent, failed, skipped, deferred, error: 'missing_unsub_secret' }; }
  const since = now() - DAY;
  const globalCap = Number(env.GLOBAL_REMINDER_CAP) || GLOBAL_REMINDER_CAP;
  let globalSent = (await env.DB.prepare('SELECT COUNT(*) c FROM sent_log WHERE ts>?').bind(since).first()).c;
  for (const r of due.results) {
    const cancel = async () => { await env.DB.prepare("UPDATE reminders SET status='cancelled' WHERE id=?").bind(r.id).run(); skipped++; };
    if (r.paid || r.deleted || !r.client_email) { await cancel(); continue; }
    if (await env.DB.prepare("SELECT 1 x FROM reminders WHERE user_id=? AND invoice_id=? AND stage=? AND status='sent' AND id<>?").bind(r.user_id, r.invoice_id, r.stage, r.id).first()) { await cancel(); continue; } // never send a stage twice
    const to = r.client_email.toLowerCase();
    if (await env.DB.prepare('SELECT 1 x FROM suppressed WHERE email=?').bind(to).first()) { await cancel(); continue; }
    const defer = async () => { await env.DB.prepare('UPDATE reminders SET send_at=? WHERE id=?').bind(now() + 3600, r.id).run(); deferred++; };
    if (globalSent >= globalCap) { await defer(); continue; }
    const cap = DAILY_CAP[r.plan] || DAILY_CAP.free;
    const byUser = (await env.DB.prepare('SELECT COUNT(*) c FROM sent_log WHERE user_id=? AND ts>?').bind(r.user_id, since).first()).c;
    if (byUser >= cap) { await defer(); continue; }
    const byTo = (await env.DB.prepare('SELECT COUNT(*) c FROM sent_log WHERE to_email=? AND ts>?').bind(to, since).first()).c;
    if (byTo >= PER_RECIPIENT_DAILY) { await defer(); continue; }
    const d = JSON.parse(r.data);
    const text = reminderText(r.stage, d) + `\n\n--\nSent on behalf of ${d.me || 'the sender'} with Unpaidly. Stop these reminders: ${await unsubLink(env, to)}`;
    const res = await sendEmail(env, r.client_email, SUBJECTS[r.stage - 1].replace('{n}', d.num || ''), text);
    if (res.ok) {
      await env.DB.prepare("UPDATE reminders SET status='sent' WHERE id=?").bind(r.id).run();
      await env.DB.prepare('INSERT INTO sent_log(user_id,to_email,ts) VALUES(?,?,?)').bind(r.user_id, to, now()).run();
      sent++; globalSent++;
    } else {
      const attempts = r.attempts + 1;
      await env.DB.prepare('UPDATE reminders SET attempts=?, status=?, send_at=? WHERE id=?')
        .bind(attempts, attempts >= 3 ? 'failed' : 'pending', now() + 3600, r.id).run();
      failed++;
    }
  }
  return { sent, failed, skipped, deferred };
}

async function deleteAccount(env, user) {
  for (const t of ['reminders', 'invoices', 'sessions', 'sent_log']) await env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(user.id).run();
  await env.DB.prepare('DELETE FROM login_tokens WHERE email=?').bind(user.email).run();
  await env.DB.prepare('DELETE FROM users WHERE id=?').bind(user.id).run();
  return json(env, { deleted: true });
}

export async function handle(req, env0) {
  const env = Object.create(env0); env.__req = req; // per-request view, keeps the caller's env untouched
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, {}, req) });
  const p = url.pathname;
  try {
    if (p === '/u' && req.method === 'GET') return unsubscribe(url, env);
    if (p === '/api/health') return json(env, { ok: true });
    if (p === '/api/auth/request' && req.method === 'POST') return requestLogin(req, env);
    if (p === '/api/auth/verify' && req.method === 'POST') return verifyLogin(req, env);
    const user = await auth(req, env);
    if (!user) return json(env, { error: 'unauthorized' }, 401);
    if (p === '/api/me') return json(env, { email: user.email, plan: user.plan });
    if (p === '/api/invoices/sync' && req.method === 'POST') return syncInvoices(req, env, user);
    const m = p.match(/^\/api\/invoices\/([^/]+)\/schedule$/);
    if (m && req.method === 'POST') { const r = await scheduleInvoice(env, user, decodeURIComponent(m[1])); return json(env, r.body, r.status); }
    if (p === '/api/account' && req.method === 'DELETE') return deleteAccount(env, user);
    return json(env, { error: 'not_found' }, 404);
  } catch (e) {
    return json(env, { error: 'server_error' }, 500);
  }
}

export default {
  fetch: (req, env) => handle(req, env),
  scheduled: (_evt, env, ctx) => ctx.waitUntil(runDueReminders(env)),
};
