/* =========================================================================
   Star Battle — UI & game flow
   ========================================================================= */
(function () {
  'use strict';

  const SB = window.SB;
  const I18n = window.SBI18n;
  const t = I18n.t;
  const fmtTime = I18n.time;
  const LS_KEY = window.__SB_TEST__ ? 'starbattle.test.v1' : 'starbattle.v1';
  const THEME_KEY = LS_KEY + '.theme';
  const LANGUAGE_KEY = LS_KEY + '.language';
  const STARTING_HINTS = 3;
  const HISTORY_LIMIT = 250;
  const EASY_REGIONS = [{ count: 1, min: 2, max: 2 }];
  const MEDIUM_REGIONS = [
    { count: 1, min: 3, max: 3 },
    { count: 1, min: 4, max: 5 }
  ];
  const HARD_REGIONS = [
    { count: 2, min: 3, max: 5 },
    { count: 2, min: 5, max: 6 }
  ];

  const DIFFS = {
    easy:   { N: 6,  S: 1, hintReward: 1, requiredRegionSizes: EASY_REGIONS, logicTarget: { min: 1, max: 3 } },
    medium: { N: 8,  S: 1, hintReward: 1, requiredRegionSizes: MEDIUM_REGIONS, logicTarget: { min: 2, max: 3 } },
    // Hard must be solvable by the grading deductions; Expert must go beyond them.
    hard:   { N: 9,  S: 2, hintReward: 1, requiredRegionSizes: HARD_REGIONS, logicTarget: { min: 2, max: 3, required: true } },
    expert: { N: 9,  S: 2, hintReward: 2, logicTarget: { min: 4, max: 4, required: true } },
    // master = former Expert (10x10, 2 stars) + a few minimal regions
    master: { N: 10, S: 2, hintReward: 2, smallRegions: true, logicTarget: { min: 4, max: 4 } },
    // Keep the original easing for the date-seeded Daily puzzles.
    daily:  { N: 9,  S: 2, hintReward: 3, smallRegions: true }
  };
  const STAR_PATH = 'M12 2.2l3.09 6.26 6.91 1-5 4.87 1.18 6.87L12 17.98l-6.18 3.22L7 14.33l-5-4.87 6.91-1z';
  // premade color schemes (themes.css); body.theme-<name>
  const THEMES = ['night', 'daylight', 'ocean', 'forest', 'sunset', 'mono', 'candy', 'slate', 'mint', 'sepia'];
  const CELL_STATES = ['cellEmpty', 'cellStar', 'cellMark', 'cellAuto'];
  const UNIT_LABELS = ['unitRow', 'unitColumn', 'unitRegion'];
  const desktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + STAR_PATH + '"/></svg>';
  const X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  const $ = function (sel) { return document.querySelector(sel); };
  const board = $('#board');
  const boardWrap = document.querySelector('.boardwrap');
  const boardViewport = $('#boardViewport');
  const fitBoardButton = $('#btnFitBoard');
  const timerEl = $('#timer');
  const statusEl = $('#status');
  const starCounters = $('#starCounters');
  const modalEl = $('#modal');
  const modalBody = $('#modalBody');
  const hintPanel = $('#hintPanel');
  const practicePanel = $('#practicePanel');

  /* ------------------------------ state ------------------------------ */
  let store = null;
  let game = null;
  let cellEls = [];
  let paused = false;
  let generating = false;
  let hintPreview = null;
  let practice = null;
  let modalOpener = null;
  let refreshModal = null;
  let online = null;
  let lastTick = performance.now();
  let tickCount = 0;
  let press = null;
  let hoveredCell = null;
  let audioCtx = null;
  const fingers = new Map();
  const boardZoom = { scale: 1, x: 0, y: 0 };
  let pinch = null;

  /* gesture state for instant tap + reversible painting */
  const MOUSE_PRESS = { duration: 450, cueDelay: 160, dragSlop: 14 };
  const TOUCH_PRESS = { duration: 600, cueDelay: 200, dragSlop: 12 };
  const MAX_BOARD_ZOOM = 3;

  const pad = function (n) { return String(n).padStart(2, '0'); };
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function dailyStats(solved) {
    // Compare calendar days in UTC so daylight-saving changes cannot break a streak.
    const dayNumber = date => Date.parse(date + 'T00:00:00Z') / 86400000;
    const days = Object.keys(solved).filter(date => solved[date]).map(dayNumber)
      .filter(Number.isFinite).sort((a, b) => a - b);
    const today = dayNumber(todayKey());
    let previous = -Infinity, run = 0, current = 0, longest = 0;
    for (const day of days) {
      run = day === previous + 1 ? run + 1 : 1;
      if (day === today || day === today - 1) current = run;
      longest = Math.max(longest, run);
      previous = day;
    }
    return { count: days.length, current, longest };
  }
  function pointerControls() {
    return t(desktopPointer.matches ? 'mouseControls' : 'touchControls');
  }

  function updateControlsHint() {
    const hint = $('.controls-hint');
    if (hint) hint.innerHTML = desktopPointer.matches
      ? t('mouseControlsShort') + '<br>' + t('keyboardControls')
      : pointerControls();
  }

  /* ----------------------------- storage ----------------------------- */
  function defaultStore() {
    return {
      settings: { sound: true, haptics: true, autoMark: true, seenRules: false, colorblind: false,
        starCounters: false, relaxedMode: false, theme: 'night', language: 'system' },
      stats: { total: 0, solved: {}, best: {}, daily: { streak: 0, last: null, solved: {} } },
      classicCount: 0,
      lastDifficulty: 'easy',
      active: 'classic',
      activeDifficulty: 'easy',
      hints: STARTING_HINTS,    // hint economy: shared across all difficulties
      games: { classic: {}, daily: null }
    };
  }

  function loadStore() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { raw = null; }
    const save = normalizeStore(raw);
    save.settings.theme = readTheme() || save.settings.theme;
    save.settings.language = I18n.preference(readPreference(LANGUAGE_KEY) ?? save.settings.language);
    return save;
  }

  function normalizeStore(raw) {
    const def = defaultStore();
    if (!raw || typeof raw !== 'object') return def;
    const out = Object.assign({}, def, raw);
    out.settings = Object.assign({}, def.settings, raw.settings || {});
    out.settings.language = I18n.preference(out.settings.language);
    out.stats = Object.assign({}, def.stats, raw.stats || {});
    out.stats.solved = Object.assign({}, (raw.stats && raw.stats.solved) || {});
    out.stats.best = Object.assign({}, (raw.stats && raw.stats.best) || {});
    out.stats.daily = Object.assign({}, def.stats.daily, (raw.stats && raw.stats.daily) || {});
    out.stats.daily.solved = Object.assign({}, (raw.stats && raw.stats.daily && raw.stats.daily.solved) || {});
    out.games = Object.assign({}, def.games, raw.games || {});
    // per-difficulty classic saves + migrate legacy single slot
    const rawClassic = raw.games && raw.games.classic;
    let classic = {};
    if (rawClassic && !Array.isArray(rawClassic)) {
      if (rawClassic.difficulty && Array.isArray(rawClassic.cells)) {
        classic[rawClassic.difficulty] = rawClassic;          // legacy single classic slot
      } else {
        classic = rawClassic;                                 // already per-difficulty
      }
    }
    out.games.classic = classic;
    if (out.games.daily === undefined) out.games.daily = null;
    return out;
  }

  function readTheme() {
    const theme = readPreference(THEME_KEY);
    return THEMES.includes(theme) ? theme : null;
  }

  function readPreference(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function savePreference(key, value) {
    // A board autosave in another tab should not overwrite appearance or language choices.
    try { localStorage.setItem(key, value); } catch (e) { /* keep the game save as a fallback */ }
  }

  function serializeGame(g) {
    return {
      mode: g.mode, difficulty: g.difficulty, seed: g.seed, number: g.number, date: g.date,
      N: g.N, S: g.S, regions: g.regions, solution: g.solution, cells: g.cells,
      elapsed: Math.round(g.elapsed), hints: g.hints, solved: !!g.solved,
      undo: g.undo, redo: g.redo, result: g.result
    };
  }

  function readHistory(list, size) {
    if (!Array.isArray(list)) return [];
    return list.slice(-HISTORY_LIMIT).filter(entry => entry && Array.isArray(entry.cells) &&
      entry.cells.length === size && entry.cells.every(cell => Number.isInteger(cell) && cell >= 0 && cell <= 3)
    ).map(entry => {
      const snapshot = { cells: entry.cells.slice() };
      if (Number.isFinite(entry.elapsed) && entry.elapsed >= 0) snapshot.elapsed = entry.elapsed;
      return snapshot;
    });
  }

  function deserializeGame(o) {
    if (!o || !Array.isArray(o.regions) || !Array.isArray(o.cells)) return null;
    if (!Number.isInteger(o.N) || o.N < 4 || o.N > 12) return null;
    if (o.S !== 1 && o.S !== 2) return null;
    if (o.regions.length !== o.N * o.N || o.cells.length !== o.N * o.N) return null;
    if (!o.regions.every(region => Number.isInteger(region) && region >= 0 && region < o.N) ||
        !o.cells.every(cell => Number.isInteger(cell) && cell >= 0 && cell <= 3)) return null;
    if (!Array.isArray(o.solution) || !o.solution.every(i => Number.isInteger(i) && i >= 0 && i < o.cells.length)) return null;
    const elapsed = Number.isFinite(o.elapsed) ? Math.max(0, o.elapsed) : 0;
    const hints = Number.isInteger(o.hints) ? Math.max(0, o.hints) : 0;
    let result = null;
    if (o.result && Number.isFinite(o.result.time) && Number.isInteger(o.result.hints)) {
      result = { time: Math.max(0, o.result.time), hints: Math.max(0, o.result.hints) };
    } else if (o.solved) {
      result = { time: elapsed, hints };
    }
    return {
      mode: o.mode === 'daily' ? 'daily' : 'classic',
      difficulty: DIFFS[o.difficulty] ? o.difficulty : 'medium',
      seed: o.seed, number: o.number || 0, date: o.date || null,
      N: o.N, S: o.S, regions: o.regions, solution: o.solution,
      cells: o.cells.slice(), elapsed, hints, solved: !!o.solved, result,
      undo: readHistory(o.undo, o.cells.length), redo: readHistory(o.redo, o.cells.length)
    };
  }

  function persist(edit = {}) {
    if (!store) return;
    let saved = null;
    if (game && !practice) {
      saved = serializeGame(game);
      if (game.mode === 'daily') {
        store.games.daily = saved;
      } else {
        if (!store.games.classic) store.games.classic = {};
        store.games.classic[game.difficulty] = saved;
      }
    }
    if (online?.save?.(store, saved, edit)) return;
    try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) { /* ignore quota */ }
  }

  /* --------------------------- game creation -------------------------- */
  function createGame(mode, difficulty) {
    const cfg = DIFFS[difficulty] || DIFFS.medium;
    const date = mode === 'daily' ? todayKey() : null;
    const seed = mode === 'daily'
      ? SB.hashString('starbattle-daily-v1-' + date)
      : ((Math.random() * 4294967296) >>> 0);

    let p = null;
    for (let attempt = 0; attempt < 2 && !p; attempt++) {
      const candidate = SB.generatePuzzle(cfg.N, cfg.S, SB.mulberry32(seed + attempt), {
        budgetMs: cfg.requiredRegionSizes ? undefined : 0,
        maxAttempts: 700,
        smallRegions: cfg.smallRegions,
        requiredRegionSizes: cfg.requiredRegionSizes,
        logicTarget: mode === 'classic' ? cfg.logicTarget : undefined
      });
      if (candidate?.unique) p = candidate;
    }
    if (!p) return null;

    let number = 0;
    if (mode === 'classic') {
      store.classicCount = (store.classicCount || 0) + 1;
      number = store.classicCount;
    }
    return {
      mode: mode,
      difficulty: difficulty,
      seed: seed,
      number: number,
      date: date,
      N: p.N, S: p.S,
      regions: p.regions,
      solution: p.solution,
      cells: new Array(p.N * p.N).fill(0),
      elapsed: 0, hints: 0, solved: false, result: null, undo: [], redo: []
    };
  }

  function startGame(mode, difficulty) {
    if (generating) return;
    if (practice) leavePractice();
    cancelPending();
    clearHint();
    generating = true;
    if (game) persist();
    showLoading(true);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        const g = createGame(mode, difficulty);
        generating = false;
        showLoading(false);
        if (!g) {
          if (game) render();
          setStatus(t('generateError'), true);
          return;
        }
        game = g;
        store.active = mode === 'daily' ? 'daily' : 'classic';
        if (mode === 'classic') { store.lastDifficulty = difficulty; store.activeDifficulty = difficulty; }
        lastTick = performance.now();
        buildBoard();
        layoutBoard();
        render();
        persist({ board: true });
        syncPills();
        offerWelcome();
      });
    });
  }

  function resumeGame(saved) {
    if (!saved) return;
    if (practice) leavePractice();
    cancelPending();
    clearHint();
    if (game) persist();
    activateGame(saved);
    persist();
  }

  function activateGame(saved) {
    game = saved;
    if (!game.undo) game.undo = [];
    if (!game.redo) game.redo = [];
    if (game.solved && !game.result) game.result = { time: game.elapsed, hints: game.hints };
    store.active = saved.mode === 'daily' ? 'daily' : 'classic';
    if (saved.mode === 'classic') { store.lastDifficulty = saved.difficulty; store.activeDifficulty = saved.difficulty; }
    lastTick = performance.now();
    recomputeAuto();
    buildBoard();
    layoutBoard();
    render();
    syncPills();
  }

  function hasProgress(g) {
    if (!g || g.solved) return false;
    for (let i = 0; i < g.cells.length; i++) {
      if (g.cells[i] === 1 || g.cells[i] === 2) return true;
    }
    return false;
  }

  /* ------------------------------ loading ----------------------------- */
  function showLoading(on) {
    const el = $('#loading');
    el.hidden = !on;
    boardViewport.style.visibility = on ? 'hidden' : '';
    fitBoardButton.hidden = on || boardZoom.scale === 1;
    updateTimer();
  }

  /* ------------------------------- board ------------------------------ */
  function colorRegions(N, regions) {
    const adj = [];
    for (let i = 0; i < N; i++) adj.push(new Set());
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const i = r * N + c, g = regions[i];
        if (c < N - 1) {
          const h = regions[i + 1];
          if (h !== g) { adj[g].add(h); adj[h].add(g); }
        }
        if (r < N - 1) {
          const h = regions[i + N];
          if (h !== g) { adj[g].add(h); adj[h].add(g); }
        }
      }
    }
    const order = [];
    for (let i = 0; i < N; i++) order.push(i);
    order.sort(function (a, b) { return adj[b].size - adj[a].size; });
    const col = new Array(N).fill(-1);
    for (const g of order) {
      const used = new Set();
      for (const h of adj[g]) if (col[h] >= 0) used.add(col[h]);
      let k = 0;
      while (used.has(k)) k++;
      col[g] = k % 10;
    }
    return col;
  }

  function buildBoard() {
    if (!game) return;
    const N = game.N, regions = game.regions;
    const colors = colorRegions(N, regions);

    setBoardZoom(1, 0, 0);
    board.innerHTML = '';
    board.style.gridTemplateColumns = 'repeat(' + N + ', 1fr)';
    board.style.gridTemplateRows = 'repeat(' + N + ', 1fr)';
    board.setAttribute('aria-rowcount', String(N));
    board.setAttribute('aria-colcount', String(N));

    cellEls = new Array(N * N);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < N * N; i++) {
      const g = regions[i];
      const el = document.createElement('div');
      el.className = 'cell g' + colors[g];
      el.dataset.i = String(i);
      el.setAttribute('role', 'gridcell');
      el.tabIndex = i === 0 ? 0 : -1;
      el._base = el.className;
      el.innerHTML = '<span class="star">' + STAR_SVG + '</span><span class="mark">' + X_SVG + '</span>';
      cellEls[i] = el;
      frag.appendChild(el);
    }
    board.appendChild(frag);

    // Region borders on a single SVG layer: every boundary is one continuous
    // line, and square caps make the corners overlap (no notches).
    let d = '';
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const i = r * N + c, g = regions[i];
        if (r === 0 || regions[i - N] !== g) d += 'M' + c + ' ' + r + 'h1';
        if (c === 0 || regions[i - 1] !== g) d += 'M' + c + ' ' + r + 'v1';
        if (r === N - 1) d += 'M' + c + ' ' + (r + 1) + 'h1';
        if (c === N - 1) d += 'M' + (c + 1) + ' ' + r + 'v1';
      }
    }
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'regionlines');
    svg.setAttribute('viewBox', '0 0 ' + N + ' ' + N);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.appendChild(path);
    board.appendChild(svg);
  }

  function layoutBoard() {
    if (!game) return;
    const availW = boardWrap.clientWidth - 6;
    const availH = boardWrap.clientHeight - 6;
    const size = Math.max(140, Math.min(availW, availH, 900));
    const previous = parseFloat(boardViewport.style.width);
    if (size === previous) return;
    cancelPending();
    boardViewport.style.width = size + 'px';
    boardViewport.style.height = size + 'px';
    const ratio = previous > 0 ? size / previous : 1;
    setBoardZoom(boardZoom.scale, boardZoom.x * ratio, boardZoom.y * ratio);
  }

  function setBoardZoom(scale, x, y) {
    const limit = boardViewport.clientWidth * (1 - scale);
    boardZoom.scale = scale;
    boardZoom.x = Math.max(limit, Math.min(0, x));
    boardZoom.y = Math.max(limit, Math.min(0, y));
    board.style.transform = scale === 1 ? '' :
      'translate(' + boardZoom.x + 'px, ' + boardZoom.y + 'px) scale(' + scale + ')';
    fitBoardButton.hidden = generating || scale === 1;
  }

  /* ------------------------------ render ------------------------------ */
  function counts() {
    const N = game.N, cells = game.cells, regions = game.regions;
    const row = new Array(N).fill(0), col = new Array(N).fill(0), reg = new Array(N).fill(0);
    const stars = [];
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] === 1) {
        stars.push(i);
        row[(i / N) | 0]++; col[i % N]++; reg[regions[i]]++;
      }
    }
    return { row: row, col: col, reg: reg, stars: stars };
  }

  function updateStarCounters(c) {
    const selected = game && store.settings.starCounters && selectedCell();
    starCounters.hidden = !selected;
    board.classList.toggle('show-counters', !!selected);
    if (!selected) return;

    c = c || counts();
    const i = Number(selected.dataset.i), N = game.N;
    const row = (i / N) | 0, col = i % N;
    const labels = [t('counterRow', { n: row + 1 }), t('counterColumn', { n: col + 1 }), t('counterRegion')];
    const placed = [c.row[row], c.col[col], c.reg[game.regions[i]]];
    for (let k = 0; k < placed.length; k++) {
      const remaining = game.S - placed[k];
      const text = t(remaining < 0 ? 'counterExtra' : 'counterLeft', { group: labels[k], n: Math.abs(remaining) });
      const value = starCounters.children[k];
      if (value.textContent !== text) value.textContent = text;
    }
  }

  function render() {
    if (!game) return;
    const N = game.N, S = game.S, cells = game.cells, regions = game.regions;
    const c = counts();
    const bad = new Set();

    for (const i of c.stars) {
      const r = (i / N) | 0, col = i % N;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nr = r + dr, nc = col + dc;
          if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
          const j = nr * N + nc;
          if (cells[j] === 1) { bad.add(i); bad.add(j); }
        }
      }
    }

    let solved = !bad.size;
    for (let k = 0; k < N && solved; k++) {
      if (c.row[k] !== S || c.col[k] !== S || c.reg[k] !== S) solved = false;
    }
    if (solved && !game.solved && !practice) {
      game.solved = true;
      onSolved();
    }
    board.classList.toggle('solved', game.solved);

    // a row/column/region with no empty cells left but NOT enough stars -> its X marks are flagged
    const rowEmpty = new Array(N).fill(0), colEmpty = new Array(N).fill(0), regEmpty = new Array(N).fill(0);
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] === 0) {
        rowEmpty[(i / N) | 0]++; colEmpty[i % N]++; regEmpty[regions[i]]++;
      }
    }
    const rowUnderFull = new Array(N).fill(false), colUnderFull = new Array(N).fill(false), regUnderFull = new Array(N).fill(false);
    for (let k = 0; k < N; k++) {
      rowUnderFull[k] = rowEmpty[k] === 0 && c.row[k] < S;
      colUnderFull[k] = colEmpty[k] === 0 && c.col[k] < S;
      regUnderFull[k] = regEmpty[k] === 0 && c.reg[k] < S;
    }

    let overflow = false;
    let blocked = false;
    const exercise = practice ? (press && press.painting ? press.exercise : practiceExercise()) : null;
    const guide = exercise || hintPreview;
    for (let i = 0; i < cellEls.length; i++) {
      const el = cellEls[i];
      const st = cells[i];
      const r = (i / N) | 0, col = i % N, region = regions[i];
      const touching = bad.has(i);
      const excess = st === 1 && (c.row[r] > S || c.col[col] > S || c.reg[region] > S);
      const blockedMark = (st === 2 || st === 3) && (rowUnderFull[r] || colUnderFull[col] || regUnderFull[region]);
      overflow = overflow || excess;
      blocked = blocked || blockedMark;

      let cls = el._base;
      if (st === 1) cls += ' s1';
      else if (st === 2) cls += ' s2';
      else if (st === 3) cls += ' s3';
      if (touching || excess) cls += ' bad';
      if (blockedMark) cls += ' markbad';
      const source = guide && guide.source.includes(i);
      const target = guide && guide.targets.includes(i);
      if (source) cls += ' guide-source';
      if (target) cls += ' guide-target';
      if (el.className !== cls) el.className = cls;
      const coordinates = t('cellCoordinates', { row: r + 1, column: col + 1, region: region + 1 });
      const parts = [coordinates, t(CELL_STATES[st])];
      if (touching) parts.push(t('cellTouch'));
      else if (excess) parts.push(t('cellExcess'));
      else if (blockedMark) parts.push(t('cellBlocked'));
      if (target || source) parts.push(t(target ? 'cellTarget' : 'cellSource'));
      const label = parts.join(', ');
      if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
    }

    const total = N * S;
    let msg;
    let warn = false;
    if (exercise) {
      msg = t('practiceStatus');
    } else if (game.solved) {
      msg = t('solvedIn', { time: fmtTime(game.elapsed) });
    } else if (bad.size) {
      msg = t('starsTouch');
      warn = true;
    } else if (overflow) {
      msg = t('starsOverflow');
      warn = true;
    } else if (blocked) {
      msg = t('starsBlocked');
      warn = true;
    } else {
      msg = t('starsPlaced', { placed: c.stars.length, total });
    }
    setStatus(msg, warn);
    updateStarCounters(c);

    $('#puzzleLabel').textContent = puzzleLabel();
    $('#btnUndo').disabled = game.undo.length === 0 || game.solved;
    $('#btnRepeat').disabled = game.redo.length === 0 || game.solved;
    const hint = $('#btnHint');
    hint.disabled = !!exercise || game.solved || (!hintPreview && !(store.hints > 0));
    hint.setAttribute('aria-label', t('hintBalance', { count: I18n.number(store.hints || 0) }));
    $('#hintCount').textContent = String(store.hints || 0);
    $('#btnPuzzle').disabled = !!exercise;
    if (exercise) renderPractice(exercise);
    updateTimer();
  }

  function puzzleLabel() {
    if (!game) return t('loading');
    const difficulty = game.mode === 'daily' ? 'daily' : game.difficulty;
    const parts = [t(practice ? 'practice' : difficulty)];
    if (game.mode === 'daily') parts.push(I18n.shortDate(game.date || todayKey()));
    return parts.concat(game.N + '×' + game.N, game.S + '★').join(' · ');
  }

  function setStatus(msg, warn) {
    if (statusEl.textContent !== msg) statusEl.textContent = msg;
    statusEl.classList.toggle('warn', !!warn);
  }

  // colorblind mode toggle on <body>
  function applyColorblind() {
    if (!store) return;
    document.body.classList.toggle('colorblind', !!store.settings.colorblind);
  }

  function applyTheme(theme) {
    const selected = THEMES.includes(theme) ? theme : 'night';
    store.settings.theme = selected;
    for (const name of THEMES) document.body.classList.toggle('theme-' + name, name === selected);
    const chrome = $('meta[name="theme-color"]');
    if (chrome) chrome.content = getComputedStyle(document.body).getPropertyValue('--bg').trim();
    const picker = modalBody.querySelector('[data-theme]');
    if (picker) picker.value = selected;
  }

  function applyLanguage() {
    if (!I18n.use(store.settings.language)) return false;
    I18n.apply($('#app'));
    $('meta[name="description"]')?.setAttribute('content', t('appDescription'));
    board.setAttribute('aria-label', t(practice ? 'practiceBoard' : 'board'));
    $('#puzzleLabel').textContent = puzzleLabel();
    if (hintPreview) renderHintStage();
    updateControlsHint();
    return true;
  }

  function updateLanguage() {
    if (!applyLanguage()) return;
    render();
    syncPills();
    if (!modalEl.hidden) refreshModal?.();
  }

  function syncPills() {
    const activeDiff = game && !practice ? (game.mode === 'daily' ? 'daily' : game.difficulty) : null;
    document.querySelectorAll('.pill').forEach(function (p) {
      const active = p.dataset.diff === activeDiff;
      p.classList.toggle('active', active);
      p.setAttribute('aria-pressed', String(active));
    });
    const dot = $('#dailyDot');
    if (dot) {
      const solved = !!store.stats.daily.solved[todayKey()];
      dot.hidden = false;
      dot.classList.toggle('solved', solved);
      dot.classList.toggle('glow', !solved);
      dot.closest('.pill').setAttribute('aria-label', t(solved ? 'dailySolved' : 'dailyUnsolved'));
    }
  }

  /* ------------------------------- timer ------------------------------ */
  function updateTimer() {
    if (!timerEl) return;
    timerEl.hidden = !!practice || (store.settings.relaxedMode && (!game || generating || !game.solved));
    const text = fmtTime(game ? game.elapsed : 0);
    if (timerEl.textContent !== text) timerEl.textContent = text;
    timerEl.classList.toggle('paused', !!game && (paused || game.solved));
  }

  function startTimerLoop() {
    setInterval(function () {
      const now = performance.now();
      const running = game && !game.solved && !practice && !paused && !generating && !document.hidden;
      const elapsed = now - lastTick;
      if (running) game.elapsed += elapsed;
      online?.activity?.tick(running ? game : null, elapsed, now);
      lastTick = now;
      tickCount++;
      updateTimer();
      if (running && tickCount % 10 === 0) persist();
      online?.tick?.();
    }, 500);
  }

  /* --------------------------- public hooks --------------------------- */
  window.__SBAPP = {
    get game() { return game; },
    get store() { return store; },
    startGame: startGame,
    resumeGame: resumeGame,
    render: render
  };

  /* ---------------------------- interaction --------------------------- */
  function snapshotMove(resetTimer) {
    const move = { cells: game.cells.slice() };
    if (resetTimer) move.elapsed = game.elapsed;
    return move;
  }

  function pushUndo(resetTimer) {
    clearHint();
    game.undo.push(snapshotMove(resetTimer));
    if (game.undo.length > HISTORY_LIMIT) game.undo.shift();
    game.redo.length = 0;
  }

  function recomputeAuto() {
    if (!game) return;
    const N = game.N, cells = game.cells;
    for (let i = 0; i < cells.length; i++) if (cells[i] === 3) cells[i] = 0;
    if (!store.settings.autoMark) return;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] !== 1) continue;
      const r = (i / N) | 0, c = i % N;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
          const j = nr * N + nc;
          if (cells[j] === 0) cells[j] = 3;
        }
      }
    }
  }

  function afterMove(kind) {
    recordMove();
    recomputeAuto();
    if (kind === 'star') { playPlace(); vibrate(12); }
    else if (kind === 'mark') { playMark(); vibrate(6); }
    else { playClear(); vibrate(4); }
    render();
    persist({ board: true });
  }

  function recordMove() {
    if (!practice) online?.activity?.move(game);
  }

  // tap cycle: empty -> note -> star -> empty
  function applyTapCycle(i) {
    if (!game || game.solved || !canEditCell(i)) return;
    const st = game.cells[i];
    pushUndo();
    if (st === 1) { game.cells[i] = 0; afterMove('clear'); }                 // star -> clear
    else if (st === 2) { game.cells[i] = 1; afterMove('star'); }             // note -> star
    else { game.cells[i] = 2; afterMove('mark'); }                           // empty (or auto) -> note
  }

  function placeStar(i, toggle = false) {
    if (!game || game.solved || !canEditCell(i)) return;
    const wasStar = game.cells[i] === 1;
    if (wasStar && !toggle) return;
    pushUndo();
    game.cells[i] = wasStar ? 0 : 1;
    afterMove(wasStar ? 'clear' : 'star');
  }

  function doMark(i) {
    if (!game || game.solved || generating || !canEditCell(i)) return;
    const st = game.cells[i];
    if (st === 3) return;
    const next = st === 2 ? 0 : 2;
    pushUndo();
    game.cells[i] = next;
    afterMove(next === 2 ? 'mark' : 'clear');
  }

  // Reset puzzle: clear every star and note on THIS puzzle (keeps the same layout); undoable
  function resetPuzzle() {
    if (!game || practice || generating) return;
    cancelPending();
    pushUndo(true);
    game.cells.fill(0);
    game.solved = false;
    game.elapsed = 0;              // reset also resets the timer
    lastTick = performance.now();
    recomputeAuto();
    render();
    updateTimer();
    persist({ board: true });
    playClear();
    vibrate(8);
  }

  function restoreMove(from, to) {
    if (!game || game.solved || generating) return;
    cancelPending();
    const snap = game[from].pop();
    if (!snap) return;
    const focused = document.activeElement;
    clearHint();
    const resetTimer = snap.elapsed !== undefined;
    game[to].push(snapshotMove(resetTimer));
    game.cells = snap.cells.slice();
    if (resetTimer) {
      game.elapsed = snap.elapsed;
      lastTick = performance.now();
    }
    recordMove();
    recomputeAuto();
    playClear();
    vibrate(4);
    render();
    if (focused && (hintPanel.contains(focused) || focused.disabled)) focusSelectedCell();
    persist({ board: true });
  }

  function undo() { restoreMove('undo', 'redo'); }
  function redo() { restoreMove('redo', 'undo'); }

  /* ------------------------------- hints ------------------------------ */
  function unitLabel(unit, N) {
    return t(UNIT_LABELS[(unit / N) | 0], { n: unit % N + 1 });
  }

  function explainDeduction(move, N) {
    const group = move.unit === undefined ? '' : unitLabel(move.unit, N);
    switch (move.kind) {
      case 'touching': return t('hintTouching');
      case 'full': return t('hintFull', { group });
      case 'space': return t('hintSpace', { group });
      case 'overlap': return t('hintOverlap', { group, other: unitLabel(move.other, N) });
      case 'arrangements': return t(move.place.length ? 'hintArrangementsPlace' : 'hintArrangementsMark', { group });
      case 'surrounded': return t('hintSurrounded', { group });
      case 'group': return t('hintGroup');
    }
  }

  function hintInRow(cell, value, why) {
    const N = game.N;
    const row = (cell / N) | 0;
    const source = Array.from({ length: N }, (_, col) => row * N + col);
    return { source, look: () => t('lookUnit', { group: unitLabel(row, N) }), why, changes: [[cell, value]] };
  }

  function chooseHint() {
    const { N, S, regions, cells, solution } = game;
    const answer = new Set(solution);
    const wrongStar = cells.findIndex((cell, i) => cell === 1 && !answer.has(i));
    const wrongMark = cells.findIndex((cell, i) => cell >= 2 && answer.has(i));
    let completion = solution;
    if (wrongStar >= 0 || wrongMark >= 0) {
      // An older puzzle can have a different valid solution. Check before calling a choice a conflict.
      const found = [];
      const possible = SB.countSolutions(N, S, regions, 1, 60000, found, cells);
      if (possible < 0) return null;
      if (possible === 0) {
        const cell = wrongStar >= 0 ? wrongStar : wrongMark;
        const symbol = wrongStar >= 0 ? '★' : '✕';
        return hintInRow(cell, 0, () => t('hintConflict', { symbol }));
      }
      completion = found[0];
    }

    const move = SB.findDeduction(N, S, regions, cells);
    if (move) {
      const look = () => move.kind === 'touching' ? t('lookTouching') :
        move.kind === 'group' ? t('lookGroups') : t('lookUnit', { group: unitLabel(move.unit, N) });
      return { source: move.source, look, why: () => explainDeduction(move, N),
        changes: move.place.map(i => [i, 1]).concat(move.mark.map(i => [i, 2])) };
    }

    const target = completion.find(i => cells[i] !== 1);
    if (target === undefined) return null;
    const without = cells.slice();
    without[target] = 2;
    const forced = SB.countSolutions(N, S, regions, 1, 60000, undefined, without) === 0;
    return hintInRow(target, 1, () => t(forced ? 'hintForced' : 'hintPossible'));
  }

  function clearHint() {
    if (!hintPreview) return;
    hintPreview = null;
    // Keep the board in place while a swipe that dismissed the hint is in progress.
    if (!press || !press.painting) hintPanel.hidden = true;
  }

  function renderHintStage() {
    const explained = hintPreview.targets.length > 0;
    hintPanel.hidden = false;
    const text = $('#hintText');
    if (explained) {
      const value = hintPreview.changes[0][1];
      const symbol = value === 1 ? '★' : '✕';
      text.textContent = (value ? t('hintAction', { symbol }) + ' ' : '') + hintPreview.why();
    } else {
      text.textContent = hintPreview.look() + ' ' + t('hintUsed');
    }
    text.scrollTop = 0;
    $('#btnExplainHint').hidden = explained;
    $('#btnApplyHint').hidden = !explained;
    return explained;
  }

  function showHintStage() {
    const explained = renderHintStage();
    render();
    // Keep Enter and Space on the hint controls until the mouse moves again.
    hoveredCell = null;
    $(explained ? '#btnApplyHint' : '#btnExplainHint').focus({ preventScroll: true });
  }

  function useHint() {
    if (!game || game.solved || practice || generating) return;
    if (hintPreview) { showHintStage(); return; }
    if (!(store.hints > 0)) return;
    cancelPending();
    const plan = chooseHint();
    if (!plan) {
      playError();
      setStatus(t('hintNotFound'), true);
      return;
    }
    hintPreview = { ...plan, targets: [], opener: document.activeElement };
    game.hints++;
    store.hints--;
    persist({ board: true, spend: true });
    showHintStage();
  }

  function explainHint() {
    if (!hintPreview) return;
    hintPreview.targets = hintPreview.changes.map(([i]) => i);
    showHintStage();
  }

  function closeHintPanel() {
    if (!hintPreview) return;
    const opener = hintPreview.opener;
    clearHint();
    render();
    if (opener && opener !== document.body && opener.isConnected && !opener.disabled) opener.focus({ preventScroll: true });
    else focusSelectedCell();
  }

  function applyHint() {
    if (!hintPreview || !hintPreview.targets.length || game.solved) return;
    cancelPending();
    const changes = hintPreview.changes;
    pushUndo();
    for (const [i, value] of changes) game.cells[i] = value;
    const value = changes[0][1];
    afterMove(value === 1 ? 'star' : value === 2 ? 'mark' : 'clear');
    if (!game.solved && !statusEl.classList.contains('warn')) setStatus(t('hintApplied'));
    focusSelectedCell();
  }

  /* ---------------------------- pointer input -------------------------- */
  function capturePointer(id) {
    try { boardViewport.setPointerCapture(id); }
    catch (error) { /* synthetic pointers cannot be captured */ }
  }

  function releasePointer(id) {
    try { if (boardViewport.hasPointerCapture(id)) boardViewport.releasePointerCapture(id); }
    catch (error) { /* the pointer has already ended */ }
  }

  function pinchPosition() {
    const [a, b] = fingers.values();
    const frame = boardViewport.getBoundingClientRect();
    return {
      x: (a.x + b.x) / 2 - frame.left,
      y: (a.y + b.y) / 2 - frame.top,
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
    };
  }

  function startPinch() {
    const point = pinchPosition();
    pinch = {
      scale: boardZoom.scale, distance: point.distance,
      x: (point.x - boardZoom.x) / boardZoom.scale,
      y: (point.y - boardZoom.y) / boardZoom.scale
    };
  }

  function movePinch() {
    const point = pinchPosition();
    const scale = Math.max(1, Math.min(MAX_BOARD_ZOOM, pinch.scale * point.distance / pinch.distance));
    setBoardZoom(scale, point.x - pinch.x * scale, point.y - pinch.y * scale);
  }

  function endTouch(id) {
    if (!fingers.delete(id) || !pinch) return false;
    if (fingers.size >= 2) startPinch();
    // A finger left on the board after a pinch still belongs to that gesture.
    if (!fingers.size) pinch = null;
    return true;
  }

  function stopHold(p) {
    if (p.timer === null) return;
    clearTimeout(p.timer);
    clearTimeout(p.cueTimer);
    p.timer = null;
    if (p.cue) p.cue.remove();
  }

  function endPress() {
    const p = press;
    press = null;
    stopHold(p);
    if (!hintPreview) hintPanel.hidden = true;
    if (!fingers.has(p.id)) releasePointer(p.id);
    return p;
  }

  function cancelPress() {
    if (press && endPress().changed) { render(); persist({ board: true }); }
  }

  function cancelPending() {
    const ids = [...fingers.keys()];
    fingers.clear();
    pinch = null;
    cancelPress();
    for (const id of ids) releasePointer(id);
  }

  function paintCell(p, i) {
    if (p.exercise && !p.exercise.targets.includes(i)) return false;
    // The mode stays fixed for the whole stroke; crossing back over a cell is a no-op.
    const from = p.paintMode === 'erase' ? 2 : 0;
    if (game.cells[i] !== from) return false;
    if (!p.changed) { pushUndo(); recordMove(); }
    p.changed = true;
    game.cells[i] = from === 0 ? 2 : 0;
    return true;
  }

  function axisInterval(position, delta, min, max) {
    if (!delta) return position >= min && position < max ? [0, 1] : null;
    const a = (min - position) / delta, b = (max - position) / delta;
    return [Math.min(a, b), Math.max(a, b)];
  }

  // Clip each sampled segment to the cells it actually crosses, including after it leaves the board.
  function paintSegment(p, from, to) {
    const { frame } = p;
    const screenDX = to.x - from.x, screenDY = to.y - from.y;
    // Pointer capture can deliver positions over cells that are cropped out by zoom.
    const clipX = axisInterval(from.x, screenDX, frame.left, frame.right);
    const clipY = axisInterval(from.y, screenDY, frame.top, frame.bottom);
    if (!clipX || !clipY) return false;
    const start = Math.max(0, clipX[0], clipY[0]), end = Math.min(1, clipX[1], clipY[1]);
    if (end <= start) return false;
    const { left, top, width, height } = p.grid;
    const x = (from.x - left) / width, y = (from.y - top) / height;
    const dx = screenDX / width, dy = screenDY / height;
    const N = game.N;
    const leftCol = Math.max(0, Math.floor(Math.min(x, x + dx)));
    const rightCol = Math.min(N - 1, Math.floor(Math.max(x, x + dx)));
    const topRow = Math.max(0, Math.floor(Math.min(y, y + dy)));
    const bottomRow = Math.min(N - 1, Math.floor(Math.max(y, y + dy)));
    let changed = false;
    for (let r = topRow; r <= bottomRow; r++) {
      const vertical = axisInterval(y, dy, r, r + 1);
      if (!vertical) continue;
      for (let c = leftCol; c <= rightCol; c++) {
        const horizontal = axisInterval(x, dx, c, c + 1);
        if (!horizontal) continue;
        const enter = Math.max(start, vertical[0], horizontal[0]);
        const exit = Math.min(end, vertical[1], horizontal[1]);
        if (exit - enter > 1e-9 && paintCell(p, r * N + c)) changed = true;
      }
    }
    return changed;
  }

  function movePress(p, event) {
    if (p.longFired) return false;
    const next = { x: event.clientX, y: event.clientY };
    let changed = false;
    if (!p.painting) {
      // Small movements can cross a cell edge without the player intending to swipe.
      if (Math.hypot(next.x - p.start.x, next.y - p.start.y) <= p.dragSlop) return false;
      p.moved = true;
      stopHold(p);
      if (!p.paintMode) return false;
      p.painting = true;
      changed = paintCell(p, p.i);
    }
    changed = paintSegment(p, p.last, next) || changed;
    p.last = next;
    return changed;
  }

  function updatePress(event) {
    const p = press;
    const samples = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
    let changed = false;
    for (const sample of samples) changed = movePress(p, sample) || changed;
    changed = movePress(p, event) || changed;
    if (changed) { recomputeAuto(); render(); }
  }

  boardViewport.addEventListener('pointerdown', function (e) {
    if (!game || generating || !modalEl.hidden || e.button !== 0) return;
    if (e.pointerType !== 'mouse') hoveredCell = null;
    const point = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch') {
      if (press && !fingers.has(press.id)) return;
      fingers.set(e.pointerId, point);
      capturePointer(e.pointerId);
      if (fingers.size >= 2) {
        cancelPress();
        startPinch();
        return;
      }
    } else if (fingers.size) return;
    const el = e.target.closest ? e.target.closest('.cell') : null;
    if (!el || pinch || press || game.solved) return;
    const i = Number(el.dataset.i);
    const exercise = practice ? practiceExercise() : null;
    if (exercise && !exercise.targets.includes(i)) return;

    selectCell(i, e.pointerType === 'mouse');
    const st = game.cells[i];
    const first = cellEls[0].getBoundingClientRect();
    const last = cellEls[cellEls.length - 1].getBoundingClientRect();
    const grid = { left: first.left, top: first.top,
      width: (last.right - first.left) / game.N, height: (last.bottom - first.top) / game.N };
    const timing = e.pointerType === 'mouse' ? MOUSE_PRESS : TOUCH_PRESS;
    const heldAt = performance.now() + timing.duration;
    const p = { id: e.pointerId, i, grid, frame: boardViewport.getBoundingClientRect(), start: point, last: point, exercise,
      cue: null, cueTimer: null, dragSlop: timing.dragSlop,
      paintMode: st === 1 ? null : st === 2 ? 'erase' : 'mark',
      painting: false, moved: false, changed: false, longFired: false };
    press = p;
    p.timer = setTimeout(function () {
      if (press !== p || p.painting || p.moved || document.hidden) return;
      stopHold(p);
      p.longFired = true;
      placeStar(i);
    }, timing.duration);

    if (st !== 1) {
      p.cueTimer = setTimeout(function () {
        if (press !== p || p.timer === null || document.hidden) return;
        // The cue uses the time left in the hold started on pointerdown.
        const remaining = heldAt - performance.now();
        if (remaining <= 0) return;
        const cue = document.createElement('span');
        cue.className = 'press-cue';
        cue.setAttribute('aria-hidden', 'true');
        cue.style.setProperty('--hold-duration', remaining + 'ms');
        p.cue = cue;
        el.appendChild(cue);
      }, timing.cueDelay);
    }

    if (!fingers.has(e.pointerId)) capturePointer(e.pointerId);
  });

  function trackHover(e) {
    if (e.pointerType === 'mouse') hoveredCell = e.target.closest('.cell');
  }

  boardViewport.addEventListener('pointerover', trackHover);
  boardViewport.addEventListener('pointerleave', function (e) {
    if (e.pointerType === 'mouse') hoveredCell = null;
  });

  boardViewport.addEventListener('pointermove', function (e) {
    trackHover(e);
    if (fingers.has(e.pointerId)) {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && fingers.size >= 2) movePinch();
    }
    if (!pinch && press && press.id === e.pointerId) updatePress(e);
  });

  boardViewport.addEventListener('pointerup', function (e) {
    if (endTouch(e.pointerId) || !press || press.id !== e.pointerId) return;
    updatePress(e);
    const p = endPress();
    if (p.changed) {
      if (p.paintMode === 'erase') playClear(); else playMark();
      vibrate(6);
      render();
      persist({ board: true });
    } else if (!p.painting && !p.longFired && !p.moved) {
      applyTapCycle(p.i);
    }
  });

  function interruptPress(e) {
    if (e.type === 'lostpointercapture' && e.target !== boardViewport) return;
    if (!endTouch(e.pointerId) && press && press.id === e.pointerId) cancelPress();
  }
  boardViewport.addEventListener('pointercancel', interruptPress);
  boardViewport.addEventListener('lostpointercapture', interruptPress);


  document.addEventListener('contextmenu', function (e) {
    const touch = e.pointerType === 'touch' || (!e.pointerType && !desktopPointer.matches);
    // Allow touch text selection for the manual copy fallback.
    if (touch && e.target instanceof HTMLTextAreaElement && e.target.hasAttribute('data-share-text')) return;
    e.preventDefault();
  });

  function selectedCell() {
    return board.querySelector('.cell[tabindex="0"]');
  }

  function selectCell(i, focus) {
    const cell = cellEls[i], selected = selectedCell();
    if (selected !== cell) {
      if (selected) selected.tabIndex = -1;
      cell.tabIndex = 0;
      updateStarCounters();
    }
    if (focus) cell.focus({ preventScroll: true });
  }

  function revealCell(cell) {
    if (boardZoom.scale === 1) return;
    const frame = boardViewport.getBoundingClientRect(), rect = cell.getBoundingClientRect();
    const dx = Math.max(0, frame.left - rect.left) + Math.min(0, frame.right - rect.right);
    const dy = Math.max(0, frame.top - rect.top) + Math.min(0, frame.bottom - rect.bottom);
    if (dx || dy) setBoardZoom(boardZoom.scale, boardZoom.x + dx, boardZoom.y + dy);
  }

  function focusSelectedCell() {
    const selected = selectedCell();
    if (selected) {
      revealCell(selected);
      selected.focus({ preventScroll: true });
    }
  }

  const boardKeys = new Map([
    [' ', applyTapCycle], ['enter', applyTapCycle], ['x', doMark],
    ['s', i => placeStar(i, true)], ['z', undo], ['y', redo], ['h', useHint]
  ]);

  function shortcutKey(event) {
    const key = event.key.toLowerCase();
    // Use the printed Latin key's position for Cyrillic input, without remapping Latin layouts.
    return /[\u0400-\u04ff]/.test(key) && /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : key;
  }

  function handleBoardKey(e) {
    if (press || pinch) return;
    const focused = e.target.closest?.('.cell');
    const hovered = hoveredCell?.isConnected ? hoveredCell : null;
    const el = hovered || focused;
    if (!el) return;
    const i = Number(el.dataset.i);
    const N = game.N;
    let ni = i;
    if (e.key === 'ArrowLeft') { if (i % N > 0) ni = i - 1; }
    else if (e.key === 'ArrowRight') { if (i % N < N - 1) ni = i + 1; }
    else if (e.key === 'ArrowUp') { if (i >= N) ni = i - N; }
    else if (e.key === 'ArrowDown') { if (i < N * (N - 1)) ni = i + N; }
    else {
      const action = boardKeys.get(shortcutKey(e));
      if (!action) return;
      e.preventDefault();
      if (!e.repeat) {
        if (hovered && hovered !== focused) selectCell(i, true);
        action(i);
      }
      return;
    }
    e.preventDefault();
    // Subsequent shortcuts follow arrow-key navigation until the mouse moves again.
    hoveredCell = null;
    selectCell(ni, true);
    revealCell(cellEls[ni]);
  }

  /* ------------------------------ practice ---------------------------- */
  function startPractice() {
    if (!game || practice || generating) return;
    cancelPending();
    closeModal();
    clearHint();
    persist();

    // The top-left two-cell region confines its ★ to the first row.
    const regions = [0, 0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3];
    const solution = [1, 7, 8, 14];
    const cells = new Array(16).fill(0);
    const opening = SB.findDeduction(4, 1, regions, cells);
    const given = solution[2];
    cells[given] = 1;
    const selected = selectedCell();
    practice = { previous: game, previousCell: selected ? Number(selected.dataset.i) : 0, opening, given };
    game = { mode: 'practice', N: 4, S: 1, regions, solution, cells, elapsed: 0,
      hints: 0, solved: false, undo: [], redo: [] };
    board.setAttribute('aria-label', t('practiceBoard'));
    document.body.classList.add('practicing');
    recomputeAuto();
    buildBoard();
    render();
    layoutBoard();
    syncPills();
    selectCell(opening.mark[0], true);
  }

  function practiceExercise() {
    const { opening, given } = practice;
    if (!opening.mark.every(i => game.cells[i] === 2)) {
      return { source: opening.source, targets: opening.mark,
        message: desktopPointer.matches ? 'practiceMarkMouse' : 'practiceMarkTouch' };
    }
    const target = game.solution[0];
    if (game.cells[target] !== 1) {
      return { source: [given], targets: [target],
        message: desktopPointer.matches ? 'practiceStarMouse' : 'practiceStarTouch' };
    }
    return { source: [], targets: [], complete: true, message: 'practiceComplete' };
  }

  function canEditCell(i) {
    return !practice || practiceExercise().targets.includes(i);
  }

  function renderPractice(exercise) {
    practicePanel.hidden = false;
    const text = $('#practiceText');
    const description = t(exercise.message);
    const changed = text.textContent !== description;
    if (changed) text.textContent = description;
    const exit = $('#btnExitPractice');
    exit.textContent = t(exercise.complete ? 'playPuzzle' : 'exitPractice');
    exit.classList.toggle('primary', !!exercise.complete);
    const focused = document.activeElement;
    if (changed && !press && focused && board.contains(focused) && focused.matches(':focus-visible')) {
      if (exercise.complete) exit.focus({ preventScroll: true });
      else if (!exercise.targets.includes(Number(focused.dataset.i))) selectCell(exercise.targets[0], true);
    }
  }

  function leavePractice() {
    if (!practice) return;
    cancelPending();
    const previousCell = practice.previousCell;
    game = practice.previous;
    practice = null;
    practicePanel.hidden = true;
    document.body.classList.remove('practicing');
    board.setAttribute('aria-label', t('board'));
    lastTick = performance.now();
    recomputeAuto();
    buildBoard();
    selectCell(previousCell, false);
    render();
    layoutBoard();
    syncPills();
  }

  /* ------------------------------ audio ------------------------------- */
  function ac() {
    if (!store.settings.sound) return null;
    if (!audioCtx) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      } catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function tone(freq, dur, type, gain, when) {
    const ctx = ac();
    if (!ctx) return;
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain || 0.05, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  function playPlace() { tone(700, 0.12, 'sine', 0.05); tone(1050, 0.08, 'sine', 0.018, 0.02); }
  function playMark() { tone(330, 0.06, 'triangle', 0.03); }
  function playClear() { tone(240, 0.055, 'sine', 0.025); }
  function playError() { tone(150, 0.16, 'sawtooth', 0.028); }
  function playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let k = 0; k < notes.length; k++) tone(notes[k], 0.34, 'sine', 0.055, k * 0.1);
  }

  function vibrate(p) {
    if (!store.settings.haptics) return;
    if (navigator.vibrate) {
      try { navigator.vibrate(p); } catch (e) { /* ignore */ }
    }
  }

  /* ------------------------------ modals ------------------------------ */
  function openModal(html, opts) {
    opts = opts || {};
    cancelPending();
    if (modalEl.hidden) modalOpener = document.activeElement;
    modalBody.innerHTML = html;
    I18n.apply(modalBody);
    refreshModal = opts.refresh;
    modalEl.classList.toggle('centered', !!opts.centered);
    modalEl.hidden = false;
    modalBody.parentElement.scrollTop = 0;
    $('#app').inert = true;
    paused = true;
    lastTick = performance.now();
    updateTimer();
    const first = modalBody.querySelector(opts.initialFocus || 'button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  }

  function closeModal() {
    if (modalEl.hidden) return;
    modalEl.hidden = true;
    $('#app').inert = false;
    paused = false;
    lastTick = performance.now();
    updateTimer();
    if (modalOpener && modalOpener !== document.body && modalOpener.isConnected &&
        !modalOpener.disabled && modalOpener.getClientRects().length) {
      modalOpener.focus({ preventScroll: true });
    } else focusSelectedCell();
    modalOpener = null;
    refreshModal = null;
  }

  modalEl.addEventListener('click', function (e) {
    if (e.target === modalEl) { closeModal(); return; }
    const closer = e.target.closest ? e.target.closest('[data-close]') : null;
    if (closer) closeModal();
  });

  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.isComposing) return;
    if (e.key === 'Tab') hoveredCell = null;
    if (e.key === 'Escape') {
      if (!modalEl.hidden) closeModal();
      else if (practice) { leavePractice(); focusSelectedCell(); }
      else if (hintPreview) closeHintPanel();
      else return;
      e.preventDefault();
      return;
    }
    if (!modalEl.hidden) {
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
      const controls = modalBody.querySelectorAll('button:not([disabled]):not([hidden]), summary, select, textarea:not([hidden])');
      const first = controls[0], last = controls[controls.length - 1];
      if (first && document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
      return;
    }
    if (!game || generating || e.altKey) return;
    const target = e.target;
    if (target.isContentEditable || target.closest?.('input, textarea, select')) return;
    if (!e.ctrlKey && !e.metaKey) { handleBoardKey(e); return; }
    if (game.solved) return;
    const key = shortcutKey(e);
    const undoing = key === 'z' && !e.shiftKey;
    const repeating = (key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey);
    if (undoing && game.undo.length) { e.preventDefault(); undo(); }
    else if (repeating && game.redo.length) { e.preventDefault(); redo(); }
  });

  function switchRow(key) {
    const on = !!store.settings[key];
    const descriptionId = 'setting-desc-' + key;
    const label = 'setting_' + key;
    return `<div class="setrow"><div><div class="lbl" data-i18n="${label}"></div>
      <div class="desc" id="${descriptionId}" data-i18n="${label}_description"></div></div>
      <button class="switch" role="switch" aria-checked="${on}" data-i18n-label="${label}"
        aria-describedby="${descriptionId}" data-switch="${key}"></button></div>`;
  }

  function offerWelcome() {
    if (store.settings.seenRules) return;
    const openingGame = game;
    setTimeout(function () {
      if (game === openingGame && modalEl.hidden && !practice && !store.settings.seenRules) showRules(true);
    }, 420);
  }

  function showRules(firstRun) {
    const per = game ? game.S : 1;
    const amount = '<b>' + per + ' ★</b>';
    const canPractice = game && !practice && !generating;
    openModal(
      `<h2 id="sheetTitle">${t('instructions')}</h2>
      <p class="lead">${t('rulesIntro')}</p>
      <ul class="rules">
        <li><span class="n">1</span><div>${t('rulesLines', { amount })}</div></li>
        <li><span class="n">2</span><div>${t('rulesRegion', { amount })}</div></li>
        <li><span class="n">3</span><div>${t('rulesTouch')}</div></li>
      </ul>
      <div class="rules" style="margin-top:14px"><b>${t('controls')}</b></div>
      <p class="lead" style="margin:6px 0 0">${pointerControls()}</p>
      <details class="keyboard-help"${desktopPointer.matches ? ' open' : ''}>
        <summary>${t('keyboardHeading')}</summary>
        <p>${t('keyboardBoard', { controls: t('keyboardControls') })}</p>
        <p>${t('keyboardHistory')}</p>
      </details>
      <details class="keyboard-help">
        <summary>${t('hintGuideTitle')}</summary>
        <p>${t('hintGuideUse', { start: STARTING_HINTS })}</p>
        <p>${t('hintGuideEarn', { standard: DIFFS.easy.hintReward, advanced: DIFFS.expert.hintReward, daily: DIFFS.daily.hintReward })}</p>
      </details>
      <div class="legend">
        <div class="item"><svg class="starico" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_PATH}"/></svg> ${t('legendStar')}</div>
        <div class="item"><svg class="xico" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg> ${t('legendMark')}</div>
      </div>
      <div class="closeRow"><button class="btn${canPractice ? '' : ' primary'}" data-close>${t(firstRun ? 'play' : 'done')}</button>
        ${canPractice ? `<button class="btn primary" data-practice>${t('tryPractice')}</button>` : ''}</div>`,
      { centered: true, refresh: () => showRules(firstRun) }
    );
    if (canPractice) modalBody.querySelector('[data-practice]').addEventListener('click', startPractice);
    if (!store.settings.seenRules) {
      store.settings.seenRules = true;
      persist({ setting: 'seenRules' });
    }
  }

  function showSettings() {
    const language = store.settings.language;
    openModal(
      `<h2 id="sheetTitle" data-i18n="settings"></h2>
      <div class="settings-switches">
        <div class="setrow"><label class="lbl" for="gameLanguage"><span lang="en">Language</span> / <span lang="ru">Язык</span></label>
          <select id="gameLanguage" class="themeselect">
            <option value="system" data-i18n="systemLanguage"${language === 'system' ? ' selected' : ''}></option>
            <option value="en" lang="en"${language === 'en' ? ' selected' : ''}>English</option>
            <option value="ru" lang="ru"${language === 'ru' ? ' selected' : ''}>Русский</option>
          </select></div>
        ${['sound', 'haptics', 'autoMark', 'colorblind', 'starCounters', 'relaxedMode'].map(switchRow).join('')}
        <div class="setrow"><label class="lbl" for="colorScheme" data-i18n="colorScheme"></label>
          <select id="colorScheme" class="themeselect" data-theme>${THEMES.map(theme =>
            `<option value="${theme}" data-i18n="theme_${theme}"${store.settings.theme === theme ? ' selected' : ''}></option>`
          ).join('')}</select></div>
      </div>
      <div class="closeRow"><button class="btn primary" data-close data-i18n="done"></button></div>`,
      { centered: true, refresh: () => I18n.apply(modalBody) }
    );

    const languageSelect = $('#gameLanguage');
    languageSelect.addEventListener('change', function () {
      store.settings.language = I18n.preference(languageSelect.value);
      if (!online?.usesAccount?.()) savePreference(LANGUAGE_KEY, store.settings.language);
      persist({ setting: 'language' });
      updateLanguage();
    });

    const themeSel = modalBody.querySelector('[data-theme]');
    if (themeSel) themeSel.addEventListener('change', function () {
      applyTheme(themeSel.value);
      if (!online?.usesAccount?.()) savePreference(THEME_KEY, store.settings.theme);
      persist({ setting: 'theme' });
    });

    modalBody.querySelectorAll('[data-switch]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.dataset.switch;
        store.settings[key] = !store.settings[key];
        btn.setAttribute('aria-checked', store.settings[key] ? 'true' : 'false');
        persist({ setting: key });
        if (key === 'autoMark') {
          clearHint();
          recomputeAuto();
          render();
        }
        if (key === 'colorblind') applyColorblind();
        if (key === 'starCounters') updateStarCounters();
        if (key === 'relaxedMode') updateTimer();
      });
    });
  }

  function showStatistics() {
    const stats = store.stats;
    const daily = dailyStats(stats.daily.solved);
    const rows = Object.keys(DIFFS).map(function (key) {
      const best = stats.best[key];
      const solved = key === 'daily' ? daily.count : (Number(stats.solved[key]) || 0);
      return `<tr${key === 'daily' ? ' class="stats-daily"' : ''}><th scope="row">${t(key)}</th>
        <td>${best != null ? fmtTime(best) : '—'}</td><td>${I18n.number(solved)}</td></tr>`;
    }).join('');
    openModal(
      `<h2 id="sheetTitle">${t('statistics')}</h2>
      <p class="lead">${t('statisticsIntro', { count: I18n.number(Number(stats.total) || 0) })}</p>
      <div class="stats-streaks" role="group" aria-labelledby="dailyStreaksTitle">
        <h3 id="dailyStreaksTitle">${t('dailyStreaks')}</h3>
        <div><span>${t('streakCurrent')}</span><strong>${t('dayCount', { count: daily.current })}</strong></div>
        <div><span>${t('streakLongest')}</span><strong>${t('dayCount', { count: daily.longest })}</strong></div>
      </div>
      <div class="stats-table-wrap"><table class="stats-table" aria-label="${t('statsByDifficulty')}">
        <thead><tr><th scope="col">${t('difficulty')}</th><th scope="col">${t('bestTime')}</th><th scope="col">${t('solvedColumn')}</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <div class="closeRow"><button class="btn" data-reset-stats>${t('resetStats')}</button>
        <button class="btn primary" data-close>${t('done')}</button></div>`,
      { centered: true, initialFocus: '[data-close]', refresh: showStatistics }
    );
    modalBody.querySelector('[data-reset-stats]').addEventListener('click', confirmStatsReset);
  }

  function confirmStatsReset() {
    openModal(
      `<h2 id="sheetTitle">${t('confirmResetStats')}</h2>
      <p class="lead">${t('resetStatsEffect')}</p>
      <div class="closeRow"><button class="btn" data-keep-stats>${t('keepStats')}</button>
        <button class="btn primary" data-confirm-reset-stats>${t('resetStats')}</button></div>`,
      { centered: true, refresh: confirmStatsReset }
    );
    modalBody.querySelector('[data-keep-stats]').addEventListener('click', showStatistics);
    modalBody.querySelector('[data-confirm-reset-stats]').addEventListener('click', function () {
      store.stats = defaultStore().stats;
      persist({ resetStats: true });
      closeModal();
      syncPills();
      setStatus(t('statsReset'));
    });
  }

  function confirmNew(message, difficulty, cb) {
    openModal(
      `<h2 id="sheetTitle">${t('confirmNew')}</h2>
      <p class="lead">${t(message, { difficulty: t(difficulty) })}</p>
      <div class="closeRow"><button class="btn" data-close>${t('keepPlaying')}</button>
        <button class="btn primary" data-go>${t('newPuzzle')}</button></div>`,
      { centered: true, refresh: () => confirmNew(message, difficulty, cb) }
    );
    modalBody.querySelector('[data-go]').addEventListener('click', function () {
      closeModal();
      cb();
    });
  }

  function newPuzzle() {
    if (generating) return;
    const daily = game && game.mode === 'daily';
    const diff = game && !daily ? game.difficulty : (store.lastDifficulty || 'easy');
    const go = function () { startGame('classic', diff); };
    if (!hasProgress(game)) { go(); return; }
    confirmNew(daily ? 'leaveDaily' : 'replacePuzzle', diff, go);
  }

  function showPuzzleOptions() {
    if (generating || practice) return;
    const daily = game && game.mode === 'daily';
    const result = daily && game.result ? { ...game.result, date: game.date } : null;
    openModal(
      `<h2 id="sheetTitle">${t('puzzleOptions')}</h2>
      <p class="lead">${t('resetPuzzleEffect')}</p>
      <div class="puzzle-options"><button class="btn" id="btnReset"${!game ? ' disabled' : ''}>${t('resetPuzzle')}</button>
        <button class="btn" id="btnNew">${t(daily ? 'randomPuzzle' : 'newPuzzle')}</button>
        <button class="btn more-stats" id="btnMoreStats">${t('statistics')}</button></div>
      ${result ? dailyShareMarkup() : ''}
      ${online?.enabled ? `<div class="setrow"><div><div class="lbl">${t('usage')}</div>
        <div class="desc" id="usageDescription">${t('usageDescription')}</div></div>
        <button class="switch" role="switch" aria-label="${t('usage')}" aria-describedby="usageDescription" data-usage></button></div>` : ''}
      <div class="closeRow"><button class="btn" data-close>${t('backToPuzzle')}</button></div>`,
      { refresh: showPuzzleOptions }
    );
    $('#btnReset').addEventListener('click', function () { closeModal(); resetPuzzle(); });
    $('#btnNew').addEventListener('click', function () { closeModal(); newPuzzle(); });
    $('#btnMoreStats').addEventListener('click', showStatistics);
    if (result) bindDailyShare(result);
    const usage = modalBody.querySelector('[data-usage]');
    if (!usage) return;
    usage.setAttribute('aria-checked', String(online.activity.allowed()));
    usage.addEventListener('click', function () {
      online.activity.setAllowed(!online.activity.allowed());
      usage.setAttribute('aria-checked', String(online.activity.allowed()));
    });
  }

  function dailyShareMarkup() {
    const native = typeof navigator.share === 'function';
    return `<div class="daily-share"><div class="daily-share-actions">
      ${native ? `<button class="btn" data-share>${t('shareResult')}</button>` : ''}
      <button class="btn" data-copy-result>${t(native ? 'copyResult' : 'copyDailyResult')}</button></div>
      <p data-share-status role="status" hidden></p>
      <textarea data-share-text aria-label="${t('shareTextLabel')}" rows="3" readonly hidden></textarea></div>`;
  }

  function bindDailyShare(result) {
    const actions = modalBody.querySelectorAll('[data-share], [data-copy-result]');
    const status = modalBody.querySelector('[data-share-status]');
    const field = modalBody.querySelector('[data-share-text]');
    async function shareOrCopy(event) {
      const title = t('shareTitle');
      const text = title + ' · ' + result.date + '\n' + t('shareTime', { time: fmtTime(result.time) }) +
        ' · ' + t('hintsUsed', { count: result.hints });
      const button = event.currentTarget;
      const wasFocused = document.activeElement === button;
      for (const action of actions) action.disabled = true;
      status.hidden = true;
      field.hidden = true;
      try {
        if (button.hasAttribute('data-share')) {
          try { await navigator.share({ title, text }); return; }
          catch (error) { if (error.name === 'AbortError') return; }
        }
        if (navigator.clipboard) {
          try {
            await navigator.clipboard.writeText(text);
            status.textContent = t('resultCopied');
            status.hidden = false;
            return;
          } catch (error) { /* offer manual copying */ }
        }
        status.textContent = t('copyBelow');
        status.hidden = false;
        field.value = text;
        field.hidden = false;
        if (field.isConnected && !modalEl.hidden) { field.focus(); field.select(); }
      } finally {
        for (const action of actions) action.disabled = false;
        if (wasFocused && button.isConnected && !modalEl.hidden && document.activeElement === document.body) {
          button.focus({ preventScroll: true });
        }
      }
    }
    for (const action of actions) action.addEventListener('click', shareOrCopy);
  }

  function confetti() {
    const layer = document.createElement('div');
    layer.className = 'confetti';
    const colors = ['#ffd35c', '#7c9cff', '#4ade80', '#ff8fab', '#a56bff', '#3aa0ff'];
    for (let i = 0; i < 44; i++) {
      const bit = document.createElement('i');
      bit.style.left = (Math.random() * 100) + 'vw';
      bit.style.background = colors[i % colors.length];
      bit.style.animationDuration = (1.6 + Math.random() * 1.7) + 's';
      bit.style.animationDelay = (Math.random() * 0.45) + 's';
      bit.style.width = bit.style.height = (6 + Math.random() * 9) + 'px';
      if (i % 3 === 0) bit.style.borderRadius = '50%';
      layer.appendChild(bit);
    }
    document.body.appendChild(layer);
    setTimeout(function () { layer.remove(); }, 4000);
  }

  function onSolved() {
    const diff = game.difficulty;
    const prevBest = store.stats.best[diff];
    const time = Math.round(game.elapsed);
    const daily = game.mode === 'daily';
    const first = !game.result && !(daily && store.stats.daily.solved[game.date]) && !online?.alreadySolved?.(game);
    const isBest = first && game.hints === 0 && (prevBest == null || time < prevBest);
    const reward = DIFFS[daily ? 'daily' : diff].hintReward;
    if (!game.result) game.result = { time, hints: game.hints };

    if (first) {
      store.stats.total = (store.stats.total || 0) + 1;
      store.stats.solved[diff] = (store.stats.solved[diff] || 0) + 1;
      if (isBest) store.stats.best[diff] = time;
      store.hints = (store.hints || 0) + reward;
      online?.activity?.solve(game);
    }

    let streak = null;
    if (daily) {
      const d = store.stats.daily;
      if (first) {
        d.solved[game.date] = true;
        d.last = game.date;
      }
      streak = d.streak = dailyStats(d.solved).current;
    }

    persist({ board: true, solve: first ? reward : 0 });
    syncPills();
    playWin();
    vibrate([0, 40, 60, 40, 60, 60]);

    const data = {
      time: time,
      hints: game.hints,
      N: game.N,
      S: game.S,
      mode: game.mode,
      difficulty: diff,
      isBest: isBest,
      result: daily ? { ...game.result, date: game.date } : null
    };
    const completed = game;
    setTimeout(function () {
      if (game === completed && game.solved && !generating && modalEl.hidden) showWin(data, streak);
    }, 540);
  }

  function showWin(data, streak, animate = true) {
    const best = store.stats.best[data.difficulty];
    const difficulty = t(data.mode === 'daily' ? 'daily' : data.difficulty);
    const streakText = streak === null ? '' : t('winStreak', { days: t('dayCount', { count: streak }) });
    openModal(
      `<div class="winwrap"><div class="winbadge">${STAR_SVG}</div>
        <h2 id="sheetTitle">${t('solvedTitle')}</h2><div class="wintime">${fmtTime(data.time)}</div>
        <div class="winmeta">${difficulty} · ${data.N}×${data.N}${data.S > 1 ? ' · ' + t('starsPerLine', { n: data.S }) : ''}</div>
        <div class="winstats">
          <div><div class="k">${t('winStars')}</div><div class="v">${data.N * data.S}</div></div>
          <div><div class="k">${t('winHints')}</div><div class="v">${data.hints}</div></div>
          <div><div class="k">${t('winBest')}</div><div class="v">${data.isBest ? t('winRecord') : (best != null ? fmtTime(best) : '—')}</div></div>
        </div>
        ${streakText ? `<div class="winmeta">${streakText}</div>` : ''}
        ${data.result ? dailyShareMarkup() : ''}
        <div class="closeRow"><button class="btn" data-close>${t('close')}</button>
          <button class="btn primary" data-next>${t('nextPuzzle')}</button></div>
      </div>`,
      { centered: true, refresh: () => showWin(data, streak, false) }
    );
    if (data.result) bindDailyShare(data.result);
    if (animate) confetti();
    modalBody.querySelector('[data-next]').addEventListener('click', function () {
      closeModal();
      if (data.mode === 'daily') startGame('classic', store.lastDifficulty || 'medium');
      else startGame('classic', data.difficulty);
    });
  }

  /* ------------------------------- wiring ----------------------------- */
  function bindEvents() {
    $('#btnSettings').addEventListener('click', showSettings);
    $('#btnStats').addEventListener('click', showStatistics);
    fitBoardButton.addEventListener('click', function () {
      cancelPending();
      setBoardZoom(1, 0, 0);
      focusSelectedCell();
    });
    $('#btnUndo').addEventListener('click', undo);
    $('#btnRepeat').addEventListener('click', redo);
    $('#btnHelp').addEventListener('click', function () { showRules(false); });
    $('#btnPuzzle').addEventListener('click', showPuzzleOptions);
    $('#btnHint').addEventListener('click', useHint);
    $('#btnExplainHint').addEventListener('click', explainHint);
    $('#btnDismissHint').addEventListener('click', closeHintPanel);
    $('#btnApplyHint').addEventListener('click', applyHint);
    $('#btnExitPractice').addEventListener('click', function () {
      leavePractice();
      focusSelectedCell();
    });

    $('#diffs').addEventListener('click', function (e) {
      const pill = e.target.closest ? e.target.closest('.pill') : null;
      if (!pill || generating) return;
      if (practice) leavePractice();
      const diff = pill.dataset.diff;

      if (diff === 'daily') {
        if (game && game.mode === 'daily' && game.date === todayKey()) return;
        const saved = deserializeGame(online?.savedDaily?.(todayKey()) || store.games.daily);
        if (saved && saved.date === todayKey()) resumeGame(saved);
        else startGame('daily', 'daily');
        return;
      }

      if (game && game.mode === 'classic' && game.difficulty === diff) return;
      // your progress is saved per difficulty; switching back restores it
      const saved = store.games.classic && deserializeGame(store.games.classic[diff]);
      if (saved && saved.mode === 'classic' && saved.difficulty === diff && !saved.solved) {
        resumeGame(saved);
        return;
      }
      startGame('classic', diff);
    });

    window.addEventListener('resize', function () { cancelPending(); layoutBoard(); });
    window.addEventListener('languagechange', updateLanguage);
    if (desktopPointer.addEventListener) desktopPointer.addEventListener('change', updateControlsHint);
    if (window.ResizeObserver) {
      try { new ResizeObserver(layoutBoard).observe(boardWrap); } catch (e) { /* ignore */ }
    }
    window.addEventListener('blur', function () { hoveredCell = null; cancelPending(); });
    function saveBeforeLeaving() {
      cancelPending();
      persist();
      online?.flush?.();
      online?.activity?.flush(true);
    }
    window.addEventListener('pagehide', saveBeforeLeaving);
    window.addEventListener('storage', function (e) {
      if (online?.usesAccount?.()) return;
      if (e.key === THEME_KEY) {
        const theme = readTheme();
        if (theme) applyTheme(theme);
      } else if (e.key === LANGUAGE_KEY) {
        store.settings.language = I18n.preference(e.newValue);
        const picker = $('#gameLanguage');
        if (picker) picker.value = store.settings.language;
        updateLanguage();
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) saveBeforeLeaving();
      lastTick = performance.now();
    });
  }

  function restoreActiveGame() {
    let saved = null;
    if (store.active === 'daily') {
      saved = deserializeGame(store.games.daily);
      if (saved && saved.date !== todayKey()) saved = null;
    } else {
      const diff = store.activeDifficulty || store.lastDifficulty || 'easy';
      saved = store.games.classic && deserializeGame(store.games.classic[diff]);
    }
    if (saved) {
      resumeGame(saved);
      offerWelcome();
    } else {
      startGame(store.active === 'daily' ? 'daily' : 'classic', store.active === 'daily' ? 'daily' : (store.lastDifficulty || 'easy'));
    }
  }

  function applyCloudSave(save, switching, changed, edits) {
    if (switching) {
      if (practice) leavePractice();
      clearHint();
      closeModal();
      game = null;
    }
    const autoMarkChanged = store.settings.autoMark !== save.settings.autoMark;
    store = normalizeStore(save);
    applyColorblind();
    applyTheme(store.settings.theme);
    applyLanguage();
    if (switching) {
      restoreActiveGame();
      return;
    }
    const slot = game && window.SBCloudSave.slotKey(game);
    if (slot && changed.includes(slot)) {
      const saved = deserializeGame(game.mode === 'daily' ? store.games.daily : store.games.classic[slot]);
      if (saved && (game.mode !== 'daily' || saved.date === game.date)) {
        if (edits.includes(slot)) {
          if (window.SBCloudSave.puzzleKey(game) === window.SBCloudSave.puzzleKey(saved)) {
            game = saved;
            lastTick = performance.now();
            recomputeAuto();
          } else {
            const focused = board.contains(document.activeElement);
            activateGame(saved);
            if (focused) focusSelectedCell();
          }
        } else game.elapsed = Math.max(game.elapsed, saved.elapsed);
      }
    }
    if (autoMarkChanged) recomputeAuto();
    render();
    updateTimer();
    syncPills();
  }

  function init() {
    store = loadStore();
    applyLanguage();
    applyColorblind();
    applyTheme(store.settings.theme);
    if (!readTheme()) savePreference(THEME_KEY, store.settings.theme);
    bindEvents();
    online = window.SBOnline?.create({
      prefix: LS_KEY, guest: loadStore,
      date: switching => !switching && game?.mode === 'daily' ? game.date : todayKey(),
      apply: applyCloudSave,
      canApply: switching => !generating && !press && !pinch &&
        (switching || (!practice && !hintPreview && modalEl.hidden))
    });
    restoreActiveGame();
    online?.start?.();

    startTimerLoop();
    updateTimer();
  }

  init();


})();
