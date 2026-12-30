/* Семь ветров — ядро: машины, ветра, трассы, физика, боты.
   Не зависит от графики, поэтому его можно гонять и в Node (для баланса). */
(function (root) {
'use strict';
const SV = root.SV = root.SV || {};
const TAU = Math.PI * 2;
const clamp = SV.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = SV.lerp = (a, b, t) => a + (b - a) * t;
const smooth = SV.smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = SV.angDiff = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
SV.rng = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ---------- Машины ----------
   max  — предел скорости, м/с        acc   — разгон
   brk  — тормоза                     turn  — острота руля
   grip — цепкость в повороте         slide — цепкость в заносе (меньше = шире занос)
   keep — сколько скорости сохраняет занос   hp    — прочность
   mass — вес в столкновениях         off   — доля скорости вне дороги
   tough — длительность чужих ударов (меньше = крепче)
   lag  — запаздывание руля, с */
SV.CARS = [
  { key: 'strizh', name: 'Стриж', type: 'Клиновидный суперкар',
    feel: 'Самый быстрый на прямой, но хрупкий. Обочины не прощает.',
    max: 66.5, acc: 25, brk: 50, turn: 0.95, grip: 9.5, slide: 3.4, keep: .45, hp: 85, mass: .9, off: .42, tough: 1.1, lag: .10 },
  { key: 'poloz', name: 'Полоз', type: 'Заднемоторное купе',
    feel: 'Лучшие тормоза и ровный характер. Быстр тот, кто точен.',
    max: 64, acc: 27.5, brk: 62, turn: 1.04, grip: 9, slide: 3, keep: .5, hp: 100, mass: 1, off: .5, tough: 1, lag: .07 },
  { key: 'buran', name: 'Буран', type: 'Масл-кар',
    feel: 'Тяга с низов, корму носит. Повороты проходит боком.',
    max: 65.2, acc: 31, brk: 42, turn: 0.98, grip: 5.4, slide: 2.3, keep: .62, hp: 118, mass: 1.3, off: .52, tough: .95, lag: .13 },
  { key: 'lis', name: 'Лис', type: 'Хот-хэтч',
    feel: 'Вёрткий и цепкий, выстреливает со старта. На прямой его догонят.',
    max: 61.6, acc: 34, brk: 54, turn: 1.24, grip: 11, slide: 4, keep: .4, hp: 90, mass: .8, off: .58, tough: 1.1, lag: .04 },
  { key: 'vepr', name: 'Вепрь', type: 'Рамный внедорожник',
    feel: 'Самый крепкий: толкает всех, едет по обочине как по асфальту. Разгоняется нехотя.',
    max: 62.2, acc: 27, brk: 46, turn: 1.05, grip: 7.6, slide: 3.4, keep: .45, hp: 150, mass: 1.9, off: .93, tough: .6, lag: .12 },
  { key: 'krechet', name: 'Кречет', type: 'Дрифт-купе',
    feel: 'В заносе почти не теряет скорость. Создан ездить боком.',
    max: 63, acc: 28, brk: 50, turn: 1.14, grip: 7, slide: 2.1, keep: .82, hp: 95, mass: .95, off: .5, tough: 1, lag: .06 },
];
SV.COLORS = [
  ['Киноварь', '#e8432e'], ['Горчица', '#f2b21d'], ['Бирюза', '#0f8f94'], ['Мел', '#f3efe6'],
  ['Слива', '#6b2f5b'], ['Графит', '#30343c'], ['Небо', '#4a90d0'], ['Хвоя', '#2f6b4a'],
];

/* ---------- Бонусы: семь ветров и штиль ----------
   fwd / back — что делает выстрел вперёд и назад, n — сколько зарядов в одном бонусе, dmg — урон */
SV.WINDS = [
  { key: 'twister', name: 'Смерч',    col: '#a07bff', n: 1, dmg: 34, hint: 'догоняет соперника впереди',        fwd: 'догонит того, кто впереди', back: 'уйдёт назад по прямой' },
  { key: 'hail',    name: 'Град',     col: '#6fe3ff', n: 3, dmg: 12, hint: 'три быстрых прямых выстрела',       fwd: 'бьёт прямо', back: 'бьёт назад и сбивает смерчи' },
  { key: 'squall',  name: 'Шквал',    col: '#ff8a3c', n: 1, dmg: 14, hint: 'ударная волна вокруг машины',       fwd: 'раскидает всех рядом', back: 'раскидает всех рядом' },
  { key: 'storm',   name: 'Гроза',    col: '#4b7dff', n: 1, dmg: 10, hint: 'разряды на пути у лидеров',         fwd: 'разряды перед лидером', back: 'разряды сразу за тобой' },
  { key: 'flare',   name: 'Зарница',  col: '#ff4a5e', n: 1, dmg: 32, hint: 'мина на дороге',                    fwd: 'бросит мину вперёд', back: 'оставит мину позади' },
  { key: 'tail',    name: 'Попутный', col: '#ffc93c', n: 1, dmg: 0,  hint: 'ускорение, назад резко тормозит',   fwd: 'рывок вперёд', back: 'резко затормозит' },
  { key: 'calm',    name: 'Штиль',    col: '#35e0b0', n: 1, dmg: 0,  hint: 'щит на шесть секунд',               fwd: 'щит', back: 'щит' },
  { key: 'breeze',  name: 'Бриз',     col: '#b9f05a', n: 1, dmg: 0,  hint: 'чинит машину',                      fwd: 'ремонт', back: 'ремонт' },
];
SV.SLOTS = 3;
// какой бонус лежит на месте k: у всех игроков одинаково, после каждого подбора тип меняется
const ORDER = [0,5,1,6,4,3,2,7];
SV.kiteKind = (k, seed) => k.fix != null ? k.fix : ORDER[(k.r*3 + k.c*3 + (k.gen||0)*5 + (seed||0)) % 8];

/* ---------- Трассы: контрольные точки [x, z, y] ---------- */
SV.TRACKS = [
  { key: 'salt', name: 'Солончак', note: 'Широкая и быстрая. Длинные дуги через ночной город после дождя.', W: 13, laps: 3,
    pts: [[0,-110,0],[0,10,0],[0,140,1],[34,262,3],[128,330,7],[234,306,9],[286,214,6],[282,104,2],[338,14,1],[436,-40,4],[478,-140,9],[424,-240,10],[318,-262,6],[226,-214,3],[136,-246,1],[44,-218,0]],
    kites: [.09,.22,.36,.5,.63,.77,.9], pads: [[.14,0],[.31,-6],[.56,6],[.84,0]], crests: [[.1,2.4,56]] },
  { key: 'light', name: 'Маяк', note: 'Береговая дорога с перегибами: на гребнях машина взлетает.', W: 11.5, laps: 3,
    pts: [[0,-100,5],[0,10,5],[10,124,9],[70,212,16],[170,232,22],[244,164,23],[236,62,15],[290,-24,10],[388,-44,7],[456,-118,5],[440,-222,6],[348,-282,9],[256,-246,17],[178,-306,17],[80,-318,11],[12,-232,6]],
    kites: [.08,.2,.33,.47,.6,.74,.88], pads: [[.12,0],[.4,5],[.55,-5],[.93,0]], crests: [[.055,2.6,54],[.375,2.8,52],[.965,2.2,50]] },
  { key: 'pass', name: 'Перевал', note: 'Узкий серпантин в сумерках. Здесь решают тормоза и занос.', W: 10.5, laps: 3,
    pts: [[0,-90,2],[0,20,3],[-22,132,9],[-106,192,17],[-206,166,25],[-252,82,31],[-214,-10,35],[-262,-92,39],[-356,-128,40],[-398,-218,34],[-338,-306,25],[-228,-298,17],[-168,-218,13],[-88,-234,8],[-24,-190,4]],
    kites: [.08,.21,.34,.47,.61,.75,.89], pads: [[.05,0],[.45,0],[.7,4]], crests: [[.985,1.8,50]] },
];

class Track {
  constructor(def) {
    this.def = def; this.W = def.W; this.key = def.key;
    const P = def.pts, n = P.length, dense = [];
    const cr = (a, b, c, d, t) => .5 * (2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-a-3*c+d)*t*t*t);
    for (let i = 0; i < n; i++) {
      const a = P[(i+n-1)%n], b = P[i], c = P[(i+1)%n], d = P[(i+2)%n];
      for (let k = 0; k < 48; k++) { const t = k/48; dense.push([cr(a[0],b[0],c[0],d[0],t), cr(a[1],b[1],c[1],d[1],t), cr(a[2],b[2],c[2],d[2],t)]); }
    }
    const M = dense.length, cum = [0];
    for (let i = 0; i < M; i++) { const a = dense[i], b = dense[(i+1)%M]; cum.push(cum[i] + Math.hypot(b[0]-a[0], b[1]-a[1])); }
    this.L = cum[M]; const N = this.N = Math.round(this.L / 4); this.ds = this.L / N;
    // старт — на первом прямом участке, у второй контрольной точки
    const start = cum[48];
    this.x = new Float32Array(N); this.z = new Float32Array(N); this.y = new Float32Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = (start + i * this.ds) % this.L;
      if (s < cum[j]) j = 0;
      while (cum[j+1] <= s) j++;
      const t = (s - cum[j]) / (cum[j+1] - cum[j]), a = dense[j], b = dense[(j+1)%M];
      this.x[i] = lerp(a[0], b[0], t); this.z[i] = lerp(a[1], b[1], t); this.y[i] = lerp(a[2], b[2], t);
    }
    for (const [f, H, len] of def.crests || []) for (let i = 0; i < N; i++) {
      const q = Math.abs(i*this.ds - f*this.L); if (q < len/2) this.y[i] += H * Math.pow(Math.cos(Math.PI*q/len), 2);
    }
    for (let p = 0; p < 3; p++) { const y = this.y.slice(); for (let i = 0; i < N; i++) this.y[i] = (y[(i+N-1)%N] + 2*y[i] + y[(i+1)%N]) / 4; }
    this.tx = new Float32Array(N); this.tz = new Float32Array(N); this.a = new Float32Array(N); this.k = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const p = (i+N-1)%N, q = (i+1)%N, dx = this.x[q]-this.x[p], dz = this.z[q]-this.z[p], l = Math.hypot(dx, dz);
      this.tx[i] = dx/l; this.tz[i] = dz/l; this.a[i] = Math.atan2(dx, dz);
    }
    for (let i = 0; i < N; i++) this.k[i] = angDiff(this.a[(i+2)%N] - this.a[(i+N-2)%N]) / (4*this.ds);
    this.kites = [];
    def.kites.forEach((f, r) => [-.68,-.23,.23,.68].forEach((l, c) => { const s = f*this.L, d = l*this.W; this.kites.push({ s, d, r, c, off: 0, gen: 0, kind: 0, ...this.at(s, d) }); }));
    // одиночные места, где всегда лежит ускорение
    def.pads.forEach((p, i) => { const s = p[0]*this.L; this.kites.push({ s, d: p[1], r: 20+i, c: 0, fix: 5, off: 0, gen: 0, kind: 5, ...this.at(s, p[1]) }); });
  }
  // насколько b впереди a по кольцу, со знаком
  gap(a, b) { return this.wrap(b-a+this.L/2)-this.L/2; }
  wrap(s) { return ((s % this.L) + this.L) % this.L; }
  at(s, d) {
    s = this.wrap(s); const i = Math.floor(s/this.ds) % this.N, q = (i+1)%this.N, t = s/this.ds - Math.floor(s/this.ds);
    const a = this.a[i] + angDiff(this.a[q]-this.a[i])*t, nx = Math.cos(a), nz = -Math.sin(a);
    return { x: lerp(this.x[i],this.x[q],t) + nx*d, z: lerp(this.z[i],this.z[q],t) + nz*d, y: lerp(this.y[i],this.y[q],t), a, i };
  }
  // положение машины в координатах трассы: s — вдоль, d — поперёк (плюс = левее)
  locate(e) {
    const N = this.N; let b = 0, bd = 1e18, i0, i1;
    if (e.idx == null) { i0 = 0; i1 = N-1; } else { i0 = e.idx-7; i1 = e.idx+7; }
    for (let i = i0; i <= i1; i++) { const k = ((i%N)+N)%N, dx = e.x-this.x[k], dz = e.z-this.z[k], q = dx*dx+dz*dz; if (q < bd) { bd = q; b = k; } }
    let al = (e.x-this.x[b])*this.tx[b] + (e.z-this.z[b])*this.tz[b];
    e.idx = b;
    if (al < 0) { b = (b+N-1)%N; al += this.ds; }
    const q = (b+1)%N, t = clamp(al/this.ds, 0, 1), a = this.a[b] + angDiff(this.a[q]-this.a[b])*t;
    const cx = lerp(this.x[b],this.x[q],t), cz = lerp(this.z[b],this.z[q],t);
    e.s = (b + t) * this.ds; e.ta = a; e.d = (e.x-cx)*Math.cos(a) - (e.z-cz)*Math.sin(a);
    e.gy = lerp(this.y[b], this.y[q], t); e.slope = (this.y[q]-this.y[b])/this.ds;
    return e;
  }
}
SV.Track = Track;

