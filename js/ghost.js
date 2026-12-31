/* Семь ветров — призрак рекорда: в заезде на время рядом едет полупрозрачная машина рекордсмена.
   Точный путь круга пишется у того, кто его проехал, и расходится по игрокам, с которыми он был в одной комнате.
   Общая таблица хранит только время и семь отсечек, поэтому для остальных рекордов путь восстанавливается:
   машина едет по гоночной линии той же трассы, а скорость подогнана так, чтобы каждую отсечку призрак прошёл ровно тогда, когда рекордсмен */
(function (root) {
'use strict';
const SV = root.SV, S = SV.game, R = SV.rules, { clamp, lerp, angDiff } = SV, V = () => SV.view, low = n => n.toLowerCase();
const STEP = 24, DT = STEP/120*1000, SAVE = 'sv.gh3', KEEP = 4;   // точка каждые 0,2 с. Цифра в SAVE меняется вместе с цифрой в records.js
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', IDX = Object.fromEntries([...ABC].map((c, i) => [c, i]));
const MODES = [['rec', 'рекорд трассы'], ['mine', 'мой лучший круг'], ['off', 'без призрака']];

/* ---------- запись пути: семь знаков на точку ---------- */
const enc = (v, n) => { let s = ''; for (let i = n-1; i >= 0; i--) s += ABC[(v >> i*6) & 63]; return s; }, dec = (s, a, n) => { let v = 0; for (let i = 0; i < n; i++) { const k = IDX[s[a+i]]; if (k === undefined) return NaN; v = v*64+k; } return v; };
function encode(l) { let px = 0, pz = 0, s = ''; for (const [x, z, h, u] of l) { const X = Math.round(x*10), Z = Math.round(z*10); s += enc(clamp(X-px, -2047, 2047)+2048, 2)+enc(clamp(Z-pz, -2047, 2047)+2048, 2)+enc(Math.round(h/(Math.PI*2)*4096) & 4095, 2)+enc(clamp(Math.round(u*10), 0, 63), 1); px = X; pz = Z; } return s; }
// путь для показа: время, место, поворот, высота над дорогой и путь по трассе; первая и последняя точки стоят на черте. null, если запись кривая
function decode(tk, off, str, ms) {
  if (typeof str !== 'string' || str.length%7 || str.length < 7*60 || str.length > 7*3100) return null; const n = str.length/7, p = { n, t: [], x: [], z: [], h: [], u: [], s: [] }, f = { idx: null }; let x = 0, z = 0, sp = 0;
  for (let i = 0; i < n; i++) { const a = i*7, dx = dec(str, a, 2)-2048, dz = dec(str, a+2, 2)-2048, h = dec(str, a+4, 2), u = dec(str, a+6, 1); if (![dx, dz, h, u].every(Number.isFinite) || (i && Math.hypot(dx, dz) > 260)) return null; x += dx; z += dz; f.x = x/10; f.z = z/10; f.idx = i ? f.idx : 0; tk.locate(f); if (Math.abs(f.d) > tk.W+30) return null;
    let s = f.s; if (i) { if (s < sp-tk.L/2) s += tk.L; } else if (s > tk.L/2) s -= tk.L; sp = Math.max(sp, s); p.t.push(i ? Math.max(p.t[i-1]+1, i < n-1 ? off+(i-1)*DT : ms) : 0); p.x.push(f.x); p.z.push(f.z); p.h.push(h/4096*Math.PI*2); p.u.push(u/10); p.s.push(s); }
  return sp > tk.L*.9 && Math.abs(p.s[0]) < 40 ? p : null;
}

/* ---------- хранилище: по нескольку лучших кругов на трассу ---------- */
const all = {}; // трасса → [{ n, c, k, ms, off, d }]
const okRow = (tr, g) => g && Object.hasOwn(SV.LAPMIN, tr) && typeof g.n === 'string' && Number.isInteger(g.ms) && g.ms >= SV.LAPMIN[tr]*1000 && g.ms < 6e5 && g.c >= 0 && g.c < SV.CARS.length && g.off >= 0 && g.off <= DT && typeof g.d === 'string' && Math.abs(g.d.length/7*DT-g.ms) < DT*4;
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(all)); } catch (e) { /* хранилище закрыто */ } };
function put(tr, g) { if (!okRow(tr, g)) return false; const l = all[tr] = all[tr]||[], o = l.findIndex(q => low(q.n) === low(g.n)); if (o >= 0) { if (l[o].ms <= g.ms) return false; l.splice(o, 1); } l.push({ n: R.cleanName(g.n), c: g.c|0, k: clamp(g.k|0, 0, SV.COLORS.length-1), ms: g.ms, off: g.off, d: g.d }); l.sort((a, b) => a.ms-b.ms); if (l.length > KEEP) { const me = S.me ? low(S.me.name) : ''; let i = l.length-1; if (low(l[i].n) === me) i--; l.splice(i, 1); } save(); return true; }
try { const q = JSON.parse(localStorage.getItem(SAVE)); for (const tr in q) for (const g of Array.isArray(q[tr]) ? q[tr] : []) if (okRow(tr, g)) (all[tr] = all[tr]||[]).push(g); } catch (e) { /* первый запуск */ }

