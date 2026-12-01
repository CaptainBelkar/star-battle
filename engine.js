/* =========================================================================
   Star Battle — puzzle engine
   Pure functions: seeded RNG, star placement, region growth, solution counter.
   Exposed as window.SB for testing and by app.js.
   ========================================================================= */
(function (global) {
  'use strict';

  /* ------------------------------ RNG ------------------------------ */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* --------------------------- star layout -------------------------- */
  // Place S stars in every row/column, no two stars touching (incl. diagonals).
  function genStars(N, S, rng) {
    const used = new Int8Array(N);
    const rows = new Array(N);
    const idxs = [];
    for (let c = 0; c < N; c++) idxs.push(c);

    function candidates(prev) {
      const res = [];
      if (S === 1) {
        const avail = idxs.filter(c => used[c] < 1);
        shuffle(avail, rng);
        for (const c of avail) {
          let bad = false;
          for (const pc of prev) if (Math.abs(c - pc) <= 1) { bad = true; break; }
          if (!bad) res.push([c]);
        }
      } else {
        const avail = idxs.filter(c => used[c] < 2);
        const sets = [];
        for (let a = 0; a < avail.length; a++) {
          for (let b = a + 1; b < avail.length; b++) {
            const c1 = avail[a], c2 = avail[b];
            if (c2 - c1 < 2) continue;
            let bad = false;
            for (const pc of prev) {
              if (Math.abs(c1 - pc) <= 1 || Math.abs(c2 - pc) <= 1) { bad = true; break; }
            }
            if (!bad) sets.push([c1, c2]);
          }
        }
        shuffle(sets, rng);
        for (const s of sets) res.push(s);
      }
      return res;
    }

    function bt(r) {
      if (r === N) return true;
      const prev = r ? rows[r - 1] : [];
      for (const set of candidates(prev)) {
        let ok = true;
        for (const c of set) if (++used[c] > S) ok = false;
        if (ok) {
          let feas = true;
          for (let c = 0; c < N; c++) {
            if (used[c] + (N - r - 1) < S) { feas = false; break; }
          }
          if (feas) {
            rows[r] = set;
            if (bt(r + 1)) return true;
          }
        }
        for (const c of set) used[c]--;
      }
      return false;
    }

    if (!bt(0)) return null;
    const stars = [];
    for (let r = 0; r < N; r++) for (const c of rows[r]) stars.push({ r, c });
    return stars;
  }

  /* --------------------------- region growth ------------------------- */
  const DIRS4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // Partition the grid into N connected regions, each holding exactly S stars.
  function buildRegions(N, S, stars, rng) {
    const total = N * N;
    const reg = new Int16Array(total).fill(-1);
    const groups = [];

    if (S === 1) {
      for (const s of stars) groups.push([s]);
    } else {
      const pool = stars.slice();
      while (pool.length) {
        let bi = 0, bj = 1, bd = Infinity;
        for (let i = 0; i < pool.length; i++) {
          for (let j = i + 1; j < pool.length; j++) {
            const d = Math.abs(pool[i].r - pool[j].r) + Math.abs(pool[i].c - pool[j].c) + rng() * 1.6;
            if (d < bd) { bd = d; bi = i; bj = j; }
          }
        }
        groups.push([pool[bi], pool[bj]]);
        pool.splice(bj, 1);
        pool.splice(bi, 1);
      }
    }

    const size = new Array(groups.length).fill(0);
    const cands = groups.map(() => new Set());
    const at = (r, c) => r * N + c;

    for (let gi = 0; gi < groups.length; gi++) {
      for (const s of groups[gi]) {
        reg[at(s.r, s.c)] = gi;
        size[gi]++;
      }
    }
    for (let gi = 0; gi < groups.length; gi++) {
      for (const s of groups[gi]) {
        for (const d of DIRS4) {
          const nr = s.r + d[0], nc = s.c + d[1];
          if (nr >= 0 && nr < N && nc >= 0 && nc < N && reg[at(nr, nc)] === -1) {
            cands[gi].add(at(nr, nc));
          }
        }
      }
    }

    let remaining = total - stars.length;
    while (remaining > 0) {
      let bestSize = Infinity;
      let ties = [];
      for (let gi = 0; gi < groups.length; gi++) {
        if (cands[gi].size === 0) continue;
        if (size[gi] < bestSize) { bestSize = size[gi]; ties = [gi]; }
        else if (size[gi] === bestSize) ties.push(gi);
      }
      if (!ties.length) return null;
      const gi = ties[(rng() * ties.length) | 0];
      const set = cands[gi];
      const arr = Array.from(set);
      let pick = -1;
      while (arr.length) {
        const k = (rng() * arr.length) | 0;
        const cell = arr[k];
        arr[k] = arr[arr.length - 1];
        arr.pop();
        if (reg[cell] === -1) { pick = cell; break; }
      }
      for (const cell of arr) if (reg[cell] !== -1) set.delete(cell);
      if (pick === -1) { set.clear(); continue; }
      set.delete(pick);
      reg[pick] = gi;
      size[gi]++;
      remaining--;
      const r = (pick / N) | 0, c = pick % N;
      for (const d of DIRS4) {
        const nr = r + d[0], nc = c + d[1];
        if (nr >= 0 && nr < N && nc >= 0 && nc < N) {
          const cell = at(nr, nc);
          if (reg[cell] === -1) set.add(cell);
        }
      }
    }
    return reg;
  }

  function regionsConnected(N, reg) {
    const total = N * N;
    const seen = new Uint8Array(total);
    for (let gi = 0; gi < N; gi++) {
      let start = -1, count = 0;
      for (let i = 0; i < total; i++) {
        if (reg[i] === gi) { count++; if (start < 0) start = i; }
      }
      if (start < 0) return false;
      let visited = 0;
      const stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const i = stack.pop();
        visited++;
        const r = (i / N) | 0, c = i % N;
        for (const d of DIRS4) {
          const nr = r + d[0], nc = c + d[1];
          if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
          const j = nr * N + nc;
          if (!seen[j] && reg[j] === gi) { seen[j] = 1; stack.push(j); }
        }
      }
      if (visited !== count) return false;
    }
    return true;
  }

  function puzzleUnits(N, regions) {
    const units = Array.from({ length: N * 3 }, () => []);
    for (let i = 0; i < N * N; i++) {
      units[(i / N) | 0].push(i);
      units[N + i % N].push(i);
      units[2 * N + regions[i]].push(i);
    }
    return units;
  }

  /* --------------------------- solution counter ---------------------- */
  // Counts solutions (up to `limit`). Returns -1 if the node budget was hit.
  // Pass an array as `out` to collect the solution star indices.
  // Optional player cells constrain the search to the current stars and marks.
  function countSolutions(N, S, regions, limit, maxNodes, out, cells) {
    limit = limit || 2;
    maxNodes = maxNodes || 200000;
    const total = N * N;
    const units = puzzleUnits(N, regions);
    const rowCells = units.slice(0, N), colCells = units.slice(N, 2 * N), regCells = units.slice(2 * N);

    let solutions = 0, nodes = 0, aborted = false;

    function clone(st) {
      return {
        g: st.g.slice(),
        row: st.row.slice(),
        col: st.col.slice(),
        reg: st.reg.slice()
      };
    }

    function place(st, i) {
      const r = (i / N) | 0, c = i % N;
      st.g[i] = 1;
      st.row[r]--; st.col[c]--; st.reg[regions[i]]--;
      const r0 = r > 0 ? r - 1 : 0, r1 = r < N - 1 ? r + 1 : N - 1;
      const c0 = c > 0 ? c - 1 : 0, c1 = c < N - 1 ? c + 1 : N - 1;
      for (let rr = r0; rr <= r1; rr++) {
        for (let cc = c0; cc <= c1; cc++) {
          const j = rr * N + cc;
          if (j !== i && st.g[j] === 0) st.g[j] = 2;
        }
      }
    }

    function avail(st, i) {
      if (st.g[i] !== 0) return false;
      return st.row[(i / N) | 0] > 0 && st.col[i % N] > 0 && st.reg[regions[i]] > 0;
    }

    function badAfter(st, i) {
      return st.row[(i / N) | 0] < 0 || st.col[i % N] < 0 || st.reg[regions[i]] < 0;
    }

    function solve(st) {
      if (aborted) return;
      if (++nodes > maxNodes) { aborted = true; return; }

      // --- propagation: if a unit has exactly as many available cells as
      //     stars still needed, all of those cells must be stars. ---
      for (;;) {
        let forced = null;
        for (let r = 0; r < N && !forced; r++) {
          const rem = st.row[r];
          if (rem === 0) continue;
          let cnt = 0;
          const list = [];
          for (let c = 0; c < N; c++) {
            const i = r * N + c;
            if (avail(st, i)) { cnt++; list.push(i); }
          }
          if (cnt < rem) return;
          if (cnt === rem) forced = list;
        }
        if (!forced) {
          for (let c = 0; c < N && !forced; c++) {
            const rem = st.col[c];
            if (rem === 0) continue;
            let cnt = 0;
            const list = [];
            for (let r = 0; r < N; r++) {
              const i = r * N + c;
              if (avail(st, i)) { cnt++; list.push(i); }
            }
            if (cnt < rem) return;
            if (cnt === rem) forced = list;
          }
        }
        if (!forced) {
          for (let gi = 0; gi < N && !forced; gi++) {
            const rem = st.reg[gi];
            if (rem === 0) continue;
            let cnt = 0;
            const list = [];
            for (const i of regCells[gi]) if (avail(st, i)) { cnt++; list.push(i); }
            if (cnt < rem) return;
            if (cnt === rem) forced = list;
          }
        }
        if (!forced) break;
        for (const i of forced) {
          if (!avail(st, i)) return;
          place(st, i);
          if (badAfter(st, i)) return;
        }
      }

      let done = true;
      for (let k = 0; k < N; k++) {
        if (st.row[k] || st.col[k] || st.reg[k]) { done = false; break; }
      }
      if (done) {
        solutions++;
        if (out) {
          const sol = [];
          for (let i = 0; i < total; i++) if (st.g[i] === 1) sol.push(i);
          out.push(sol);
        }
        return;
      }

      // --- pick the most constrained unit and branch on its star set ---
      let bestRem = 0, bestAvail = null, bestScore = Infinity;

      function consider(list, rem) {
        let cnt = 0;
        const av = [];
        for (const i of list) if (avail(st, i)) { cnt++; av.push(i); }
        if (cnt < rem) return false;
        const score = cnt - rem;
        if (score < bestScore) { bestScore = score; bestRem = rem; bestAvail = av; }
        return true;
      }

      for (let r = 0; r < N; r++) if (st.row[r] > 0 && !consider(rowCells[r], st.row[r])) return;
      for (let c = 0; c < N; c++) if (st.col[c] > 0 && !consider(colCells[c], st.col[c])) return;
      for (let gi = 0; gi < N; gi++) if (st.reg[gi] > 0 && !consider(regCells[gi], st.reg[gi])) return;
      if (!bestAvail) return;

      const rem = bestRem;
      const av = bestAvail;
      const chosen = [];

      function comb(start) {
        if (aborted || solutions >= limit) return;
        if (chosen.length === rem) {
          const ns = clone(st);
          for (const i of chosen) {
            if (!avail(ns, i)) return;
            place(ns, i);
            if (badAfter(ns, i)) return;
          }
          solve(ns);
          return;
        }
        const need = rem - chosen.length;
        for (let k = start; k <= av.length - need; k++) {
          const i = av[k];
          const r = (i / N) | 0, c = i % N;
          let ok = true;
          for (const j of chosen) {
            if (Math.abs(r - ((j / N) | 0)) <= 1 && Math.abs(c - (j % N)) <= 1) { ok = false; break; }
          }
          if (!ok) continue;
          chosen.push(i);
          comb(k + 1);
          chosen.pop();
          if (aborted || solutions >= limit) return;
        }
      }

      comb(0);
    }

    const start = {
      g: new Uint8Array(total),
      row: new Int8Array(N).fill(S),
      col: new Int8Array(N).fill(S),
      reg: new Int8Array(N).fill(S)
    };
    if (cells) {
      for (let i = 0; i < total; i++) if (cells[i] >= 2) start.g[i] = 2;
      for (let i = 0; i < total; i++) {
        if (cells[i] !== 1) continue;
        if (!avail(start, i)) return 0;
        place(start, i);
      }
    }
    solve(start);
    return aborted ? -1 : solutions;
  }

  /* -------------------------- player deductions ----------------------- */
  function deductionContext(N, S, regions) {
    const units = puzzleUnits(N, regions);
    const membership = Array.from(regions, (region, i) => [(i / N) | 0, N + i % N, 2 * N + region]);
    const neighbors = membership.map((_, i) => {
      const r = (i / N) | 0, c = i % N;
      const adjacent = [];
      for (let nr = Math.max(0, r - 1); nr <= Math.min(N - 1, r + 1); nr++) {
        for (let nc = Math.max(0, c - 1); nc <= Math.min(N - 1, c + 1); nc++) {
          if (nr !== r || nc !== c) adjacent.push(nr * N + nc);
        }
      }
      return adjacent;
    });
    return { S, units, membership, neighbors };
  }

  // Both hints and the difficulty estimate use these rules without consulting a solution.
  function nextDeduction(context, cells) {
    const { S, units, membership, neighbors } = context;
    const remaining = units.map(unit => S - unit.filter(i => cells[i] === 1).length);
    const candidates = units.map(unit => unit.filter(i => cells[i] === 0));
    if (remaining.some((need, unit) => need < 0 || need > candidates[unit].length)) return null;

    for (let i = 0; i < cells.length; i++) {
      if (cells[i] !== 1) continue;
      const mark = neighbors[i].filter(j => cells[j] === 0);
      if (mark.length) return { kind: 'touching', level: 1, source: [i], place: [], mark };
    }
    for (let unit = 0; unit < units.length; unit++) {
      const open = candidates[unit], need = remaining[unit];
      if (!open.length) continue;
      const source = units[unit];
      if (need === 0) return { kind: 'full', level: 1, unit, source, place: [], mark: open };
      if (need === open.length) return { kind: 'space', level: 1, unit, source, place: open, mark: [] };
    }

    // If one group needs all the remaining stars of another, the rest of the second group is empty.
    for (let unit = 0; unit < units.length; unit++) {
      const open = candidates[unit];
      if (!open.length) continue;
      for (const other of membership[open[0]]) {
        if (other === unit || remaining[other] !== remaining[unit]) continue;
        if (!open.every(i => membership[i].includes(other))) continue;
        const mark = candidates[other].filter(i => !membership[i].includes(unit));
        if (mark.length) return { kind: 'overlap', level: 2, unit, other, source: units[unit], place: [], mark };
      }
    }

    // Enumerate the one- or two-star placements inside a single group, never whole-board guesses.
    for (let unit = 0; unit < units.length; unit++) {
      const need = remaining[unit], open = candidates[unit];
      if (need === 0) continue;
      const ways = [];
      for (let a = 0; a < open.length; a++) {
        if (need === 1) ways.push([open[a]]);
        else {
          for (let b = a + 1; b < open.length; b++) {
            const first = open[a], second = open[b];
            if (neighbors[first].includes(second)) continue;
            if (membership[first].some(id => remaining[id] === 1 && membership[second].includes(id))) continue;
            ways.push([first, second]);
          }
        }
      }
      if (!ways.length) return null;
      const place = ways[0].filter(i => ways.every(way => way.includes(i)));
      const supported = new Set(ways.flat());
      const mark = open.filter(i => !supported.has(i));
      const source = units[unit];
      if (place.length) return { kind: 'arrangements', level: 3, unit, source, place, mark: [] };
      if (mark.length) return { kind: 'arrangements', level: 3, unit, source, place: [], mark };

      const nearby = new Set(ways[0].flatMap(i => neighbors[i]));
      const blocked = Array.from(nearby).filter(i => cells[i] === 0 && !supported.has(i) &&
        ways.every(way => way.some(j => neighbors[j].includes(i))));
      if (blocked.length) return { kind: 'surrounded', level: 3, unit, source, place: [], mark: blocked };
    }

    // Two disjoint groups can also use up the remaining places in one or two intersecting groups.
    const size = units.length / 3;
    for (let axis = 0; axis < 3; axis++) {
      const end = (axis + 1) * size;
      for (let a = axis * size; a < end; a++) {
        if (remaining[a] === 0) continue;
        for (let b = a + 1; b < end; b++) {
          if (remaining[b] === 0) continue;
          const open = candidates[a].concat(candidates[b]);
          for (let other = 0; other < 3; other++) {
            if (other === axis) continue;
            const targets = new Set();
            for (const i of open) {
              targets.add(membership[i][other]);
              if (targets.size > 2) break;
            }
            if (targets.size > 2) continue;
            const groups = [...targets];
            const capacity = groups.reduce((sum, id) => sum + remaining[id], 0);
            if (capacity !== remaining[a] + remaining[b]) continue;
            const mark = groups.flatMap(id => candidates[id].filter(i => membership[i][axis] !== a && membership[i][axis] !== b));
            if (mark.length) return { kind: 'group', level: 3, source: units[a].concat(units[b]), place: [], mark };
          }
        }
      }
    }
    return null;
  }

  function findDeduction(N, S, regions, cells) {
    return nextDeduction(deductionContext(N, S, regions), cells);
  }

  function gradePuzzle(N, S, regions) {
    const context = deductionContext(N, S, regions);
    const cells = new Uint8Array(N * N);
    let level = 0, steps = 0, stars = 0;
    while (stars < N * S) {
      const move = nextDeduction(context, cells);
      // Level 4 means this rule set ran out of deductions, not that a guess is required.
      if (!move) return { level: 4, steps, remaining: N * S - stars };
      for (const i of move.mark) cells[i] = 2;
      for (const i of move.place) cells[i] = 1;
      stars += move.place.length;
      level = Math.max(level, move.level);
      steps++;
    }
    return { level, steps, remaining: 0 };
  }

  /* ----------------------- uniqueness refinement --------------------- */
  // Move boundary cells that are stars of alternative solutions into a
  // neighbouring region. The intended solution is never disturbed.
  function refineRegions(N, S, reg, stars, rng, opts) {
    opts = opts || {};
    const maxIter = opts.maxIter || 80;
    const maxNodes = opts.maxNodes || 200000;
    const minSize = opts.minSize || Math.max(S, Math.round(N * 0.45));
    const maxSize = opts.maxSize || Math.round(N * 1.8);
    const intended = new Set(stars.map(s => s.r * N + s.c));
    const size = new Array(N).fill(0);
    for (let i = 0; i < N * N; i++) size[reg[i]]++;

    for (let iter = 0; iter < maxIter; iter++) {
      const sols = [];
      const c = countSolutions(N, S, reg, 4, maxNodes, sols);
      if (c === 1) return reg;
      if (c < 1) return null;

      const alts = [];
      for (const sol of sols) {
        let same = true;
        for (const i of sol) if (!intended.has(i)) { same = false; break; }
        if (!same) alts.push(sol);
      }
      if (!alts.length) return reg;

      let moved = false;
      for (const alt of alts) {
        const cand = [];
        for (const i of alt) if (!intended.has(i)) cand.push(i);
        shuffle(cand, rng);
        for (const x of cand) {
          const r = (x / N) | 0, c2 = x % N;
          const from = reg[x];
          const tos = [];
          for (const d of DIRS4) {
            const nr = r + d[0], nc = c2 + d[1];
            if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
            const h = reg[nr * N + nc];
            if (h !== from && tos.indexOf(h) < 0) tos.push(h);
          }
          shuffle(tos, rng);
          for (const to of tos) {
            if (size[from] - 1 < minSize) continue;
            if (size[to] + 1 > maxSize) continue;
            reg[x] = to;
            if (regionsConnected(N, reg)) {
              size[from]--;
              size[to]++;
              moved = true;
              break;
            }
            reg[x] = from;
          }
          if (moved) break;
        }
        if (moved) break;
      }
      if (!moved) return reg;
    }
    return reg;
  }

  /* --------------------------- region sizes -------------------------- */
  function regionSizes(N, reg) {
    const size = new Array(N).fill(0);
    for (const region of reg) size[region]++;
    return size;
  }

  function regionSizeTargets(N, S, plan) {
    if (plan === true) plan = { count: Math.max(1, Math.round(N / 4)), min: S, max: S };
    if (!plan || typeof plan !== 'object') return [];
    const targets = [];
    for (const group of Array.isArray(plan) ? plan : [plan]) {
      const min = Math.max(S, group.min == null ? S : group.min);
      const max = Math.max(min, group.max == null ? min : group.max);
      for (let k = 0; k < (group.count || 1); k++) targets.push({ min, max });
    }
    return targets.sort((a, b) => a.max - b.max);
  }

  function matchesRegionSizes(N, reg, targets) {
    const sizes = regionSizes(N, reg).sort((a, b) => a - b);
    for (const { min, max } of targets) {
      // Fill the tightest upper bound first, using each region only once.
      const index = sizes.findIndex(size => size >= min && size <= max);
      if (index === -1) return false;
      sizes.splice(index, 1);
    }
    return true;
  }

  // Best-effort. Call with an already connected, uniquely solvable layout.
  function shrinkRegions(N, S, reg, stars, rng, opts) {
    opts = opts || {};
    const targets = regionSizeTargets(N, S, opts.smallRegions);
    if (!targets.length) return reg;

    const total = N * N;
    const maxNodes = opts.maxNodes || 150000;
    const intended = new Set(stars.map(s => s.r * N + s.c));
    const useMinimalRegions = opts.smallRegions === true;
    const regionIds = Array.from({ length: N }, (_, i) => i);
    const locked = new Set();
    let sizes = regionSizes(N, reg);
    let maxSize = opts.maxSize || Math.max(S + 1, N + 1);
    if (!opts.maxSize && targets.some(target => target.min < target.max)) {
      // The remaining regions need room for cells moved out of the small ones.
      const minTotal = targets.reduce((sum, target) => sum + target.min, 0);
      const remaining = Math.max(1, N - targets.length);
      maxSize = Math.max(maxSize, Math.ceil((total - minTotal) / remaining) + 1);
    }

    function moveBoundaryCell(from) {
      const candidates = [];
      for (let i = 0; i < total; i++) {
        if (reg[i] !== from || intended.has(i)) continue;
        const r = (i / N) | 0, c = i % N;
        const neighbors = [];
        for (const [dr, dc] of DIRS4) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
          const region = reg[nr * N + nc];
          if (region !== from && !neighbors.includes(region)) neighbors.push(region);
        }
        if (neighbors.length) candidates.push({ cell: i, neighbors });
      }
      shuffle(candidates, rng);
      for (const { cell, neighbors } of candidates) {
        if (useMinimalRegions) shuffle(neighbors, rng);
        else neighbors.sort((a, b) => sizes[a] - sizes[b]);
        for (const to of neighbors) {
          if (locked.has(to) || sizes[to] + 1 > maxSize) continue;
          reg[cell] = to;
          if (regionsConnected(N, reg) && countSolutions(N, S, reg, 2, maxNodes) === 1) {
            sizes[from]--;
            sizes[to]++;
            return true;
          }
          reg[cell] = from;
        }
      }
      return false;
    }

    function shrinkRegion(from, max) {
      while (sizes[from] > max) {
        if (!moveBoundaryCell(from)) return false;
      }
      return true;
    }

    if (useMinimalRegions) {
      // Preserve the original move order for date-seeded Daily puzzles.
      shuffle(regionIds, rng);
      for (const { max } of targets) {
        const from = regionIds.find(id => sizes[id] > max);
        if (from === undefined) break;
        shrinkRegion(from, max);
      }
      return reg;
    }

    for (const { min, max } of targets) {
      const available = regionIds.filter(id => !locked.has(id)).sort((a, b) => sizes[a] - sizes[b]);
      const match = available.find(id => sizes[id] >= min && sizes[id] <= max);
      if (match !== undefined) {
        locked.add(match);
        continue;
      }

      for (const from of available) {
        if (sizes[from] <= max) continue;
        const previousRegions = reg.slice();
        const previousSizes = sizes.slice();
        if (shrinkRegion(from, max)) {
          locked.add(from);
          break;
        }
        // Try a different region from the last fully accepted layout.
        for (let i = 0; i < total; i++) reg[i] = previousRegions[i];
        sizes = previousSizes;
      }
    }
    return reg;
  }

  /* --------------------------- puzzle builder ------------------------ */
  function validate(N, S, regions, solution) {
    const row = new Array(N).fill(0), col = new Array(N).fill(0), reg = new Array(N).fill(0);
    const set = new Set(solution);
    for (const i of solution) {
      row[(i / N) | 0]++; col[i % N]++; reg[regions[i]]++;
    }
    for (let k = 0; k < N; k++) {
      if (row[k] !== S || col[k] !== S || reg[k] !== S) return false;
    }
    for (const i of solution) {
      const r = (i / N) | 0, c = i % N;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const j = (r + dr) * N + (c + dc);
          if (r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N && set.has(j)) return false;
        }
      }
    }
    return true;
  }

  function generatePuzzle(N, S, rng, opts) {
    opts = opts || {};
    const t0 = performance.now();
    const budget = opts.budgetMs == null ? 1400 : opts.budgetMs;
    const maxNodes = opts.maxNodes || 150000;
    const maxAttempts = opts.maxAttempts || 300;
    let deadline = budget > 0 ? t0 + budget : Infinity;
    const requiredSizes = regionSizeTargets(N, S, opts.requiredRegionSizes);
    const requireSizes = requiredSizes.length > 0;
    const shrinkPlan = requireSizes ? opts.requiredRegionSizes : opts.smallRegions;
    let attempts = 0;
    let fallback = null;
    let fallbackCount = Infinity;
    const target = opts.logicTarget;
    let bestLogic = null;
    let bestRank = Infinity;
    let graded = 0;

    const wrap = (stars, reg, unique, att) => ({
      N, S,
      regions: Array.from(reg),
      solution: stars.map(s => s.r * N + s.c),
      unique,
      attempts: att,
      ms: Math.round(performance.now() - t0)
    });

    while (attempts < maxAttempts && performance.now() < deadline) {
      const stars = genStars(N, S, rng);
      if (!stars) continue;
      for (let k = 0; k < 5 && attempts < maxAttempts && performance.now() < deadline; k++) {
        attempts++;
        const reg = buildRegions(N, S, stars, rng);
        if (!reg) continue;
        if (!regionsConnected(N, reg)) continue;
        if (!validate(N, S, reg, stars.map(s => s.r * N + s.c))) continue;
        let count = countSolutions(N, S, reg, 2, maxNodes);
        if (count > 1 && opts.refine !== false) {
          const refined = refineRegions(N, S, reg, stars, rng, { maxNodes, maxIter: opts.refineIter || 120 });
          if (refined) {
            count = countSolutions(N, S, reg, 2, maxNodes);
          }
        }
        if (count === 1) {
          if (shrinkPlan) shrinkRegions(N, S, reg, stars, rng, { maxNodes, smallRegions: shrinkPlan });
          if (!requireSizes || matchesRegionSizes(N, reg, requiredSizes)) {
            if (!target) return wrap(stars, reg, true, attempts);
            const grade = gradePuzzle(N, S, reg);
            const distance = Math.max(target.min - grade.level, grade.level - target.max, 0);
            if (distance === 0) return wrap(stars, reg, true, attempts);
            // Required grades use the full search budget and never return a near miss.
            if (target.required) continue;
            const rank = 200 * distance + (grade.level > target.max ? grade.remaining : -grade.steps);
            if (rank < bestRank) {
              bestRank = rank;
              bestLogic = wrap(stars, reg, true, attempts);
            }
            if (++graded === 1) deadline = Math.min(deadline, performance.now() + 240);
            if (graded === 4) break;
          }
        } else if (!target && !requireSizes && count >= 2 && count < fallbackCount) {
          fallbackCount = count;
          fallback = wrap(stars, reg, false, attempts);
        }
      }
      if (graded === 4) break;
    }

    if (target) {
      if (bestLogic) {
        bestLogic.attempts = attempts;
        bestLogic.ms = Math.round(performance.now() - t0);
      }
      return bestLogic;
    }
    if (requireSizes) return null;

    // Legacy safety net for generation without required region sizes.
    if (!fallback) {
      for (let t = 0; t < 40 && !fallback; t++) {
        const stars = genStars(N, S, rng);
        if (!stars) continue;
        const reg = buildRegions(N, S, stars, rng);
        if (!reg || !regionsConnected(N, reg)) continue;
        if (validate(N, S, reg, stars.map(s => s.r * N + s.c))) fallback = wrap(stars, reg, false, attempts);
      }
    }
    if (fallback) {
      fallback.attempts = attempts;
      fallback.ms = Math.round(performance.now() - t0);
    }
    return fallback;
  }

  global.SB = {
    mulberry32,
    hashString,
    genStars,
    buildRegions,
    regionsConnected,
    countSolutions,
    findDeduction,
    gradePuzzle,
    refineRegions,
    shrinkRegions,
    validate,
    generatePuzzle
  };
})(window);
