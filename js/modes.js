/* Семь ветров — режимы: команды, выбывание, арена. Обычная гонка живёт в rules.js, здесь только то, чем режимы от неё отличаются.
   Режим лежит в состоянии комнаты (g.md) и переживает смену ведущего:
     1 команды   — g.tw: побед в серии у каждой стороны, g.ts: очки сторон и кто победил в последней гонке
     2 выбывание — g.ko: [кто вылетел, на какой миллисекунде], g.kn: сколько раз уже отсчитано по двадцать секунд
     3 арена     — длится g.lp минут, счёт складывается из попаданий и разбитых машин */
(function (root) {
'use strict';
const SV = root.SV, S = SV.game, R = SV.rules, { clamp, angDiff } = SV, r1 = v => Math.round(v*10)/10, hyp = Math.hypot;
const V = () => SV.view, up = e => !e.fin && !(e.wreck > 0);
const M = SV.modes = {
  LIST: [
    ['Гонка', ''],
    ['Команды: Север против Юга', 'Две команды поровну, свободные места займут боты. Очки команды складываются по местам её гонщиков, по своим бонусы не бьют.'],
    ['Догонялки на выбывание', 'Каждые двадцать секунд вылетает последний. Побеждает тот, кто остался на трассе один.'],
    ['Арена', 'Круглая площадка без кругов: езжай куда хочешь и подбивай соперников. Попадание даёт 1 очко, разбитая машина ещё 3.'],
  ],
  TEAM: [{ name: 'Север', of: 'Севера', col: 6 }, { name: 'Юг', of: 'Юга', col: 0 }],
  EVERY: 20, WRECK: 3, DMG: 2.5, SIDE: 4,
  arena: () => SV.TRACKS.findIndex(t => t.arena),
};

/* ---------- команды ---------- */
// сколько машин в каждой команде: поровну, но друзьям, которые хотят ехать вместе, места хватит всем
M.size = (people, bots) => { const want = s => people.filter(p => (p.sd|0) === s).length; return clamp(Math.max(Math.ceil((people.length+bots)/2), want(1), want(2)), 1, M.SIDE); };
// раскладываем состав: сначала те, кто выбрал сторону, потом остальные люди, потом боты; на старте команды стоят через одного
M.split = (l, people, n, rnd) => {
  const side = [[], []], free = []; for (const q of l) { const p = people.find(x => x.id === q[0]), w = p ? p.sd|0 : 0; if (w && side[w-1].length < n) side[w-1].push(q); else free.push(q); }
  free.sort((a, b) => a[4]-b[4]); for (const q of free) { const t = side[0].length < n && (side[0].length <= side[1].length || side[1].length >= n) ? 0 : 1; side[t].push(q); }
  side.forEach((s, t) => { for (let i = s.length-1; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [s[i], s[j]] = [s[j], s[i]]; } for (const q of s) { q[3] = M.TEAM[t].col; q[5] = t; } });
  const out = [], f = rnd() < .5 ? 0 : 1; for (let i = 0; i < n; i++) for (const t of [f, 1-f]) if (side[t][i]) out.push(side[t][i]); return out;
};
M.mate = (a, b) => !!(S.g && S.g.md === 1 && a && b && a !== b && a.team === b.team);
M.mateId = (a, b) => a !== b && M.mate(R.byId(a), R.byId(b));
// очки по местам, пока едем и в конце; при равенстве побеждает команда того, кто приехал первым
M.live = rank => { const s = [0, 0]; rank.forEach((e, i) => { if (e.team != null) s[e.team] += SV.PTS[i]||0; }); return s; };
M.team = (g, rows) => { const s = [0, 0]; for (const x of rows) if (x[11] != null) s[x[11]] += x[7]; const w = s[0] !== s[1] ? (s[0] > s[1] ? 0 : 1) : rows.length ? rows[0][11]|0 : 0; g.ts = [s[0], s[1], w]; g.tw = g.tw||[0, 0]; g.tw[w]++; };

/* ---------- выбывание ---------- */
M.alive = () => S.ents.filter(e => !e.out);
M.later = (a, b) => a.out && b.out ? b.out-a.out : a.out ? 1 : b.out ? -1 : 0;
function knock(e, ms, late) { e.out = e.fin = ms; e.wind = []; e.tail = e.calm = 0; Object.assign(e.ctl, { thr: 0, brk: 0, st: 0, drift: false, use: 0 }); if (!late) V().blast(e.x, e.y, e.z); V().out(e, M.alive().length+1, late); }
M.ko = (rt, host) => {
  const g = S.g; g.ko = g.ko||[]; if (host) for (const n = Math.floor(rt/M.EVERY); (g.kn|0) < n;) { g.kn = (g.kn|0)+1; const l = M.alive().filter(e => !g.ko.some(q => q[0] === e.id)).sort((a, b) => b.total-a.total); if (l.length > 1) g.ko.push([l[l.length-1].id, g.kn*M.EVERY*1000]); }
  for (const [id, ms] of g.ko) { const e = R.byId(id); if (e && !e.out) knock(e, ms, rt*1000-ms > 3000); }
  const l = M.alive(); if (l.length === 1 && rt > 1 && S.ents.length+S.gone.length > 1 && !l[0].fin && R.owned(l[0])) { const e = l[0]; e.fin = Math.max(1, Math.round(rt*1000)); e.wind = []; if (e === S.me) V().finish(); }
  return l.length < 2;
};
// секунд до следующего вылета
M.left = rt => M.EVERY-((rt%M.EVERY)+M.EVERY)%M.EVERY;

/* ---------- арена ---------- */
M.score = id => (S.kills.get(id)||0)+(S.wrecks.get(id)||0)*M.WRECK;
// точка арены в координатах дороги: не в стене и не в острове
const put = (x, z) => { const tk = S.tk, q = { x, z, idx: null }; tk.locate(q); return [r1(q.s), r1(tk.clearD(q.s, clamp(q.d, -tk.W-2, tk.W+2), 1.2))]; };
const ahead = (e, f, l) => put(e.x+Math.sin(e.h)*f+Math.cos(e.h)*(l||0), e.z+Math.cos(e.h)*f-Math.sin(e.h)*(l||0));
const see = (e, o) => { const dx = o.x-e.x, dz = o.z-e.z; return { D: hyp(dx, dz), a: angDiff(Math.atan2(dx, dz)-e.h) }; };
// Смерч ищет цель перед машиной, мина ложится по курсу, гроза бьёт в того, кто ведёт в счёте
M.fire = (e, w, dir, foes) => {
  const sp = hyp(e.vx, e.vz), s = r1(e.s), d = r1(e.d);
  if (w === 0) { let to = '', b = 1e9; if (dir > 0) for (const o of foes) { const q = see(e, o), v = q.D+Math.abs(q.a)*45; if (Math.abs(q.a) < 1.7 && q.D < 170 && v < b) { b = v; to = o.id; } } R.emit('u', e.id, 0, dir, s, d, r1(Math.max(54, sp+16)), to, Math.round((e.h+(dir < 0 ? Math.PI : 0))%(2*Math.PI)*1e3)/1e3); }
  if (w === 3) { const t = dir > 0 && foes.slice().sort((a, b) => M.score(b.id)-M.score(a.id) || see(e, a).D-see(e, b).D)[0]; R.emit('u', e.id, 3, t ? 1 : -1, s, d, t ? [[0,0],[9,0],[-9,0]].map(([l, f]) => put(t.x+t.vx*.7+Math.cos(t.h)*l+Math.sin(t.h)*f, t.z+t.vz*.7-Math.sin(t.h)*l+Math.cos(t.h)*f)) : [-7,0,7].map(l => ahead(e, -14-Math.abs(l)*.6, l))); }
  if (w === 4) { const [a, b] = ahead(e, dir > 0 ? 26+sp*.5 : -5); R.emit('u', e.id, 4, dir, a, b, s, d); }
};
M.toss = e => ahead(e, -6);
// смерч на арене летит по прямой в мире и доворачивает на цель
M.hunt = (o, dt) => { const v = o.to && R.byId(o.to); if (v && up(v)) o.h += clamp(angDiff(Math.atan2(v.x-o.f.x, v.z-o.f.z)-o.h), -2.3*dt, 2.3*dt); };
// снаряд, который летит в машину: сколько до него метров
M.chase = e => { let b = null; for (const o of S.objs) if (!o.drop && o.p && o.h != null && o.by !== e.id && !M.mateId(o.by, e.id)) { const dx = e.x-o.p.x, dz = e.z-o.p.z, f = dx*Math.sin(o.h)+dz*Math.cos(o.h), l = Math.abs(dx*Math.cos(o.h)-dz*Math.sin(o.h)); if (f > 0 && (o.k ? f < 60 && l < 2.6 : o.to === e.id && f < 120) && (!b || f < b.gap)) b = { k: o.k, gap: f }; } return b; };
// подальше от остальных: сюда возвращается разбитая машина
M.spawn = (e, full) => {
  const tk = S.tk, t = SV.now(); if (!full) { const d = tk.clearD(e.s, clamp(e.d, -tk.W*.9, tk.W*.9), 2.5); SV.place(e, tk, e.s, d, e.lap); e.inv = t+1.5; return; }
  let bs = 0, bd = -tk.W*.6, bv = -1; for (let i = 0; i < 12; i++) { const s = tk.L*(i+.5)/12, d = i%2 ? tk.W*.55 : -tk.W*.6, p = tk.at(s, d); let v = 1e9; for (const o of S.ents) if (o !== e && up(o)) v = Math.min(v, hyp(o.x-p.x, o.z-p.z)); v += Math.random()*12; if (v > bv) { bv = v; bs = s; bd = d; } }
  SV.place(e, tk, bs, bd, e.lap); e.vx = Math.sin(e.h)*16; e.vz = Math.cos(e.h)*16; e.inv = t+2.5; e.hp = R.maxHp(e); R.emit('r', e.id);
};
/* Водитель-бот на арене: выбирает, за кем или за чем ехать, смотрит, куда путь свободен, и стреляет по тому, что перед носом */
M.drive = (e, dt, tk, ctx) => {
  const u = e.ctl, c = SV.CARS[e.car], sp = hyp(e.vx, e.vz), sk = clamp(e.skill||1, .6, 1.4), A = e.aa || (e.aa = { t: 0, scan: 0, use: 3+(e.seed||0)%4*.6, h: e.h, back: 0, rnd: SV.rng((e.seed||7)*977) }), foes = ctx.ents.filter(o => o !== e && up(o)), hurt = e.hp/c.hp;
  if ((A.t -= dt) <= 0) { A.t = .5+A.rnd()*.7; let bv = -1e9; A.g = null;
    for (const o of foes) { const q = see(e, o), v = (e.wind.length ? 62 : 14)-q.D*.55-Math.abs(q.a)*16+A.rnd()*14-(o.inv > SV.now() ? 40 : 0); if (v > bv) { bv = v; A.g = { e: o }; } }
    if (e.wind.length < SV.SLOTS) for (const k of tk.kites) { if (k.off > .8) continue; const q = see(e, k), v = (e.wind.length ? 34 : 66)+(k.kind === 7 ? (hurt < .55 ? 60 : -30) : 0)-q.D*.7-Math.abs(q.a)*14+A.rnd()*8; if (v > bv) { bv = v; A.g = { k }; } } }
  const g = A.g, tx = g ? (g.e ? g.e.x+g.e.vx*.45 : g.k.x) : e.x+Math.sin(e.h)*30, tz = g ? (g.e ? g.e.z+g.e.vz*.45 : g.k.z) : e.z+Math.cos(e.h)*30; if (g && g.k && g.k.off > 1) A.t = 0;
  // тринадцать направлений перед машиной: берём ближайшее к цели, на котором нет стены
  if ((A.scan -= dt) <= 0) { A.scan = .1; const want = Math.atan2(tx-e.x, tz-e.z), lim = hyp(tx-e.x, tz-e.z)+4, q = {}; let bv = -1e9, bh = e.h; for (let j = -6; j <= 6; j++) { const a = e.h+j*.27; let v = -Math.abs(angDiff(a-want))-Math.abs(j)*.03-Math.abs(angDiff(a-A.h))*.12; for (const [r, k] of [[7,3],[15,2],[25,1.2],[36,.6]]) { if (r > lim && r > 15) break; q.x = e.x+Math.sin(a)*r; q.z = e.z+Math.cos(a)*r; q.idx = null; tk.locate(q); const D = Math.abs(q.d); if (D > tk.W+tk.wide(q.s)+1 || D < tk.isle(q.s)+2) v -= k; }
      for (const h of ctx.hazards) { if (h.k === 4 && h.by === e.id || !h.p) continue; const dx = h.p.x-e.x, dz = h.p.z-e.z, f = dx*Math.sin(a)+dz*Math.cos(a), l = Math.abs(dx*Math.cos(a)-dz*Math.sin(a)); if (f > 0 && f < 34 && l < h.r+1.6) v -= .9; } if (v > bv) { bv = v; bh = a; } } A.h = bh; }
  const want = angDiff(A.h-e.h), w = Math.abs(want), vm = (w > 1 ? 15 : w > .5 ? 25 : 42)*sk; u.st = clamp(-want*3, -1, 1); u.thr = sp < vm ? 1 : .15; u.brk = sp > vm+6 ? 1 : 0; u.drift = (e.drift ? w > .2 : w > .75) && sp > 18;
  if (A.back > 0) { A.back -= dt; u.thr = 0; u.brk = 1; u.drift = false; u.st = Math.sign(want)||1; } else if (e.stuck > .3) { A.back = .8; A.nb = (A.nb||0)+1; } else if (sp > 14) A.nb = 0; e.lost = A.nb > 2;
  u.use = 0; if (!e.wind.length || (A.use -= dt) > 0) return;
  let near = 1e9, front = 0, behind = 0; for (const o of foes) { const q = see(e, o); near = Math.min(near, q.D); if (Math.abs(q.a) < .9 && q.D > 8 && q.D < 110) front = 1; if (Math.abs(q.a) > 2.5 && q.D < 40) behind = 1; }
  const th = ctx.threat(e), line = dir => foes.some(o => { const hx = Math.sin(e.h)*dir, hz = Math.cos(e.h)*dir, dx = o.x-e.x, dz = o.z-e.z, f = dx*hx+dz*hz; if (f < 5 || f > (dir > 0 ? 100 : 55)) return false; const t = f/Math.max(30, (dir > 0 ? SV.SHOT.fwd(sp) : SV.SHOT.back)-(o.vx*hx+o.vz*hz)); return Math.abs((dx+o.vx*t)*hz-(dz+o.vz*t)*hx) < 1.4; });
  const TRY = [() => front, () => th > 5 && th < 55 && line(-1) ? -1 : line(1) ? 1 : line(-1) ? -1 : 0, () => near < 12 || (th > 0 && th < 16) ? 1 : 0, () => foes.length ? 1 : 0, () => behind ? -1 : 0, () => w < .15 && g && hyp(tx-e.x, tz-e.z) > 30 && sp > 15 ? 1 : 0, () => (th > 0 && th < 45) || (hurt < .35 && near < 25) ? 1 : 0, () => hurt < .6 ? 1 : 0];
  for (const k of [7,6,1,2,0,4,3,5]) { const i = e.wind.findIndex(b => b.k === k); if (i < 0) continue; const q = TRY[k](); if (q) { const b = e.wind[i]; e.sel = i; u.use = q; A.use = k === 1 && b.n > 1 ? .24 : (1.3+A.rnd()*2.6)/sk; return; } } A.use = .25;
};
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
