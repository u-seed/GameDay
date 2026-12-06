// Проверка алгоритма деления на команды:  node tools/test-balance.js
const B = require('../balance.js');
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };
const rngFor = (s) => B.mulberry32(s);

function mkPlayers(n, rng, extra) {
  return Array.from({ length: n }, (_, i) => Object.assign({ id: 'p' + i, lvl: 1 + Math.floor(rng() * 5), adj: 0, gk: false, newbie: false, games: 10 }, extra && extra(i)));
}
const keyOf = (teams) => teams.map(t => t.slice().sort().join(',')).sort().join('|');
const pairsOf = (teams) => { const s = new Set(); teams.forEach(t => { for (let a = 0; a < t.length; a++) for (let b = a + 1; b < t.length; b++) s.add([t[a], t[b]].sort().join('-')); }); return s; };

console.log('1. 15 игроков -> 3 по 5, баланс');
{
  let bad = 0, idealBest = 0, total = 0, t0 = Date.now(), runs = 120;
  for (let s = 1; s <= runs; s++) {
    const rng = rngFor(s), pl = mkPlayers(15, rng);
    const r = B.split(pl, { k: 3, rng });
    if (!r.ok || r.variants.length !== 3) { bad++; continue; }
    r.variants.forEach(v => {
      total++;
      const all = v.teams.flat().sort(), want = pl.map(p => p.id).sort();
      if (v.teams.length !== 3 || v.teams.some(t => t.length !== 5) || all.join() !== want.join()) bad++;
    });
    if (r.variants[0].grade === 'ideal') idealBest++;
  }
  const ms = (Date.now() - t0) / runs;
  ok(bad === 0, 'размеры 5/5/5, каждый игрок ровно один раз (' + total + ' вариантов)');
  ok(idealBest / runs >= 0.8, 'лучший вариант «Идеальный» в ' + Math.round(idealBest / runs * 100) + '% случаев');
  ok(ms < 150, 'скорость: ~' + ms.toFixed(0) + ' мс на разбиение');
}

console.log('2. Разное число игроков');
for (const [n, k] of [[16, 3], [17, 3], [18, 3], [12, 2], [20, 4], [6, 3]]) {
  const rng = rngFor(n * 7), pl = mkPlayers(n, rng), r = B.split(pl, { k, rng });
  const sizes = r.variants[0].teams.map(t => t.length).sort((a, b) => b - a);
  ok(r.ok && Math.max(...sizes) - Math.min(...sizes) <= 1 && sizes.reduce((a, b) => a + b) === n, n + ' игроков / ' + k + ' команды -> ' + sizes.join('+'));
}
ok(B.split(mkPlayers(5, rngFor(1)), { k: 3 }).ok === false, 'меньше 2 игроков на команду — понятная ошибка');

console.log('3. Правила «вместе / не вместе»');
{
  let apartBad = 0, togBad = 0;
  for (let s = 1; s <= 60; s++) {
    const rng = rngFor(100 + s), pl = mkPlayers(15, rng);
    const r = B.split(pl, { k: 3, rng, rules: [{ a: 'p0', b: 'p1', type: 'apart' }, { a: 'p2', b: 'p3', type: 'together' }] });
    r.variants.forEach(v => {
      const tOf = id => v.teams.findIndex(t => t.includes(id));
      if (tOf('p0') === tOf('p1')) apartBad++;
      if (tOf('p2') !== tOf('p3')) togBad++;
    });
  }
  ok(apartBad === 0, '«не вместе» соблюдено во всех вариантах');
  ok(togBad === 0, '«вместе» соблюдено во всех вариантах');
}

console.log('4. Вратари и новички раскладываются по командам');
{
  let gkBad = 0, nbBad = 0;
  for (let s = 1; s <= 60; s++) {
    const rng = rngFor(300 + s);
    const pl = mkPlayers(15, rng, i => ({ gk: i < 3, newbie: i >= 3 && i < 6, games: 0 }));
    const r = B.split(pl, { k: 3, rng });
    r.variants.forEach(v => {
      v.teams.forEach(t => {
        if (t.filter(id => pl.find(p => p.id === id).gk).length !== 1) gkBad++;
        if (t.filter(id => pl.find(p => p.id === id).newbie).length !== 1) nbBad++;
      });
    });
  }
  ok(gkBad === 0, '3 вратаря -> по одному в команде');
  ok(nbBad === 0, '3 новичка -> по одному в команде');
}

console.log('5. Разнообразие: каждую неделю состав другой');
{
  const rng0 = rngFor(999), pl = mkPlayers(15, rng0);
  const keys = new Set();
  for (let s = 0; s < 20; s++) keys.add(keyOf(B.split(pl, { k: 3, rng: rngFor(5000 + s) }).variants[0].teams));
  ok(keys.size >= 14, 'одни и те же 15 игроков: ' + keys.size + ' разных составов из 20 нажатий');

  let withPrev = 0, without = 0, spreadSum = 0, spreadSum0 = 0, N = 40;
  for (let s = 0; s < N; s++) {
    const rng = rngFor(7000 + s), first = B.split(pl, { k: 3, rng }).variants[0];
    const prevPairs = pairsOf(first.teams);
    const a = B.split(pl, { k: 3, rng: rngFor(8000 + s), prev: first.teams }).variants[0];
    const b = B.split(pl, { k: 3, rng: rngFor(8000 + s) }).variants[0];
    withPrev += [...pairsOf(a.teams)].filter(x => prevPairs.has(x)).length;
    without += [...pairsOf(b.teams)].filter(x => prevPairs.has(x)).length;
    spreadSum += a.spread; spreadSum0 += b.spread;
  }
  ok(withPrev <= without, 'повторных пар с прошлой игрой: ' + (withPrev / N).toFixed(1) + ' (против ' + (without / N).toFixed(1) + ' без учёта прошлой)');
  ok(spreadSum / N <= 0.3, 'при этом баланс остаётся честным: средний разброс ' + (spreadSum / N).toFixed(2) + ' (без учёта прошлой ' + (spreadSum0 / N).toFixed(2) + ')');
}

console.log('6. Подстройка формы по результатам');
{
  const pl = mkPlayers(6, rngFor(3), () => ({ lvl: 3 }));
  const d = B.resultDeltas(pl, ['p0', 'p1', 'p2'], ['p3', 'p4', 'p5'], 3, 1);
  ok(d.p0 > 0 && d.p3 < 0 && Math.abs(d.p0 + d.p3) < 1e-9, 'победитель растёт, проигравший падает: ' + d.p0.toFixed(3) + ' / ' + d.p3.toFixed(3));
  const dd = B.resultDeltas(pl, ['p0', 'p1', 'p2'], ['p3', 'p4', 'p5'], 2, 2);
  ok(Math.abs(dd.p0) < 1e-9, 'ничья при равных силах ничего не меняет');
  const strong = pl.map((p, i) => i < 3 ? Object.assign({}, p, { lvl: 5 }) : p);
  const dw = B.resultDeltas(strong, ['p0', 'p1', 'p2'], ['p3', 'p4', 'p5'], 1, 0);
  ok(dw.p0 < d.p0, 'ожидаемая победа сильных даёт меньший прирост, чем неожиданная');
  const capped = pl.map(p => Object.assign({}, p, { adj: 0.99 }));
  ok(B.resultDeltas(capped, ['p0', 'p1', 'p2'], ['p3', 'p4', 'p5'], 5, 0).p0 <= 0.0101, 'форма ограничена ±1');
}

console.log(fails ? '\nПровалено проверок: ' + fails : '\nВсё в порядке');
process.exit(fails ? 1 : 0);
