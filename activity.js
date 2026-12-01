/* Star Battle — optional browser-level usage totals */
(function () {
  'use strict';

  function create(prefix, send) {
    const queueKey = prefix + '.usage.queue';
    const browserKey = prefix + '.usage.browser';
    const preferenceKey = prefix + '.usage.allowed';
    const idleLimit = 60000;
    const started = new Set();
    let queue = [];
    let browserId = null;
    let puzzle = null;
    let lastMove = 0;
    let seconds = 0;
    let nextSend = 0;
    let sending = false;

    function read(key) {
      try { return localStorage.getItem(key); } catch (e) { return null; }
    }

    function write(key, value) {
      try { localStorage.setItem(key, value); } catch (e) { /* keep in memory */ }
    }

    function allowed() {
      const preference = read(preferenceKey);
      return preference === null ? navigator.globalPrivacyControl !== true : preference === 'yes';
    }

    function setAllowed(on) {
      write(preferenceKey, on ? 'yes' : 'no');
      if (!on) {
        puzzle = null;
        seconds = 0;
        started.clear();
        saveQueue([]);
      }
    }

    function pending() {
      try { const saved = read(queueKey); return saved ? JSON.parse(saved) : queue; }
      catch (e) { return queue; }
    }

    function saveQueue(events) {
      queue = events;
      write(queueKey, JSON.stringify(events));
    }

    function add(kind, difficulty, key, duration = 0) {
      if (!allowed()) return;
      const event = { id: crypto.randomUUID(), kind, difficulty, puzzle: key, seconds: duration };
      saveQueue([...pending(), event].slice(-500));
    }

    function storeTime() {
      const wholeSeconds = Math.min(30, Math.floor(seconds));
      if (!puzzle || !wholeSeconds) return;
      seconds -= wholeSeconds;
      add('time', puzzle.difficulty, '', wholeSeconds);
    }

    function move(game) {
      if (!game || !allowed()) return;
      const key = window.SBCloudSave.puzzleKey(game);
      if (!puzzle || puzzle.key !== key) {
        storeTime();
        seconds = 0;
        puzzle = { key, difficulty: game.difficulty };
      }
      lastMove = performance.now();
      if (started.has(key)) return;
      add('start', game.difficulty, key);
      started.add(key);
    }

    function solve(game) {
      add('solve', game.difficulty, window.SBCloudSave.puzzleKey(game));
      storeTime();
    }

    function tick(game, elapsed, now) {
      if (puzzle && game && allowed() && document.hasFocus() &&
          puzzle.key === window.SBCloudSave.puzzleKey(game)) {
        seconds += Math.max(0, Math.min(elapsed, 1000, lastMove + idleLimit - (now - elapsed))) / 1000;
        if (seconds >= 30) storeTime();
      }
      flush();
    }

    async function flush(leaving = false) {
      if (leaving) {
        storeTime();
        lastMove = -idleLimit;
      }
      if (sending || !allowed() || !navigator.onLine || (!leaving && (document.hidden || Date.now() < nextSend))) return;
      nextSend = Date.now() + 15000;
      const batch = pending().slice(0, 50);
      if (!batch.length) return;
      browserId = read(browserKey) || browserId || crypto.randomUUID();
      write(browserKey, browserId);
      sending = true;
      try {
        await send('starbattle_track', { p_browser: browserId, p_events: batch }, null, true);
        const sent = new Set(batch.map(event => event.id));
        saveQueue(pending().filter(event => !sent.has(event.id)));
      } catch (e) { /* retry this batch on the next connection */ }
      finally { sending = false; }
    }

    return { allowed, setAllowed, move, solve, tick, flush };
  }

  window.SBActivity = { create };
})();