/* ---------- путь по отсечкам ---------- */
// плавная кривая через точки без «горбов»: время модели → время рекорда
function curve(X, Y) { const n = X.length, d = [], m = []; for (let i = 0; i < n-1; i++) d.push((Y[i+1]-Y[i])/(X[i+1]-X[i])); m[0] = d[0]; m[n-1] = d[n-2]; for (let i = 1; i < n-1; i++) m[i] = 2/(1/d[i-1]+1/d[i]); return x => { let i = 0; while (i < n-2 && x > X[i+1]) i++; const h = X[i+1]-X[i], t = (x-X[i])/h, a = t*t*t, b = t*t; return (2*a-3*b+1)*Y[i]+(a-2*b+t)*h*m[i]+(3*b-2*a)*Y[i+1]+(a-b)*h*m[i+1]; }; }
function guess(tk, car, ms, sp) {
  const c = SV.CARS[car], N = tk.N, ds = tk.ds, W = tk.W, w = i => (i%N+N)%N, box = (a, r) => a.map((_, i) => { let q = 0; for (let j = -r; j <= r; j++) q += a[w(i+j)]; return q/(2*r+1); }); let D = Array.from({ length: N }, (_, i) => { let k = 0; for (let j = -3; j <= 7; j++) { const q = tk.k[w(i+j)]; if (Math.abs(q) > Math.abs(k)) k = q; } return clamp(k*34, -1, 1)*W*.55; });
  D = box(box(D, 6), 5); for (const q of tk.splits) { const a = Math.floor(q.s0/ds), b = Math.ceil(q.s1/ds); let sum = 0; for (let i = a; i <= b; i++) sum += D[w(i)]; const sd = sum < 0 ? -1 : 1; for (let i = a-12; i <= b+12; i++) { const h = tk.isl[w(i)], m = (h+3.4)*SV.clamp(Math.min(i-(a-12), b+12-i)/12, 0, 1); if (D[w(i)]*sd < m) D[w(i)] = sd*m; } } D = box(D, 3);
  const P = D.map((d, i) => tk.at(i*ds, Math.abs(d) < tk.isl[i]+1.4 && tk.isl[i] > 0 ? (d < 0 ? -1 : 1)*(tk.isl[i]+1.4) : d)), dir = P.map((_, i) => Math.atan2(P[w(i+1)].x-P[w(i-1)].x, P[w(i+1)].z-P[w(i-1)].z)), len = P.map((p, i) => Math.hypot(P[w(i+1)].x-p.x, P[w(i+1)].z-p.z)), K = box(P.map((_, i) => Math.abs(angDiff(dir[w(i+1)]-dir[w(i-1)]))/(2*ds)), 2);
  const v = K.map(k => Math.min(c.max, Math.sqrt(70*c.turn*(.75+c.grip*.028)*(tk.def.grip||1)/Math.max(k, .0008)))); for (let q = 0; q < 2; q++) { for (let i = N-1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[w(i+1)]**2+2*c.brk*.55*len[i])); for (let i = 0; i < N; i++) v[w(i+1)] = Math.min(v[w(i+1)], Math.sqrt(v[i]**2+2*Math.max(.5, SV.pull(v[i], c.max, c.acc, c.pow))*len[i])); }
  const T = [0]; for (let i = 0; i < N; i++) T.push(T[i]+len[i]/((v[i]+v[w(i+1)])/2)*1000); const at = s => { const i = Math.min(N-1, Math.floor(s/ds)); return lerp(T[i], T[i+1], s/ds-i); }, ok = sp.length === SV.CP-1, X = [0], Y = [0]; if (ok) sp.forEach((q, i) => { X.push(at((i+1)*tk.L/SV.CP)); Y.push(q); }); X.push(T[N]); Y.push(ms);
  const f = curve(X, Y), p = { n: N+1, t: [], x: [], z: [], h: [], u: [], s: [], soft: true }; for (let i = 0; i <= N; i++) { const q = w(i); p.t.push(f(T[i])); p.x.push(P[q].x); p.z.push(P[q].z); p.h.push(dir[q]); p.u.push(0); p.s.push(i*ds); } return p;
}

