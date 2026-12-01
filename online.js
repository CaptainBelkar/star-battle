/* Star Battle — optional GitHub authentication and cloud saves */
(function () {
  'use strict';

  const S = window.SBCloudSave;

  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { /* use the current browser session */ }
  }

  function create(options) {
    const backend = window.SBSupabase.connect(options.prefix, setSession);
    if (!backend) return { enabled: false };

    const { prefix, request } = backend;
    const userKey = prefix + '.user';
    const cache = S.cache(prefix);
    const activity = window.SBActivity.create(prefix, request);
    const writer = crypto.randomUUID();

    let desired = read(userKey);
    let account = null;
    let replica = null;
    let pending = null;
    let known = null;
    let session = null;
    let saving = false;
    let nextSync = 0;
    let lastAttempt = 0;
    let retryAt = 0;

    function selectionKey(id) { return prefix + '.selection:' + id; }

    function deviceSelection(id) {
      try { return JSON.parse(read(selectionKey(id))); } catch (e) { return null; }
    }

    function deliver() {
      const switching = account !== desired;
      if (!options.canApply(switching)) return;
      if (!desired && switching) {
        account = replica = null;
        options.apply(options.guest(), true, []);
        return;
      }
      if (!pending || !desired) return;
      const before = switching ? null : replica;
      const next = S.merge(before, pending);
      pending = null;
      if (next === before) return;
      account = desired;
      replica = next;
      const changed = Object.keys(next.boards).filter(slot => next.boards[slot] !== before?.boards[slot]);
      const edits = changed.filter(slot => next.boards[slot].stamp !== before?.boards[slot]?.stamp);
      options.apply(S.view(next, deviceSelection(account), options.date(switching)), switching, changed, edits);
    }

    function receive(id, state) {
      if (id !== desired || !state) return;
      pending = S.merge(pending, state);
      deliver();
    }

    async function localSave(id, state) {
      try { return await cache(id, state); }
      catch (e) { return state; }
    }

    async function restore(id) {
      if (id) receive(id, await localSave(id));
    }

    function save(store, board, edit) {
      if (!account) return false;
      const selection = JSON.stringify(S.selection(store));
      if (selection !== read(selectionKey(account))) write(selectionKey(account), selection);
      const next = S.change(replica, store, board, edit, writer);
      if (next !== replica) {
        replica = next;
        const id = account;
        localSave(id, next).then(state => receive(id, state));
        if (edit.board || edit.setting || edit.resetStats) {
          nextSync = Math.min(nextSync, Math.max(Date.now() + 2000, lastAttempt + 5000, retryAt));
        }
      }
      if (edit.spend || edit.solve) store.hints = S.hints(next);
      return true;
    }

    function alreadySolved(game) {
      return !!replica && (Object.hasOwn(replica.solves, S.puzzleKey(game)) ||
        (game.mode === 'daily' && !!replica.base.stats.daily.solved[game.date]));
    }

    async function sync() {
      if (saving || !session || !navigator.onLine) return;
      // Keep each request bound to the account whose save it is syncing.
      const { user: { id }, access_token: token } = session;
      const stillCurrent = () => desired === id && session?.user.id === id;
      if (!stillCurrent()) return;
      saving = true;
      lastAttempt = Date.now();
      nextSync = lastAttempt + 30000;
      try {
        let reply = await request('starbattle_save', { p_revision: known?.revision ?? null }, token);
        for (let attempt = 0; attempt < 4 && stillCurrent(); attempt++) {
          const remote = reply.state ?? (known?.revision === reply.revision ? known.state : null);
          const cached = await localSave(id);
          if (!stillCurrent()) return;
          const memory = S.merge(account === id ? replica : null, pending);
          const local = S.merge(cached, memory);
          const next = S.merge(remote, local) || S.create(options.guest());
          if (next !== remote) {
            reply = await request('starbattle_save', { p_revision: reply.revision, p_state: next }, token);
            if (!reply.applied) continue;
          }
          if (!stillCurrent()) return;
          known = { revision: reply.revision, state: next };
          receive(id, await localSave(id, next));
          if (!stillCurrent()) return;
          const updated = S.merge(account === id ? replica : null, pending);
          const dirty = S.merge(next, updated) !== next;
          if (dirty) nextSync = Math.min(nextSync, Date.now() + 3000);
          retryAt = 0;
          return;
        }
        if (stillCurrent()) nextSync = Date.now() + 3000;
      } catch (e) {
        if (!stillCurrent()) return;
        retryAt = nextSync = Date.now() + 30000;
      } finally { saving = false; }
    }

    function setSession(event, next) {
      if (event === 'INITIAL_SESSION' && !next && desired && backend.hasStoredSession()) return;
      if (event === 'SIGNED_IN' && session?.access_token === next?.access_token) return;
      const id = next?.user.id ?? null;
      session = next;
      if (desired !== id) {
        desired = id;
        write(userKey, id);
        known = pending = null;
        restore(id);
        deliver();
      }
      nextSync = retryAt = 0;
    }

    function reconnect() {
      nextSync = retryAt = 0;
      if (desired && !session) backend.auth().catch(() => { /* keep playing offline */ });
    }

    function start() {
      restore(desired);
      const query = new URL(location.href).searchParams;
      if (desired || backend.hasStoredSession() || query.has('code')) {
        backend.auth().catch(() => { /* keep playing offline */ });
      }
      window.addEventListener('online', reconnect);
      window.addEventListener('storage', event => {
        if (event.key !== userKey || event.newValue === desired) return;
        if (!event.newValue) { setSession('SIGNED_OUT', null); return; }
        backend.auth().then(client => client.getSession()).then(result => {
          if (result.data.session) setSession('SIGNED_IN', result.data.session);
        }).catch(() => { /* reconnect when sign-in is available */ });
      });
      window.addEventListener('focus', () => {
        if (Date.now() - lastAttempt >= 3000 && Date.now() >= retryAt) nextSync = 0;
      });
    }

    function tick() {
      deliver();
      if (document.hidden) return;
      if (Date.now() >= nextSync) sync();
    }

    function flush() {
      if (account && Date.now() >= retryAt && (!known || S.merge(known.state, replica) !== known.state)) sync();
    }

    return {
      enabled: true, activity, start, tick, save, flush, alreadySolved,
      usesAccount: () => !!account, savedDaily: date => S.daily(replica, date)
    };
  }

  window.SBOnline = { create };
})();
