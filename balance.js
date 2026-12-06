/* GameDay — деление игроков на команды.
 * Работает и в браузере (window.GDBalance), и в Node (require) — для тестов.
 *
 * Идея: перебираем много случайных разбиений, каждое «дотягиваем» обменами игроков
 * между командами (hill-climbing), затем из набора почти одинаково честных вариантов
 * выбираем несколько РАЗНЫХ — чтобы состав каждую неделю был другим, но не слабым.
 *
 * Уровни игроков наружу не отдаются: в результате только состав и общий ярлык баланса.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GDBalance = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- настройки модели ---------------------------------------------------
  var STRONG = 3.75;          // «сильный» игрок (эффективный уровень >=)
  var WEAK = 2.25;            // «слабый» игрок (<=)
  var NEWBIE_GAMES = 4;       // сколько игр новичок считается «тёмной лошадкой»
  var W = {
    mean: 100,   // разброс среднего уровня команд — главное
    strong: 3,   // сильных поровну
    weak: 3,     // слабых поровну
    gk: 8,       // вратари по командам
    newbie: 5,   // новички врозь
    rule: 40,    // правило «вместе / не вместе»
    prev: 0.1    // штраф за пару, которая играла вместе в прошлый раз (меньше, чем цена перекоса баланса)
  };

  // ---- утилиты ------------------------------------------------------------
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // эффективный уровень = базовый (1..5, ставит админ) + «форма» из результатов матчей
  function eff(p) {
    var lvl = (p.lvl == null || isNaN(+p.lvl)) ? 3 : +p.lvl;
    return clamp(lvl + (+p.adj || 0), 1, 5);
  }

  function isNewbie(p) { return !!p.newbie && (p.games || 0) < NEWBIE_GAMES; }

  // размеры команд: 15/3 -> 5,5,5; 16/3 -> 6,5,5 (где «лишний» игрок — случайно)
  function teamSizes(n, k, rng) {
    var base = Math.floor(n / k), extra = n % k, arr = [];
    for (var i = 0; i < k; i++) arr.push(base + (i < extra ? 1 : 0));
    return shuffle(arr, rng);
  }

  var permCache = {};
  function perms(k) {
    if (permCache[k]) return permCache[k];
    var out = [];
    (function rec(cur, rest) {
      if (!rest.length) { out.push(cur); return; }
      for (var i = 0; i < rest.length; i++)
        rec(cur.concat(rest[i]), rest.slice(0, i).concat(rest.slice(i + 1)));
    })([], Array.apply(null, Array(k)).map(function (_, i) { return i; }));
    return (permCache[k] = out);
  }

  // сколько игроков окажутся в «другой» команде, если сравнить два разбиения лучшим образом
  function distance(a, b, k) {
    var best = Infinity, ps = perms(k);
    for (var p = 0; p < ps.length; p++) {
      var d = 0;
      for (var i = 0; i < a.length; i++) if (ps[p][a[i]] !== b[i]) d++;
      if (d < best) best = d;
    }
    return best;
  }

  // ---- контекст и стоимость ----------------------------------------------
  function makeCtx(players, opts) {
    var k = opts.k || 3, n = players.length, idx = {};
    players.forEach(function (p, i) { idx[p.id] = i; });
    var r = players.map(eff), tot = 0, i;
    for (i = 0; i < n; i++) tot += r[i];
    var ctx = {
      k: k, n: n, r: r, mean: tot / n,
      gk: players.map(function (p) { return p.gk ? 1 : 0; }),
      nb: players.map(function (p) { return isNewbie(p) ? 1 : 0; }),
      st: r.map(function (v) { return v >= STRONG ? 1 : 0; }),
      wk: r.map(function (v) { return v <= WEAK ? 1 : 0; }),
      pairs: [], idx: idx
    };
    ctx.tGk = sum(ctx.gk); ctx.tNb = sum(ctx.nb); ctx.tSt = sum(ctx.st); ctx.tWk = sum(ctx.wk);

    (opts.rules || []).forEach(function (rule) {
      var a = idx[rule.a], b = idx[rule.b];
      if (a == null || b == null || a === b) return;
      // kind 0: штраф, если в одной команде («не вместе»); kind 1: штраф, если в разных («вместе»)
      ctx.pairs.push([a, b, W.rule, rule.type === 'together' ? 1 : 0]);
    });
    (opts.prev || []).forEach(function (team) {
      for (var x = 0; x < team.length; x++) for (var y = x + 1; y < team.length; y++) {
        var a = idx[team[x]], b = idx[team[y]];
        if (a != null && b != null) ctx.pairs.push([a, b, W.prev, 0]);
      }
    });
    return ctx;
  }

  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }

  function teamStats(ctx, asg) {
    var k = ctx.k, S = [], t, i;
    for (t = 0; t < k; t++) S.push({ n: 0, r: 0, gk: 0, nb: 0, st: 0, wk: 0 });
    for (i = 0; i < ctx.n; i++) {
      var s = S[asg[i]];
      s.n++; s.r += ctx.r[i]; s.gk += ctx.gk[i]; s.nb += ctx.nb[i]; s.st += ctx.st[i]; s.wk += ctx.wk[i];
    }
    return S;
  }

  function cost(ctx, asg) {
    var S = teamStats(ctx, asg), c = 0, t, d, share;
    for (t = 0; t < ctx.k; t++) {
      var s = S[t];
      if (!s.n) return Infinity;
      share = s.n / ctx.n;
      d = s.r / s.n - ctx.mean; c += W.mean * d * d;
      d = s.st - ctx.tSt * share; c += W.strong * d * d;
      d = s.wk - ctx.tWk * share; c += W.weak * d * d;
      d = s.gk - ctx.tGk * share; c += W.gk * d * d;
      d = s.nb - ctx.tNb * share; c += W.newbie * d * d;
    }
    for (var i = 0; i < ctx.pairs.length; i++) {
      var p = ctx.pairs[i], same = asg[p[0]] === asg[p[1]];
      if (p[3] === 0 ? same : !same) c += p[2];
    }
    return c;
  }

  // разброс средних уровней: max - min по командам
  function spreadOf(ctx, asg) {
    var S = teamStats(ctx, asg), lo = Infinity, hi = -Infinity;
    S.forEach(function (s) { var m = s.r / s.n; if (m < lo) lo = m; if (m > hi) hi = m; });
    return hi - lo;
  }

  function grade(spread) {
    if (spread <= 0.21) return { grade: 'ideal', label: 'Идеальный' };
    if (spread <= 0.41) return { grade: 'good', label: 'Хороший' };
    return { grade: 'uneven', label: 'Неровный' };
  }

  // ---- поиск --------------------------------------------------------------
  function climb(ctx, asg) {
    var best = cost(ctx, asg), improved = true, n = ctx.n, i, j, c, t;
    while (improved) {
      improved = false;
      for (i = 0; i < n - 1; i++) for (j = i + 1; j < n; j++) {
        if (asg[i] === asg[j]) continue;
        t = asg[i]; asg[i] = asg[j]; asg[j] = t;
        c = cost(ctx, asg);
        if (c < best - 1e-9) { best = c; improved = true; }
        else { t = asg[i]; asg[i] = asg[j]; asg[j] = t; }
      }
    }
    return best;
  }

  function canonKey(ctx, asg, ids) {
    var teams = [], t;
    for (t = 0; t < ctx.k; t++) teams.push([]);
    for (var i = 0; i < ctx.n; i++) teams[asg[i]].push(ids[i]);
    return teams.map(function (x) { return x.sort().join(','); }).sort().join('|');
  }

  function pickVariants(cands, want, k, rng, tol) {
    if (!cands.length) return [];
    var bestCost = cands[0].cost;
    var pool = cands.filter(function (c) { return c.cost <= bestCost + tol; });
    if (pool.length < want) pool = cands.slice(0, Math.max(want * 4, want));
    shuffle(pool, rng);
    var out = [], i, c;
    for (i = 0; i < pool.length && out.length < want; i++) {
      c = pool[i];
      if (out.every(function (o) { return distance(o.asg, c.asg, k) >= 3; })) out.push(c);
    }
    for (i = 0; i < pool.length && out.length < want; i++) if (out.indexOf(pool[i]) < 0) out.push(pool[i]);
    out.sort(function (a, b) { return a.cost - b.cost; });
    return out;
  }

  /**
   * split(players, opts)
   *   players: [{id, lvl, adj, gk, newbie, games}]  — только те, кто пришёл
   *   opts: { k=3, rules=[{a,b,type:'apart'|'together'}], prev=[[id..],..] (составы прошлой игры),
   *           restarts=160, variants=3, tol=2, rng }
   * -> { ok:true, variants:[{teams:[[id..]..], cost, spread, grade, label}] } | { ok:false, error }
   */
  function split(players, opts) {
    opts = opts || {};
    var k = opts.k || 3, n = players.length, rng = opts.rng || Math.random;
    if (n < k * 2) return { ok: false, error: 'Нужно минимум ' + (k * 2) + ' игроков, сейчас ' + n };

    var ctx = makeCtx(players, opts), ids = players.map(function (p) { return p.id; });
    var restarts = opts.restarts || 160, seen = {}, cands = [], r, i;

    for (r = 0; r < restarts; r++) {
      var sizes = teamSizes(n, k, rng), order = shuffle(ids.map(function (_, x) { return x; }), rng);
      var asg = new Array(n), pos = 0, t, s;
      for (t = 0; t < k; t++) for (s = 0; s < sizes[t]; s++) asg[order[pos++]] = t;
      var c = climb(ctx, asg), key = canonKey(ctx, asg, ids);
      if (!seen[key]) { seen[key] = 1; cands.push({ cost: c, asg: asg.slice() }); }
    }
    cands.sort(function (a, b) { return a.cost - b.cost; });
    var chosen = pickVariants(cands, opts.variants || 3, k, rng, opts.tol == null ? 2 : opts.tol);

    return {
      ok: true,
      variants: chosen.map(function (c) {
        var teams = [], t;
        for (t = 0; t < k; t++) teams.push([]);
        for (i = 0; i < n; i++) teams[c.asg[i]].push(ids[i]);
        shuffle(teams, rng);                                   // какой команде какой цвет — случайно
        teams.forEach(function (tm) { shuffle(tm, rng); });
        var sp = spreadOf(ctx, c.asg), g = grade(sp);
        return { teams: teams, cost: c.cost, spread: sp, grade: g.grade, label: g.label };
      })
    };
  }

  // оценка вручную поправленных составов: { cost, spread, grade, label }
  function evaluate(players, teams, opts) {
    opts = opts || {};
    var ids = players.map(function (p) { return p.id; });
    var ctx = makeCtx(players, { k: teams.length, rules: opts.rules, prev: opts.prev });
    var asg = new Array(players.length);
    teams.forEach(function (tm, t) { tm.forEach(function (id) { if (ctx.idx[id] != null) asg[ctx.idx[id]] = t; }); });
    for (var i = 0; i < asg.length; i++) if (asg[i] == null) return null;
    var sp = spreadOf(ctx, asg), g = grade(sp);
    return { cost: cost(ctx, asg), spread: sp, grade: g.grade, label: g.label, ids: ids };
  }

  /**
   * Тихая подстройка «формы» по результатам матча (как Elo, только для команды целиком).
   * Возвращает { id: delta } — на сколько сдвинуть adj каждого игрока. Новички учатся быстрее.
   */
  function resultDeltas(players, idsA, idsB, sa, sb) {
    var byId = {};
    players.forEach(function (p) { byId[p.id] = p; });
    function avg(ids) {
      var s = 0, c = 0;
      ids.forEach(function (id) { if (byId[id]) { s += eff(byId[id]); c++; } });
      return c ? s / c : 3;
    }
    var ra = avg(idsA), rb = avg(idsB);
    var ea = 1 / (1 + Math.pow(10, -(ra - rb) / 2));          // ожидание победы A
    var act = sa > sb ? 1 : sa < sb ? 0 : 0.5;
    var K = 0.08, out = {};
    function put(ids, delta) {
      ids.forEach(function (id) {
        var p = byId[id]; if (!p) return;
        var k = K * delta * (p.newbie && (p.games || 0) < NEWBIE_GAMES ? 2 : 1);
        var cur = +p.adj || 0;
        out[id] = clamp(cur + k, -1, 1) - cur;
      });
    }
    put(idsA, act - ea);
    put(idsB, (1 - act) - (1 - ea));
    return out;
  }

  return {
    split: split, evaluate: evaluate, resultDeltas: resultDeltas,
    eff: eff, isNewbie: isNewbie, teamSizes: teamSizes, grade: grade,
    mulberry32: mulberry32, NEWBIE_GAMES: NEWBIE_GAMES
  };
});