/* ---------- кто едет рядом ---------- */
let mode = 'rec', cur = null, path = null, mesh = null, ent = null, rec = null, told = false, gapAt = 0, seg = 0; try { const m = JSON.parse(localStorage.getItem('sv.ghost')); if (MODES.some(q => q[0] === m)) mode = m; } catch (e) { /* хранилище закрыто */ }
const J = SV.ghost = { MODES, encode, decode, guess, curve, put, all, get mode() { return mode; }, get ent() { return mesh && mesh.visible ? ent : null; }, get who() { return cur; }, get path() { return path; },
  set(m) { mode = m; try { localStorage.setItem('sv.ghost', JSON.stringify(m)); } catch (e) { /* хранилище закрыто */ } if (S.g && S.g.ta) J.pick(); },
  cycle() { J.set(MODES[(MODES.findIndex(q => q[0] === mode)+1)%MODES.length][0]); V().toast('Призрак: '+(mode === 'off' ? 'выключен' : MODES.find(q => q[0] === mode)[1])+(mode !== 'off' && !cur ? ', пока нет' : ''), 1.8); },
  // выбираем соперника: рекорд трассы или свой лучший круг
  pick() {
    const tk = S.tk, tr = tk.def.key, l = SV.rec.top(tr), me = S.me ? low(S.me.name) : '', q = mode === 'off' ? null : mode === 'mine' ? l.find(r => low(r.name) === me) : l[0]; const key = q ? q.name+'|'+q.ms+'|'+q.car : ''; if (cur && cur.key === key && path) return; J.drop(); if (!q) return;
    const g = (all[tr]||[]).find(r => low(r.n) === low(q.name) && r.ms === q.ms); path = g ? decode(tk, g.off, g.d, g.ms) : null; if (!path) path = guess(tk, q.car, q.ms, q.sp); cur = { key, name: q.name, car: q.car, ms: q.ms, exact: !path.soft, mine: low(q.name) === me }; seg = 0; told = false; if (SV.makeGhost) { ent = SV.makeEnt('ghost', 'ghost', q.name, q.car, 0); ent.show = false; mesh = SV.makeGhost(q.car, mode === 'mine' ? '#38d6ff' : '#ffc04a'); V().ghost(mesh, true); }
  },
  drop() { if (mesh) { V().ghost(mesh, false); mesh = null; } ent = null; cur = null; path = null; },
  // место призрака через t миллисекунд после черты
  at(t, o, p = path) { const n = p.n; if (t <= p.t[0]) seg = 0; else { if (seg >= n-1 || p.t[seg] > t) seg = 0; while (seg < n-2 && p.t[seg+1] < t) seg++; } const i = seg, h = p.t[i+1]-p.t[i], k = clamp((t-p.t[i])/h, 0, 1), a = Math.max(0, i-1), b = Math.min(n-1, i+2), H = q => { const m0 = (q[i+1]-q[a])/(p.t[i+1]-p.t[a])*h, m1 = (q[b]-q[i])/(p.t[b]-p.t[i])*h, k2 = k*k, k3 = k2*k; return [(2*k3-3*k2+1)*q[i]+(k3-2*k2+k)*m0+(3*k2-2*k3)*q[i+1]+(k3-k2)*m1, ((6*k2-6*k)*(q[i]-q[i+1])+(3*k2-4*k+1)*m0+(3*k2-2*k)*m1)/h*1000]; };
    const X = H(p.x), Z = H(p.z); o.x = X[0]; o.z = Z[0]; o.vx = X[1]; o.vz = Z[1]; const dh = angDiff(p.h[i+1]-p.h[i]); o.h = p.h[i]+dh*k; o.yaw = dh/h*1000; o.up = lerp(p.u[i], p.u[i+1], k); return o; },
  // когда призрак был в точке s, миллисекунды
  when(s) { const p = path; let a = 0, b = p.n-1; if (s <= p.s[0]) return p.t[0]; if (s >= p.s[b]) return p.t[b]; while (b-a > 1) { const m = (a+b) >> 1; if (p.s[m] <= s) a = m; else b = m; } const d = p.s[b]-p.s[a]; return lerp(p.t[a], p.t[b], d > 0 ? (s-p.s[a])/d : 0); },

  /* запись своего круга: точка каждые 24 шага физики */
  tick(e) { if (rec && S.tick%STEP === 0) { const t = S.tick/120*1000-rec.t0; if (rec.off < 0) { if (t <= 0) return; rec.off = t; } rec.l.push([e.x, e.z, e.h, Math.max(0, e.y-e.gy)]); if (rec.l.length > 3000) rec = null; } },
  // круг закончен: лучший из своих остаётся призраком
  keep(e, ms) { if (!rec || rec.off < 0) return; const q = (S.tick/120*1000-rec.t0-ms)/1000; rec.l.push([e.x-e.vx*q, e.z-e.vz*q, e.h, Math.max(0, e.y-e.gy)]); put(S.tk.def.key, { n: e.name, c: e.car, k: e.col, ms, off: Math.round(rec.off*100)/100, d: encode(rec.l) }); },
  // черта пройдена в момент t: запись начинается заново
  cross(e, t) { const q = (S.tick/120*1000-t)/1000; rec = { t0: t, l: [[e.x-e.vx*q, e.z-e.vz*q, e.h, Math.max(0, e.y-e.gy)]], off: -1 }; seg = 0; if (cur && !told) { told = true; V().toast('Призрак: '+cur.name+', '+SV.rec.fmt(cur.ms), 2.4); } },
  restart() { rec = null; seg = 0; },

  frame(dt) {
    if (!mesh) return; const me = S.me, on = !!(S.phase === 'race' && S.g && S.g.ta && me && path && S.run && me.lap >= 0); mesh.visible = false; if (!me || me.lap < 0 || !on) { if (V().gap) V().gap(null); return; }
    const t = (S.tick/120+S.acc)*1000-me.lap0, end = path.t[path.n-1]; if (t < cur.ms+900 && t >= 0) {
      J.at(Math.min(t, end), ent); ent.idx = null; const w = seg; let s = path.s[w]; ent.idx = Math.round(S.tk.wrap(s)/S.tk.ds)%S.tk.N; S.tk.locate(ent); ent.y = ent.gy+(ent.up||0); ent.air = ent.up > .3; ent.total = ent.s; SV.poseCar(mesh, ent, dt, SV.now());
      // рядом со своей машиной призрак тает, чтобы не закрывать дорогу
      const d = Math.hypot(ent.x-me.x, ent.z-me.z), a = clamp((d-1.5)/7, 0, 1)*clamp((cur.ms+900-t)/900, 0, 1); mesh.userData.fade.value = .1+.9*a; mesh.visible = true; }
    if (SV.now() > gapAt) { gapAt = SV.now()+.12; V().gap(me.s < S.tk.L*.985 || t > end*.5 ? t-J.when(me.s) : null); }
  },

  /* обмен в комнате: рекордные круги уходят кусочками по 600 знаков, по кругу */
  piece() { if (!J.q || !J.q.length) { J.q = []; for (const tr in all) { const top = SV.rec.top(tr)[0], g = top && all[tr].find(r => low(r.n) === low(top.name) && r.ms === top.ms); if (g) { const m = Math.ceil(g.d.length/600); for (let i = 0; i < m; i++) J.q.push([tr, g.n, g.c, g.k, g.ms, g.off, i, m, g.d.slice(i*600, i*600+600)]); } } if (!J.q.length) return null; } return J.q.shift(); },
  hear(id, q) { const [tr, n, c, k, ms, off, i, m, d] = q; if (typeof tr !== 'string' || typeof n !== 'string' || typeof d !== 'string' || !(m > 0 && m < 40) || !(i >= 0 && i < m)) return false; const have = (all[tr]||[]).find(r => low(r.n) === low(n)); if (have && have.ms <= ms) return false; const key = id+'|'+tr+'|'+n+'|'+ms; let b = J.box.get(key); if (!b) { if (J.box.size > 30) J.box.clear(); J.box.set(key, b = Array(m).fill(null)); } b[i] = d; if (b.some(x => x == null)) return false; J.box.delete(key); if (!SV.rec.top(tr).some(r => low(r.name) === low(n) && r.ms === ms)) return false; return put(tr, { n, c, k, ms, off, d: b.join('') }); },
  box: new Map(), q: null,
};
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
