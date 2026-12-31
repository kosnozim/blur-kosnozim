/* Семь ветров — чемпионат и титулы после гонки.
   Считает всё это ведущий и раздаёт вместе с итогами, поэтому таблица и титулы у всех одинаковые.
   Чемпионат лежит в состоянии комнаты (g.cup) и переживает смену ведущего:
     l — трассы по порядку, i — какая гонка идёт (−1, пока стоим в лобби),
     t — таблица: [id, имя, машина, цвет, очки, [место в каждой гонке, 0 — не доехал]] */
(function (root) {
'use strict';
const SV = root.SV, S = SV.game, R = SV.rules, { clamp } = SV, int = v => Number.isFinite(+v) ? Math.trunc(+v) : 0;

/* ---------- чемпионат ---------- */
const C = SV.cup = {
  // первая трасса та, что выбрана, остальные вразброс и без повторов
  list(n, first) { const l = SV.TRACKS.map((t, i) => i).filter(i => i !== first && !SV.TRACKS[i].arena); for (let i = l.length-1; i > 0; i--) { const j = Math.floor(Math.random()*(i+1)); [l[i],l[j]] = [l[j],l[i]]; } return [first, ...l.slice(0, n-1)]; },
  make: (n, first) => n >= 3 && n <= 5 ? { l: C.list(n, first), i: -1, t: [] } : null,
  last: g => !!(g && g.cup) && g.cup.i >= g.cup.l.length-1,
  // к следующей гонке; после последней начинается новый чемпионат на других трассах
  next(g) { const c = g.cup; if (c.i >= 0 && !C.last(g)) c.i++; else { if (c.i >= 0) { const rest = SV.TRACKS.map((t, i) => i).filter(i => i !== c.l[c.l.length-1] && !SV.TRACKS[i].arena); g.cup = C.make(c.l.length, rest[Math.floor(Math.random()*rest.length)]); } g.cup.i = 0; g.cup.t = []; g.pt = {}; } return g.cup.l[g.cup.i]; },
  stop(g) { if (!g.cup) return; g.cup.i = -1; g.cup.t = []; g.pt = {}; g.tr = g.cup.l[0]; },
  // больше очков, потом больше побед, вторых мест и так далее, потом кто выше в последней гонке
  better(a, b) { if (a[4] !== b[4]) return b[4]-a[4]; for (let p = 1; p < 9; p++) { const q = b[5].filter(x => x === p).length-a[5].filter(x => x === p).length; if (q) return q; } const n = Math.max(a[5].length, b[5].length)-1; return (a[5][n]||99)-(b[5][n]||99); },
  score(g) { const c = g.cup, n = c.i, now = new Set(); g.res.forEach((x, i) => { let r = c.t.find(q => q[0] === x[0]); if (!r) c.t.push(r = [x[0], x[1], x[2], x[3], 0, []]); now.add(x[0]); r[1] = x[1]; r[2] = x[2]; r[3] = x[3]; r[4] += x[7]; while (r[5].length < n) r[5].push(0); r[5][n] = x[4] ? i+1 : 0; });
    for (const r of c.t) while (r[5].length <= n) r[5].push(0);
    c.t.sort(C.better); while (c.t.length > 8) { let i = c.t.length-1; while (i > 0 && now.has(c.t[i][0])) i--; c.t.splice(i, 1); } },
  place: (g, id) => g.cup.t.findIndex(r => r[0] === id)+1,
  clean(c) { if (!c || !Array.isArray(c.l) || c.l.length < 3 || c.l.length > 5) return null; const T = SV.TRACKS.length; return { l: c.l.map(x => clamp(int(x), 0, T-1)), i: clamp(int(c.i), -1, c.l.length-1), t: (Array.isArray(c.t) ? c.t : []).filter(r => Array.isArray(r) && Array.isArray(r[5])).slice(0, 8).map(r => [String(r[0]), R.cleanName(r[1]), clamp(int(r[2]), 0, SV.CARS.length-1), clamp(int(r[3]), 0, SV.COLORS.length-1), int(r[4]), r[5].slice(0, 5).map(int)]) }; },
};

/* ---------- титулы ----------
   [название, чем заслужен, меньше этого не дают]. Первые три есть почти в каждой гонке, остальные достаются тем, кто ещё без титула */
const T = [
  ['Самый меткий', v => 'попаданий: '+v, 2],
  ['Король заноса', v => 'боком: '+v+' с', 5],
  ['Главная мишень', v => 'пропущено ударов: '+v, 3],
  ['Гроза трассы', v => 'разбито машин: '+v, 2],
  ['Прорыв', v => 'отыграно мест: '+v, 3],
  ['Лётчик', v => 'в воздухе: '+v+' с', 3],
  ['Неуловимый', () => 'ни одного удара', 1],
];
SV.titles = {
  LIST: T,
  // q: [{ id, v: [по числу на каждый титул] }] по порядку финиша
  pick(q) { if (q.length < 2) return []; const out = [], has = new Set(); T.forEach(([, , min], k) => { let b = null; for (const x of q) if (x.v[k] >= min && (!b || x.v[k] > b.v[k])) b = x; if (!b || out.length > 3 || (k > 2 && has.has(b.id))) return; has.add(b.id); out.push([k, b.id, b.v[k]]); }); return out; },
  stats(g, ents) { const grid = new Map(g.gr.map((r, i) => [r[0], i])), all = [...S.kills.values()].reduce((a, b) => a+b, 0); return ents.map((e, i) => ({ id: e.id, v: [S.kills.get(e.id)||0, Math.round(e.dS||0), S.got.get(e.id)||0, S.wrecks.get(e.id)||0, e.fin ? (grid.get(e.id)||0)-i : 0, Math.round(e.aS||0), e.fin && all > 5 && !S.got.get(e.id) ? 1 : 0] })); },
  clean: l => (Array.isArray(l) ? l : []).filter(q => Array.isArray(q) && T[q[0]]).slice(0, 4).map(q => [int(q[0]), String(q[1]), int(q[2])]),
  text: q => [T[q[0]][0], T[q[0]][1](q[2])],
};
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
