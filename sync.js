/* Unpaidly opt-in sync. Separate file, not loaded by index.html until QA.
   The app stays local-first. Nothing is sent unless the user signs in.
   Load with: <script>window.UNPAIDLY_API='https://<worker>.workers.dev'</script><script src="sync.js"></script> */
(function (root) {
  'use strict';
  var KEY = 'ic_invoices_v1', SESSION = 'ic_sync_session', META = 'ic_sync_meta', PREFIX = '#login=';
  var ls = function () { return root.localStorage; };
  var api = function () { return (root.UNPAIDLY_API || '').replace(/\/$/, ''); };
  var read = function (k, d) { try { return JSON.parse(ls().getItem(k)) || d; } catch (e) { return d; } };
  var write = function (k, v) { ls().setItem(k, JSON.stringify(v)); };
  var hash = function (o) { return JSON.stringify([o.client, o.email, o.phone, o.num, o.amt, o.cur, o.due, o.link, o.me, o.lang, !!o.paid]); };

  function req(path, method, body, auth) {
    var h = { 'content-type': 'application/json' };
    if (auth) h.authorization = 'Bearer ' + auth;
    return root.fetch(api() + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.__status = r.status; return j; }); });
  }
  function toServer(o, updatedAt, deleted) {
    return { id: o.id, client: o.client, clientEmail: o.email, phone: o.phone, num: o.num, amt: o.amt, cur: o.cur,
      due: o.due, link: o.link, me: o.me, lang: o.lang, paid: !!o.paid, updatedAt: updatedAt, deleted: !!deleted };
  }
  function fromServer(s) {
    return { id: s.id, client: s.client, email: s.clientEmail || '', phone: s.phone || '', num: s.num, amt: s.amt,
      cur: s.cur, due: s.due, link: s.link, me: s.me, lang: s.lang, paid: !!s.paid };
  }

  var Sync = {
    isSignedIn: function () { return !!ls().getItem(SESSION); },
    // Step 1: ask for the email link.
    signIn: function (email) { return req('/api/auth/request', 'POST', { email: email }).then(function (r) { return r.__status === 200 ? { ok: true } : { ok: false, error: r.error }; }); },
    // Step 2: call on page load. Reads #login=TOKEN, removes it from the URL, stores the session.
    completeLoginFromUrl: function () {
      var h = root.location && root.location.hash || '';
      if (h.indexOf(PREFIX) !== 0) return Promise.resolve({ ok: false, error: 'no_token' });
      var token = h.slice(PREFIX.length);
      if (root.history && root.history.replaceState) root.history.replaceState(null, '', root.location.pathname + root.location.search);
      return req('/api/auth/verify', 'POST', { token: token }).then(function (r) {
        if (r.__status !== 200) return { ok: false, error: r.error };
        ls().setItem(SESSION, r.session); return { ok: true, email: r.email, plan: r.plan };
      });
    },
    // Merge local and server. Local deletes are sent as tombstones. Returns counts.
    syncNow: function () {
      var session = ls().getItem(SESSION); if (!session) return Promise.resolve({ ok: false, error: 'signed_out' });
      var local = read(KEY, []), meta = read(META, {}), now = Date.now(), out = [], seen = {};
      local.forEach(function (o) {
        seen[o.id] = 1; var h = hash(o), m = meta[o.id];
        if (!m || m.h !== h) meta[o.id] = m = { h: h, u: now, known: true };
        out.push(toServer(o, m.u, false));
      });
      Object.keys(meta).forEach(function (id) { // gone locally = deleted
        if (!seen[id] && meta[id].known && !meta[id].del) { meta[id].u = now; meta[id].del = true; out.push(toServer({ id: id }, now, true)); }
      });
      // The server handles at most 12 invoices per call (D1 Free query budget): send in chunks, use the last answer.
      var CHUNK = 12, chunks = [];
      for (var ci = 0; ci < out.length; ci += CHUNK) chunks.push(out.slice(ci, ci + CHUNK));
      if (!chunks.length) chunks.push([]);
      var rej = [];
      var sendChunk = function (i) {
        return req('/api/invoices/sync', 'POST', { invoices: chunks[i] }, session).then(function (r) {
          if (r.__status !== 200) return r;
          rej = rej.concat(r.rejected || []);
          if (i + 1 < chunks.length) return sendChunk(i + 1);
          r.rejected = rej; return r;
        });
      };
      return sendChunk(0).then(function (r) {
        if (r.__status === 401) { ls().removeItem(SESSION); return { ok: false, error: 'signed_out' }; }
        if (r.__status !== 200) return { ok: false, error: r.error || 'server' };
        var byId = {}; local.forEach(function (o) { byId[o.id] = o; });
        var added = 0;
        r.invoices.forEach(function (s) {
          var m = meta[s.id];
          if (s.deleted) { if (byId[s.id] && (!m || s.updatedAt >= m.u)) { delete byId[s.id]; } return; }
          if (m && m.del && m.u > s.updatedAt) return;
          if (!byId[s.id]) { added++; }
          if (!byId[s.id] || !m || s.updatedAt > m.u) { var o = fromServer(s); byId[s.id] = o; meta[s.id] = { h: hash(o), u: s.updatedAt, known: true }; }
        });
        var merged = Object.keys(byId).map(function (id) { return byId[id]; });
        write(KEY, merged); write(META, meta);
        if (typeof root.render === 'function') root.render();
        return { ok: true, total: merged.length, added: added, rejected: r.rejected || [], limit: r.limit };
      });
    },
    // Ask the server to send the escalating email ladder for one invoice (needs client email).
    autoSend: function (id) {
      var session = ls().getItem(SESSION); if (!session) return Promise.resolve({ ok: false, error: 'signed_out' });
      return Sync.syncNow().then(function (s) {
        if (!s.ok) return s;
        return req('/api/invoices/' + encodeURIComponent(id) + '/schedule', 'POST', null, session)
          .then(function (r) { return r.__status === 200 ? { ok: true, scheduled: r.scheduled } : { ok: false, error: r.error }; });
      });
    },
    signOut: function () { ls().removeItem(SESSION); return { ok: true }; },
    deleteAccount: function () {
      var session = ls().getItem(SESSION); if (!session) return Promise.resolve({ ok: false, error: 'signed_out' });
      return req('/api/account', 'DELETE', null, session).then(function (r) {
        if (r.deleted) { ls().removeItem(SESSION); ls().removeItem(META); }
        return { ok: !!r.deleted };
      });
    }
  };
  root.UnpaidlySync = Sync;
  if (typeof module !== 'undefined') module.exports = Sync;
})(typeof window !== 'undefined' ? window : globalThis);