/* ---------- Участник гонки ---------- */
SV.CP = 8; // контрольных отрезков на круге
SV.makeEnt = (id, kind, name, car, col) => ({
  id, kind, name, car, col, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, yaw: 0, st: 0,
  idx: null, s: 0, d: 0, ta: 0, gy: 0, slope: 0, lap: -1, cp: SV.CP-1, total: 0, fin: 0, best: 0, wind: [], sel: 0, hp: SV.CARS[car].hp,
  spin: 0, spin0: 1, zap: 0, calm: 0, tail: 0, stop: 0, wreck: 0, drift: false, dir: 0, air: false, draft: 0, wrong: 0, stuck: 0,
  ctl: { thr: 0, brk: 0, st: 0, drift: false, use: 0 },
});
SV.place = (e, track, s, d, lap) => {
  const p = track.at(s, d);
  Object.assign(e, { x: p.x, y: p.y, z: p.z, h: p.a, vx: 0, vz: 0, vy: 0, yaw: 0, st: 0, idx: p.i, lap, spin: 0, zap: 0, tail: 0, stop: 0, wreck: 0, drift: false, wrong: 0, stuck: 0 });
  if (lap < 0) e.cp = SV.CP-1;
  track.locate(e); SV.progress(e, track);
};
/* Пройденный путь. Отрезок засчитан, только если предыдущие пройдены по порядку;
   кто проехал старт задом наперёд, оказывается позади черты, а не на круг впереди */
