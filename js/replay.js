/* Семь ветров — повтор лучшего момента. Каждый компьютер сам пишет последние секунды гонки: где машины, что летит, что взорвалось.
   Самый яркий отрезок откладывается и после финиша показывается с красивых камер. По сети не ходит ничего */
(function () {
'use strict';
const SV = window.SV, S = SV.game, R = SV.rules, X = SV.show, V = SV.view, { clamp, lerp, angDiff } = SV, now = () => SV.now();
const STEP = .05, PRE = 3.1, POST = 1.7, KEEP = 8;
const P = SV.replay = { on: null, best: null };
let buf = [], ev = [], hot = null, objs = new Map(), finA = null, seen = new Set(), last = -99;
const N = ['x','y','z','h','vx','vy','vz','yaw','st','slope','ta','s','d','gy','hp','wreck','tail','spin','calm','idx'];

/* ---------- запись ---------- */
P.reset = () => { buf = []; ev = []; hot = P.best = null; finA = null; last = -99; seen = new Set(); objs.clear(); P.stop(); };
const shot = t => { const c = []; for (const e of S.ents) if (!e.out && e.mesh) { const q = N.map(k => +e[k]||0); q.push(e.air ? 1 : 0, e.braking ? 1 : 0, e.drift ? 1 : 0); c.push([e.id, q]); } return { t, c, o: [...objs.values()] }; };
P.tick = () => {
  if (P.on || S.phase !== 'race' || !S.g || S.g.ta || X.still) return; const t = R.raceTime(); if (t < 0 || t < last+STEP) return; last = t; buf.push(shot(t)); objs.clear(); const old = t-KEEP; while (buf.length && buf[0].t < old) buf.shift(); while (ev.length && ev[0].t < old) ev.shift();
  if ((S.g.md|0) < 2) for (const e of S.rank) if (e.fin && !seen.has(e.id)) { seen.add(e.id); const n = seen.size; if (n === 1) finA = e; const g = finA && finA !== e ? (e.fin-finA.fin)/1000 : 9;
    if (n === 1) moment(e === S.me ? 46 : 28, e, null, 'fin', 'Победный финиш: '+e.name); else if (n === 2 && g >= 0 && g < .6) moment(e === S.me || finA === S.me ? 92 : 64, finA, e, 'fin', `Фотофиниш: ${finA.name} впереди на ${g.toFixed(2).replace('.', ',')} с`); }
  if (hot && t > hot.t+POST) cut();
};
// событие со счётом: подряд идущие складываются, при равных очках берём более позднее
function moment(k, a, b, kind, text) { const t = R.raceTime(); if (hot && t < hot.t0+2.2 && kind !== 'fin' && hot.kind !== 'fin') { hot.k += k; hot.n += kind === 'w' ? 1 : 0; if (k >= hot.top) Object.assign(hot, { top: k, a: a||b, b: b||a, text }); hot.t = t; return; } if (hot) { if (hot.k > k) return; cut(); } hot = { t0: t, t, k, top: k, a: a||b, b: b||a, kind, text, n: kind === 'w' ? 1 : 0 }; }
function cut() { const h = hot; hot = null; if (!h || (P.best && P.best.k > h.k)) return; const a = h.t0-PRE, b = h.t+POST, f = buf.filter(q => q.t >= a && q.t <= b); if (f.length < 24) return; P.best = { ...h, a: h.a.id, b: h.b.id, f, ev: ev.filter(q => q.t >= a && q.t <= b), an: h.a.name }; }
const wrap = (o, n, f) => { const was = o[n]; o[n] = function (...a) { if (!P.on) f(...a); return was.apply(this, a); }; };
const rec = () => S.phase === 'race' && S.g && !S.g.ta;
P.init = () => {
  wrap(V, 'blast', (x, y, z) => { if (rec()) ev.push({ t: R.raceTime(), k: 'blast', a: [x, y, z] }); });
  wrap(V, 'hit', (e, w) => { if (rec()) ev.push({ t: R.raceTime(), k: 'hit', a: [{ x: e.x, y: e.y, z: e.z, vx: e.vx, vz: e.vz }, w] }); });
  wrap(V, 'feed', (a, b, w, big) => { if (!rec() || !b) return; const me = S.me, W = SV.WINDS[w], far = V.near(b) ? 0 : 8; if (big) moment((a === me && a ? 100 : b === me ? 55 : 45)-far, a, b, 'w', a ? `${a.name} разбивает ${SV.acc(b.name)}`+(W ? `, «${W.name}»` : '') : b.name+' разбивается'); else if (a) moment((a === me ? 20 : b === me ? 12 : 6), a, b, 'h', `${a.name} подбивает ${SV.acc(b.name)}`+(W ? `, «${W.name}»` : '')); });
  // что летит и крутится на дороге: запоминаем вызовы между снимками
  const fx = V.fx, was = fx.obj; fx.obj = function (id, kind, x, y, z, t, k, w, a, src) { if (!P.on && rec()) objs.set(id, [id, kind, x, y, z, k, w, a]); return was.call(this, id, kind, x, y, z, t, k, w, a, src); };
};

/* ---------- показ ---------- */
P.play = then => { if (hot) cut(); const c = P.best; P.best = null; buf = []; ev = []; if (!c || X.still || !S.ents.some(e => e.id === c.b && e.mesh)) return false;
  const keep = S.ents.map(e => [e, N.concat('air','braking','drift','out','inv','ghost').map(k => [k, e[k]])]), t0 = c.f[0].t, t1 = c.f[c.f.length-1].t; S.objs = []; V.fx.clear();
  P.on = { c, t: t0, t0, t1, i: 0, e: 0, keep, then, at: now(), had: new Set(), a: S.ents.find(e => e.id === c.a), b: S.ents.find(e => e.id === c.b) }; label(c.text); pose(P.on); return true; };
const label = s => { const e = document.getElementById('rpl'); e.hidden = !s; if (s) e.children[1].textContent = s; };
P.stop = () => { const o = P.on; if (!o) return; P.on = null; label(''); for (const [e, l] of o.keep) for (const [k, v] of l) e[k] = v; for (const id of o.had) V.fx.drop(id); };
P.skip = () => { const o = P.on; if (!o || now()-o.at < .5) return; P.stop(); o.then(); };
// вокруг главного мгновения время течёт медленнее
const rate = o => { const u = o.t-o.c.t0; return o.c.kind === 'fin' ? (u > -.35 && u < .45 ? .3 : 1) : u > -.22 && u < .75 ? .26 : u >= .75 && u < 1.1 ? lerp(.26, 1, (u-.75)/.35) : 1; };
function pose(o) {
  const f = o.c.f; while (o.i < f.length-2 && f[o.i+1].t <= o.t) o.i++; const A = f[o.i], B = f[o.i+1], u = clamp((o.t-A.t)/Math.max(1e-3, B.t-A.t), 0, 1), nx = new Map(B.c), have = new Set();
  for (const [id, p] of A.c) { const e = S.ents.find(q => q.id === id); if (!e) continue; have.add(id); const q = nx.get(id)||p, far = Math.hypot(p[0]-q[0], p[2]-q[2]) > 14; N.forEach((k, i) => { e[k] = far ? p[i] : k === 'h' || k === 'ta' ? p[i]+angDiff(q[i]-p[i])*u : k === 's' || k === 'idx' ? p[i] : lerp(p[i], q[i], u); }); e.air = !!p[N.length]; e.braking = !!p[N.length+1]; e.drift = !!p[N.length+2]; e.inv = 0; e.ghost = false; }
  for (const e of S.ents) e.out = !have.has(e.id);
  // летящее и лежащее
  const t = now(), ob = new Map(B.o.map(q => [q[0], q])), live = new Set(); for (const q of A.o) { const z = ob.get(q[0])||q, id = 'rp-'+q[0]; live.add(id); o.had.add(id); V.fx.obj(id, q[1], lerp(q[2], z[2], u), lerp(q[3], z[3], u), lerp(q[4], z[4], u), t, q[5], q[6], q[7]); } for (const id of o.had) if (!live.has(id)) { V.fx.drop(id); o.had.delete(id); }
}
// сколько времени гонки прошло за этот кадр: с такой же скоростью идут дым и искры
P.step = dt => { const o = P.on; if (!o) return dt; const d = dt*rate(o); o.t += d; if (o.t >= o.t1) { P.stop(); o.then(); return dt; } pose(o); while (o.e < o.c.ev.length && o.c.ev[o.e].t <= o.t) { const q = o.c.ev[o.e++]; V[q.k](...q.a); SV.audio.sfx(q.k === 'blast' ? 'boom' : 'hurt', .7); } return d; };

/* ---------- камеры: сначала с обочины навстречу, потом облёт главной машины вблизи ---------- */
const v = { x: 0, y: 0, z: 0, idx: 0 };
// точка съёмки не выходит за борта и не уходит под землю
const spot = (x, z, y, idx) => { const tk = S.tk; v.x = x; v.z = z; v.idx = idx; tk.locate(v); const W = tk.W+tk.wide(v.s)-.7; if (Math.abs(v.d) > W) { const p = tk.at(v.s, clamp(v.d, -W, W)); v.x = p.x; v.z = p.z; } return [v.x, Math.max(y, (v.gy||0)+.55), v.z]; };
// между камерой и машиной борт: прямая выходит за дорогу
const walled = (p, e) => { const tk = S.tk; for (let i = 1; i < 7; i++) { v.x = lerp(e.x, p[0], i/7); v.z = lerp(e.z, p[2], i/7); v.idx = i === 1 ? e.idx : v.idx; tk.locate(v); if (Math.abs(v.d) > tk.W+tk.wide(v.s)+.4) return true; } return false; };
P.cam = () => {
  const o = P.on, c = o.c, u = o.t-c.t0, tall = innerWidth < innerHeight ? 1.3 : 1;
  if (c.kind === 'fin') { const tk = S.tk, sd = (o.a.d||0) > 0 ? -1 : 1, first = u < -1.35; if (first) { const e = o.a, h = e.h+.42*sd; return { p: spot(e.x+Math.sin(h)*7.2*tall, e.z+Math.cos(h)*7.2*tall, e.y+.95, e.idx), l: [e.x, e.y+.75, e.z], fov: 46, k: 1 }; }
    const p = tk.at(7+u*1.2, sd*(tk.W-1.1)), l = o.b && u > .1 && o.b !== o.a ? .5 : 1; return { p: [p.x, p.y+.85, p.z], l: [lerp(o.b.x, o.a.x, l), lerp(o.b.y, o.a.y, l)+.8, lerp(o.b.z, o.a.z, l)], fov: lerp(34, 48, clamp((u+1.35)/1.5, 0, 1))*tall, k: 1 }; }
  if (u < -1.15 && o.a) { // с обочины: камера стоит, нападающий пролетает мимо
    if (!o.p1) { const e = o.a, F = c.f.find(q => q.t > c.t0-1.5)||c.f[0], q = (F.c.find(z => z[0] === e.id)||F.c[0])[1], sd = q[12] > 0 ? -1 : 1, rx = Math.cos(q[10])*sd, rz = -Math.sin(q[10])*sd, dd = Math.min(5.5, S.tk.W*.8); o.p1 = spot(q[0]+rx*dd, q[2]+rz*dd, q[1]+.8, e.idx); }
    const e = o.a, D = Math.hypot(e.x-o.p1[0], e.z-o.p1[2]); if (!o.no && walled(o.p1, e)) o.no = true;
    if (o.no) { const h = e.h+.55*(o.sd||(o.sd = (e.d||0) > 0 ? 1 : -1)); return { p: spot(e.x-Math.sin(h)*7.4*tall, e.z-Math.cos(h)*7.4*tall, Math.max(e.gy||0, e.y-1)+1.5, e.idx), l: [e.x+Math.sin(e.h)*2, e.y+.7, e.z+Math.cos(e.h)*2], fov: 52, k: 1 }; }   // обочину закрыл борт: летим рядом
    return { p: o.p1, l: [e.x, e.y+.7, e.z], fov: clamp(1100/(D+16), 26, 58)*tall, k: 1 }; }
  const e = o.b, k = clamp((u+1.15)/(1.15+(c.t-c.t0)+POST), 0, 1); if (o.h == null) { o.h = e.h+(o.a && o.a !== e ? .75 : 2.4); o.sg = Math.random() < .5 ? 1 : -1; } const a = o.h*1+o.sg*k*2.1, D = lerp(6.6, 10.5, k)*tall; return { p: spot(e.x+Math.sin(a)*D, e.z+Math.cos(a)*D, Math.max(e.gy||0, e.y-1)+lerp(.95, 2.7, k), e.idx), l: [e.x, e.y+.65, e.z], fov: lerp(44, 52, k), k: 1 };
};
})();
