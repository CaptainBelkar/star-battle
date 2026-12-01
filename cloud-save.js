/* Star Battle — mergeable snapshots for signed-in saves */
(function () {
  'use strict';

  const copy = value => JSON.parse(JSON.stringify(value));
  const puzzleKey = game => game.mode === 'daily' ? 'daily:' + game.date :
    [game.difficulty, game.seed || 0, game.number || 0].join(':');
  const slotKey = game => game.mode === 'daily' ? puzzleKey(game) : game.difficulty;

  function selection(save) {
    return { active: save.active, activeDifficulty: save.activeDifficulty, lastDifficulty: save.lastDifficulty };
  }

  function create(save) {
    const boards = {};
    for (const [slot, game] of Object.entries(save.games.classic)) {
      if (game) boards[slot] = { stamp: '', game: copy(game) };
    }
    if (save.games.daily) boards[slotKey(save.games.daily)] = { stamp: '', game: copy(save.games.daily) };
    const settings = {};
    for (const [key, value] of Object.entries(save.settings)) settings[key] = { stamp: '', value };
    return {
      version: 1, clock: 0, classicCount: save.classicCount, preferred: selection(save),
      boards, settings, base: copy({ hints: save.hints, stats: save.stats }),
      spent: {}, solves: {}, reset: ''
    };
  }

  function change(state, store, game, edit, writer) {
    const slot = game && slotKey(game);
    const entry = slot && state.boards[slot];
    const boardEdit = game && (edit.board || !entry);
    const setting = edit.setting;
    const solve = edit.solve && game && puzzleKey(game);
    const newSolve = solve && !Object.hasOwn(state.solves, solve);
    const clock = Math.max(Date.now(), state.clock + 1);
    const stamp = String(clock).padStart(16, '0') + ':' + writer;
    let next = state;
    if (boardEdit || setting || edit.spend || newSolve || edit.resetStats) {
      next = { ...state, clock, classicCount: Math.max(state.classicCount, store.classicCount) };
    }
    if (boardEdit) {
      next.boards = mergeBoards(next.boards, { [slot]: { stamp, game: copy(game) } });
    } else if (entry && puzzleKey(entry.game) === puzzleKey(game) && game.elapsed > entry.game.elapsed) {
      // A timer can extend only the board revision it's attached to.
      next = { ...next, boards: { ...next.boards,
        [slot]: { ...entry, game: { ...entry.game, elapsed: game.elapsed } } } };
    }
    if (setting) next.settings = { ...next.settings, [setting]: { stamp, value: store.settings[setting] } };
    if (edit.spend) next.spent = { ...next.spent, [writer]: (next.spent[writer] || 0) + 1 };
    if (newSolve) {
      next.solves = { ...next.solves, [solve]: { stamp, difficulty: game.difficulty, date: game.date,
        reward: edit.solve, ...game.result } };
    }
    if (edit.resetStats) next.reset = stamp;
    return next;
  }

  function latest(left, right) {
    return right.stamp > left.stamp ? right : left;
  }

  function latestBoard(left, right) {
    if (left.stamp === right.stamp) return right.game.elapsed > left.game.elapsed ? right : left;
    return latest(left, right);
  }

  function mergeMap(left, right, choose) {
    let result = left;
    for (const [key, value] of Object.entries(right)) {
      const joined = Object.hasOwn(left, key) ? choose(left[key], value) : value;
      if (joined === left[key]) continue;
      if (result === left) result = Object.assign(Object.create(null), left);
      result[key] = joined;
    }
    return result;
  }

  function mergeBoards(left, right) {
    const joined = mergeMap(left, right, latestBoard);
    if (joined === left) return left;
    // Keep recent Dailies as separate boards so a timezone or midnight change can't replace today.
    const expired = Object.keys(joined).filter(key => key.startsWith('daily:')).sort().slice(0, -4);
    for (const key of expired) delete joined[key];
    if (expired.length && Object.keys(joined).length === Object.keys(left).length &&
        Object.keys(joined).every(key => joined[key] === left[key])) return left;
    return joined;
  }

  function merge(left, right) {
    if (!left || left === right) return right;
    if (!right) return left;
    const boards = mergeBoards(left.boards, right.boards);
    const settings = mergeMap(left.settings, right.settings, latest);
    // A Daily or a synchronized Classic puzzle can be solved on two offline devices.
    // Keep the first solve as one record, regardless of how many times it is uploaded.
    const solves = mergeMap(left.solves, right.solves, (a, b) => a.stamp <= b.stamp ? a : b);
    const spent = mergeMap(left.spent, right.spent, Math.max);
    const reset = right.reset > left.reset ? right.reset : left.reset;
    const classicCount = Math.max(left.classicCount, right.classicCount);
    const clock = Math.max(left.clock, right.clock);
    if (boards === left.boards && settings === left.settings && solves === left.solves && spent === left.spent &&
        reset === left.reset && classicCount === left.classicCount && clock === left.clock) return left;
    return { ...left, boards, settings, solves, spent, reset, classicCount, clock };
  }

  function hints(state) {
    let balance = state.base.hints;
    for (const { reward } of Object.values(state.solves)) balance += reward;
    for (const spent of Object.values(state.spent)) balance -= spent;
    return Math.max(0, balance);
  }

  function view(state, deviceSelection, date) {
    const stats = state.reset ? { total: 0, solved: {}, best: {}, daily: { streak: 0, last: null, solved: {} } } :
      copy(state.base.stats);
    for (const { stamp, difficulty, date, time, hints } of Object.values(state.solves)) {
      if (stamp <= state.reset || (date && stats.daily.solved[date])) continue;
      stats.total++;
      stats.solved[difficulty] = (stats.solved[difficulty] || 0) + 1;
      if (!hints && (stats.best[difficulty] == null || time < stats.best[difficulty])) stats.best[difficulty] = time;
      if (date) {
        stats.daily.solved[date] = true;
        if (!stats.daily.last || date > stats.daily.last) stats.daily.last = date;
      }
    }
    const settings = Object.fromEntries(Object.entries(state.settings).map(([key, entry]) => [key, entry.value]));
    const classic = {};
    let recent = '';
    let slot = null;
    for (const [key, { stamp, game }] of Object.entries(state.boards)) {
      if (game.mode !== 'daily') classic[key] = copy(game);
      if (stamp > recent && (game.mode !== 'daily' || game.date === date)) {
        recent = stamp;
        slot = game.difficulty;
      }
    }
    const preferred = { ...state.preferred };
    if (slot) {
      preferred.active = slot === 'daily' ? 'daily' : 'classic';
      if (slot !== 'daily') preferred.activeDifficulty = preferred.lastDifficulty = slot;
    }
    return {
      ...preferred, ...deviceSelection, classicCount: state.classicCount,
      settings, stats, hints: hints(state), games: { classic, daily: daily(state, date) }
    };
  }

  function daily(state, date) {
    const entry = state?.boards['daily:' + date];
    return entry ? copy(entry.game) : null;
  }

  function cache(name) {
    let database;
    async function access(userId, state) {
      database ||= new Promise((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => request.result.createObjectStore('saves');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const db = await database;
      // The read and merge share a transaction so another tab's pending edits survive.
      return new Promise((resolve, reject) => {
        const transaction = db.transaction('saves', state ? 'readwrite' : 'readonly');
        const saves = transaction.objectStore('saves');
        const read = saves.get(userId);
        let joined;
        read.onsuccess = function () {
          joined = merge(read.result, state);
          if (state && joined !== read.result) saves.put(joined, userId);
        };
        transaction.oncomplete = () => resolve(joined);
        transaction.onabort = () => reject(transaction.error);
      });
    }
    return access;
  }

  window.SBCloudSave = { create, change, merge, hints, view, daily, selection, cache, puzzleKey, slotKey };
})();