SV.progress = (e, track) => { const sec = Math.min(SV.CP-1, Math.floor(e.s/track.L*SV.CP)); e.total = e.lap*track.L + (sec > e.cp ? e.s-track.L : e.s); };
SV.gridSlot = (track, i) => ({ s: track.L - 9 - i*5.5, d: (i%2 ? -1 : 1) * track.W * .36 });

/* ---------- Физика ---------- */
SV.step = (e, dt, track, ev) => {
  const c = SV.CARS[e.car], u = e.ctl;
  for (const k of ['spin','zap','calm','tail','stop','wreck']) if (e[k] > 0) e[k] = Math.max(0, e[k]-dt);
  const fx = Math.sin(e.h), fz = Math.cos(e.h), lx = fz, lz = -fx;   // вперёд и влево
  let vf = e.vx*fx + e.vz*fz, vl = e.vx*lx + e.vz*lz;
  const sp = Math.hypot(e.vx, e.vz), stun = e.spin > 0 || e.wreck > 0, W = track.W;
  const offroad = Math.abs(e.d) > W + .6 && !e.air;
  // пределы скорости
  let max = c.max * (e.mul || 1), acc = c.acc;
  if (e.tail > 0) { max *= 1.32; acc *= 2.3; }
  if (e.zap > 0) max *= .52;
  if (offroad) max *= c.off;
  if (e.draft > 0) max *= 1 + .045*e.draft;
  // тяга и тормоз
  if (!e.air && !stun) {
    if (u.thr > 0) vf += (vf < max ? acc * u.thr * (1 - Math.pow(Math.max(0, vf)/max, 2.2)) : -Math.min(e.zap > 0 ? 42 : 16, (vf-max)*1.6)) * dt;
    else vf -= clamp(vf, -1, 1) * 6 * dt;
    if (u.brk > 0) { if (vf > .5) vf -= c.brk*u.brk*dt; else vf = Math.max(-13, vf - 16*u.brk*dt); }
    if (e.stop > 0) vf *= Math.exp(-3.6*dt);
    vf -= e.slope * Math.sign(Math.cos(e.h - e.ta)) * 9 * dt;
  }
  if (stun) { const q = Math.exp(-(e.wreck > 0 ? 1.9 : 1.25)*dt); vf *= q; vl *= q; }
  // руль
  e.st += (clamp(u.st, -1, 1) - e.st) * (1 - Math.exp(-dt / c.lag));
  if (u.drift && !e.drift && sp > 17 && Math.abs(e.st) > .25 && !e.air && !stun) { e.drift = true; e.dir = Math.sign(e.st); }
  if (e.drift && (!u.drift || sp < 11 || stun)) e.drift = false;
  let rate = 2.0 * c.turn / (1 + Math.pow(sp/46, 2)*.62) * clamp(vf/9, -1, 1);
  let steer = e.st;
  if (e.drift) { steer = e.dir*.42 + e.st*.86; rate *= 1.32; }
  if (e.zap > 0) steer += Math.sin(e.zap*19)*.4;
  if (stun || e.air) rate *= .12;
  e.yaw = -steer*rate; e.h += e.yaw*dt;
  // боковое сцепление
  let g = e.drift ? c.slide : c.grip;
  if (offroad) g *= lerp(.55, 1, (c.off-.4)/.55);
  if (e.zap > 0) g *= .6;
  if (e.air) g = 0; if (stun) g = 1.2;
  const nl = vl*Math.exp(-g*dt), cap = Math.sqrt(Math.max(0, vf*vf + vl*vl - nl*nl));
  if (vf > 0 && !stun) vf = Math.min(Math.max(cap, vf), vf + (Math.abs(vl)-Math.abs(nl)) * (e.drift ? c.keep : .2));
  vl = nl;
  const nfx = Math.sin(e.h), nfz = Math.cos(e.h), k = Math.cos(e.yaw*dt), q = Math.sin(e.yaw*dt);
  // поворот корпуса не поворачивает импульс сам по себе — это делает сцепление
  const wvx = vf*fx + vl*lx, wvz = vf*fz + vl*lz;
  e.vx = wvx; e.vz = wvz;
  // движение
  const s0 = e.s; e.x += e.vx*dt; e.z += e.vz*dt; track.locate(e);
  const lim = W + 3.7;
  if (Math.abs(e.d) > lim) {
    const sg = Math.sign(e.d), nx = Math.cos(e.ta)*sg, nz = -Math.sin(e.ta)*sg, vn = e.vx*nx + e.vz*nz, over = Math.abs(e.d)-lim;
    e.x -= nx*over; e.z -= nz*over; e.d = lim*sg;
    if (vn > 0) {
      e.vx -= nx*vn*1.25; e.vz -= nz*vn*1.25;
      const f = 1 - Math.min(.3, vn*.012); e.vx *= f; e.vz *= f;
      if (vn > 5 && ev && ev.wall) ev.wall(e, vn);
    }
    const fwd = Math.cos(e.h-e.ta) >= 0 ? e.ta : e.ta+Math.PI; e.h += angDiff(fwd-e.h)*Math.min(1, dt*3.5);
  }
  // высота: на резком перегибе колёса отрываются
  e.vy -= 26*dt; const ny = e.y + e.vy*dt;
  if (ny <= e.gy + .01) {
    if (e.air && e.vy < -7 && ev && ev.land) ev.land(e, -e.vy);
    const vt = e.vx*Math.sin(e.ta) + e.vz*Math.cos(e.ta); e.vy = clamp(e.slope*vt, -20, 20); e.y = e.gy; e.air = false;
  } else { e.y = ny; e.air = e.y - e.gy > .22; }
  // круги и контрольные точки
  const L = track.L, sec = Math.min(SV.CP-1, Math.floor(e.s/L*SV.CP)), dS = e.s - s0;
  if (dS < -L/2) { if (e.cp === SV.CP-1) { e.lap++; e.cp = 0; if (ev && ev.lap) ev.lap(e); } }   // черта вперёд
  else if (dS > L/2) e.cp = 0;                                                                     // черта назад
  else if (sec === e.cp+1) e.cp = sec;
  SV.progress(e, track);
  const along = Math.cos(e.h-e.ta); e.wrong = along < -.3 && sp > 4 ? e.wrong+dt : 0;
  e.stuck = sp < 3 && u.thr > .5 && !stun ? e.stuck+dt : 0;
};

