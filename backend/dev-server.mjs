// Local QA server: runs the Worker code on http://localhost:8787 with a SQLite file as D1.
// No accounts, no email sent (links and reminder mails are printed to the console).
// Run: node --experimental-sqlite dev-server.mjs
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handle, runDueReminders } from './src/index.js';

const db = new DatabaseSync(process.env.DEV_DB || ':memory:');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const DB = { prepare: sql => { let a = []; const o = { bind: (...x) => { a = x; return o; }, run: async () => { db.prepare(sql).run(...a); return {}; }, first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }) }; return o; } };
const PORT = Number(process.env.PORT) || 8787;
const env = { DB, BREVO_API_KEY: 'dev', FROM_EMAIL: 'dev@localhost', FROM_NAME: 'Unpaidly dev', ALLOWED_ORIGIN: process.env.ALLOWED_ORIGIN || 'http://localhost:8000',
  APP_URL: process.env.APP_URL || 'http://localhost:8000/', API_URL: `http://localhost:${PORT}`, UNSUB_SECRET: 'dev-only-secret-0123456789' };

const realFetch = globalThis.fetch;
globalThis.fetch = async (u, init) => {
  if (String(u).includes('api.brevo.com')) { const b = JSON.parse(init.body); console.log(`\n[mail] to ${b.to[0].email}\n[mail] ${b.subject}\n${b.textContent}\n`); return { ok: true, status: 201 }; }
  return realFetch(u, init);
};
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await handle(new Request(`http://localhost:${PORT}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, () => console.log(`Unpaidly dev API on http://localhost:${PORT} (mail is printed here, nothing is sent)`));
setInterval(() => runDueReminders(env).then(x => (x.sent || x.failed) && console.log('[cron]', x)), 15000);