/* ---------- Столкновения корпусов: e отходит от o ---------- */
SV.bump = (e, o) => {
  if (Math.abs(e.y-o.y) > 1.8) return 0;
  const dx = e.x-o.x, dz = e.z-o.z; if (dx*dx+dz*dz > 30) return 0;
  let best = 1e9, bx = 0, bz = 0;
  for (const a of [-1.1,1.1]) for (const b of [-1.1,1.1]) {
    const ax = dx+Math.sin(e.h)*a-Math.sin(o.h)*b, az = dz+Math.cos(e.h)*a-Math.cos(o.h)*b, q = Math.hypot(ax, az);
    if (q < best) { best = q; bx = ax; bz = az; }
  }
  const R = 2.25; if (best >= R) return 0;
  if (best < .01) { bx = 1; bz = 0; best = 1; }
  const nx = bx/best, nz = bz/best, me = SV.CARS[e.car].mass, mo = SV.CARS[o.car].mass, w = mo/(me+mo);
  const push = (R-Math.min(best, R))*w; e.x += nx*push; e.z += nz*push;
  const rv = (e.vx-o.vx)*nx + (e.vz-o.vz)*nz;
  if (rv < 0) { const j = -rv*1.35*w; e.vx += nx*j; e.vz += nz*j; return -rv; }
  return .01;
};

/* ---------- Водитель-бот ----------
   ctx: ents — все машины, hazards — мины и разряды, threat(e) — сколько метров до снаряда сзади (0 = чисто), rank(e) — место с нуля */
SV.ai = (e, dt, track, ctx) => {
  const u = e.ctl, c = SV.CARS[e.car], sp = Math.hypot(e.vx, e.vz), ds = track.ds, N = track.N, skill = e.skill||1;
  const A = e.ai || (e.ai = { lane: 0, t: 0, rnd: SV.rng((e.seed || 7)*977), use: 3, bias: 0 });
  if ((A.t -= dt) <= 0) { A.t = 1.2 + A.rnd()*2.4; A.bias = (A.rnd()*2-1)*track.W*.42; }
  // внутренняя сторона ближайшего поворота
  const far = Math.round((sp*1.15 + 12)/ds); let km = 0;
  for (let i = 2; i < far; i += 2) { const k = track.k[(e.idx+i)%N]; if (Math.abs(k) > Math.abs(km)) km = k; }
  let lane = A.bias + clamp(km*34, -1, 1)*track.W*.5;
  // бонус по вкусу: побитый едет за ремонтом, остальные за тем, что ближе
  if (e.wind.length < SV.SLOTS) { let bs = 0; for (const k of track.kites) { const g = track.wrap(k.s-e.s); if (g < 8 || g > 62 || k.off > .4) continue;
    const v = 3 + (k.kind === 7 ? (e.hp < c.hp*.55 ? 6 : -2) : 0) + (((e.seed||0)+k.r+k.c*3)%4)*.8 - Math.abs(k.d-e.d)*.22; if (v > bs) { bs = v; lane = k.d; } } }
  for (const o of ctx.ents) if (o !== e) { const g = track.gap(e.s, o.s); if (g > 0 && g < 15 && Math.abs(o.d-e.d) < 2.6 && sp > Math.hypot(o.vx, o.vz)-2) lane = o.d + (o.d > 0 ? -4.6 : 4.6); }
  for (const h of ctx.hazards) { const g = track.gap(e.s, h.s); if (g > 0 && g < 44 && Math.abs(h.d-e.d) < h.r+1.8 && skill > .9) lane = h.d + (h.d > 0 ? -1 : 1)*(h.r+3); }
  lane = clamp(lane, -track.W+2.2, track.W-2.2);
  A.lane += clamp(lane-A.lane, -11*dt, 11*dt);
  const p = track.at(e.s + 11 + sp*.42, A.lane), want = angDiff(Math.atan2(p.x-e.x, p.z-e.z) - e.h);
  u.st = clamp(-want*3, -1, 1);
  const lat = 62*skill*c.turn*(.75+c.grip*.028), vmax = Math.sqrt(lat/Math.max(Math.abs(km), .0008));
  u.thr = sp < vmax ? 1 : .25; u.brk = sp > vmax+5 ? 1 : 0;
  u.drift = (e.drift ? Math.abs(want) > .1 : Math.abs(want) > .3) && sp > 24 && Math.abs(km) > .013;
  u.use = 0; if (!e.wind.length || (A.use -= dt) > 0) return;
  // выбор бонуса и стороны выстрела
  let ag = 1e9, bg = 1e9, al = 99, bl = 99, side = 1e9;
  for (const o of ctx.ents) if (o !== e && !o.fin && !(o.wreck > 0)) { const g = o.total-e.total, l = Math.abs(o.d-e.d); if (g > 0 && g < ag) { ag = g; al = l; } if (g <= 0 && -g < bg) { bg = -g; bl = l; } side = Math.min(side, Math.hypot(o.x-e.x, o.z-e.z)); }
  const th = ctx.threat(e), even = Math.abs(km) < .010, first = ctx.rank(e) === 0, hurt = e.hp/c.hp; let pick = -1, dir = 1;
  const TRY = [
    () => ag > 9 && ag < 170 ? 1 : bg > 6 && bg < 34 && bl < 1.8 ? -1 : 0,
    () => th > 5 && th < 55 ? -1 : ag > 5 && ag < 70 && al < 2 && even ? 1 : bg > 5 && bg < 38 && bl < 1.7 && even ? -1 : 0,
    () => side < 12 || (th > 0 && th < 16) ? 1 : 0,
    () => !first ? 1 : bg < 60 ? -1 : 0,
    () => bg > 5 && bg < 55 ? -1 : ag > 20 && ag < 48 && al < 4 ? 1 : 0,
    () => even && sp > 20 && !(e.tail > 0) ? 1 : 0,
    () => (th > 0 && th < 60) || (hurt < .35 && side < 25) ? 1 : 0,
    () => hurt < .6 ? 1 : 0,
  ];
  // защита важнее нападения
  for (const k of [7,6,1,2,0,4,3,5]) { const i = e.wind.findIndex(b => b.k === k); if (i < 0) continue; const q = TRY[k](); if (q) { pick = i; dir = q; break; } }
  if (pick < 0) { A.use = .3; return; }
  const b = e.wind[pick]; e.sel = pick; u.use = dir; A.use = b.k === 1 && b.n > 1 ? .22 : (1.6 + A.rnd()*3.4)/clamp(skill, .6, 1.4);
};
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
