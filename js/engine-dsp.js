/* Семь ветров — модель мотора для звукового потока (AudioWorklet). Записей нет, всё считается по физике:
   вспышки идут в настоящем порядке зажигания, каждая толкает газ в свою трубу, труба отзывается по длине,
   глушитель срезает верх, сверху ложатся впуск, турбина или нагнетатель и хлопки при сбросе газа.
   У электромобиля вспышек нет: поёт сам мотор, зубья редуктора и преобразователь */
(function (root) {
'use strict';
const V8 = [0,1,1,0,1,0,0,1], V8b = [0,1,0,0,1,0,1,1], ALT = n => Array.from({ length: n }, (_, i) => i&1);
/* bank — в какую трубу бьёт очередная вспышка; pipe — длины двух труб, м; hdr — длина коллектора, м;
   fc — срез глушителя без газа и под газом, Гц; body — резонансы кузова [частота, добротность, доля] */
const SPEC = [
  { name: 'V10', bank: ALT(10), idle: 1050, red: 8700, pipe: [1.15,1.27], hdr: .42, refl: .58, fc: [2300,9800], drive: 2.1, rasp: 1.75, cross: .10, jit: .06, body: [[310,1.2,.5],[1150,1.6,.55],[2700,1.8,.40]], turb: .85, intake: [420,1.5,.55], mech: .05, pop: .20, low: .75 },
  { name: 'Оппозитная шестёрка', bank: ALT(6), idle: 900, red: 8600, pipe: [1.45,1.62], hdr: .55, refl: .66, fc: [1900,7600], drive: 1.6, rasp: 1.55, cross: .22, jit: .07, body: [[235,1.6,.7],[640,2.2,.75],[1750,2,.45]], turb: .95, intake: [300,2.4,.95], mech: .11, pop: .07, low: .8 },
  { name: 'V8 с нагнетателем', bank: V8, idle: 720, red: 6400, pipe: [2.35,2.62], hdr: .75, refl: .70, fc: [1100,4300], drive: 2.3, rasp: .80, cross: .04, jit: .12, lope: .34, body: [[98,1.2,.9],[205,1.6,.8],[520,1.5,.5]], turb: .80, intake: [170,1.6,.5], mech: .05, pop: .16, low: 1.1, whine: .15 },
  { name: 'Турбочетвёрка', bank: [0,0,0,0], trim: [1,.86,1.1,.93], idle: 950, red: 7000, pipe: [1.95,1.95], hdr: .62, refl: .62, fc: [1300,5400], drive: 1.9, rasp: 1.25, cross: .5, jit: .09, body: [[150,1.6,.8],[430,2.4,.85],[1250,2,.4]], turb: 1.25, intake: [260,2,.6], mech: .09, pop: .52, low: .9, turbo: [.060,.32,5200], bov: 1 },
  { name: 'V8 с двумя турбинами', bank: V8b, idle: 620, red: 5600, pipe: [3.1,3.35], hdr: .9, refl: .64, fc: [620,2400], drive: 2.6, rasp: .42, cross: .30, jit: .10, lope: .10, body: [[78,1.1,.70],[150,1.3,.75],[340,1.3,.7]], turb: .70, intake: [120,1.4,.5], mech: .07, pop: .10, low: 1.3, turbo: [.020,.55,3600] },
  { name: 'Рядная шестёрка с турбинами', bank: [0,1,0,1,0,1], trim: [1,.95,1.04,1,.94,1.05], idle: 850, red: 8100, pipe: [1.75,1.75], hdr: .5, refl: .7, fc: [1600,6600], drive: 1.7, rasp: 1.45, cross: .42, jit: .06, body: [[185,1.6,.8],[560,2.8,1],[1450,2.6,.65]], turb: .90, intake: [340,1.8,.5], mech: .06, pop: .22, low: .85, turbo: [.050,.42,6000], bov: 2 },
  // трубы от левых и правых цилиндров разной длины: отсюда знакомое бубнение
  { name: 'Турбооппозит', bank: [0,0,1,1], trim: [1.1,.62,1.05,.55], idle: 780, red: 6900, pipe: [1.55,2.45], hdr: .8, refl: .68, fc: [1000,4100], drive: 2.3, rasp: .95, cross: .5, jit: .08, lope: .08, body: [[118,1.7,1],[285,2.4,.9],[860,2,.4]], turb: 1.0, intake: [210,2,.55], mech: .07, pop: .55, low: 1.05, turbo: [.045,.36,4400], bov: 2 },
  { name: 'W16 с четырьмя турбинами', bank: [0,1,1,0,1,0,0,1,1,0,0,1,0,1,1,0], idle: 700, red: 6700, pipe: [2.0,2.2], hdr: .6, refl: .60, fc: [1200,5200], drive: 2.0, rasp: .85, cross: .18, jit: .05, body: [[88,1.2,1],[330,1.5,.6],[2100,1.6,.30]], turb: 1.5, intake: [150,1.3,.8], mech: .04, pop: .12, low: 1.2, turbo: [.075,.62,2700], bov: 1 },
  { name: 'Электромотор', ev: 1, bank: [0], idle: 600, red: 17000, pipe: [1,1], hdr: .5, refl: .5, fc: [2000,8000], drive: 1, rasp: 1, cross: .5, jit: 0, body: [], turb: 0, intake: [300,1,0], mech: 0, pop: 0, low: 1 },
  { name: 'Турбодизель V8', bank: V8, trim: [1,.92,1.05,.96,1.03,.9,1.02,.97], idle: 620, red: 4300, pipe: [2.9,2.9], hdr: 1.0, refl: .52, fc: [650,2100], drive: 2.8, rasp: .35, cross: .5, jit: .05, body: [[92,1.6,.8],[260,1.8,.9],[1500,2.2,.5]], turb: .6, intake: [190,1.6,.4], mech: .42, pop: 0, low: 1.1, turbo: [.075,.55,6400] },
  { name: 'Атмосферный V8', bank: V8b, idle: 800, red: 8300, pipe: [1.7,1.95], hdr: .45, refl: .74, fc: [1500,6400], drive: 2.5, rasp: 1.35, cross: .08, jit: .07, body: [[140,1.4,.6],[460,1.7,.95],[1650,2.2,.7]], turb: .80, intake: [390,1.7,.7], mech: .05, pop: .42, low: .85 },
];
// громкость подобрана замером, чтобы ни одна машина не заглушала другую
const VOL = root.SV_VOL || [.53,.50,.56,.80,.55,.50,.68,.50,.78,.82,.50]; SPEC.forEach((s, i) => { s.vol = VOL[i]; });
const SND = 520, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* полосовой фильтр (TPT): точный и не разваливается, когда частоту меняют на ходу */
class Band { constructor(sr, f, q) { this.sr = sr; this.a = this.b = 0; this.set(f, q); } set(f, q) { const g = Math.tan(Math.PI*Math.min(f, this.sr*.45)/this.sr), k = 1/q; this.g = g; this.k = k; this.d = 1/(1+g*(g+k)); }
  run(x) { const v1 = (this.a+this.g*(x-this.b))*this.d, v2 = this.b+this.g*v1; this.a = 2*v1-this.a; this.b = 2*v2-this.b; this.lp = v2; return v1*this.k; } }
/* труба: волна доходит до открытого конца и возвращается с обратным знаком, теряя верх */
class Pipe { constructor(sr, len, r, damp) { this.n = Math.max(4, Math.round(2*len/SND*sr)); this.b = new Float32Array(this.n); this.i = 0; this.r = r; this.d = damp; this.z = 0; } run(x) { const o = this.b[this.i]; this.z += (o-this.z)*this.d; const y = x-this.r*this.z; this.b[this.i] = y; if (++this.i >= this.n) this.i = 0; return y; } }

class Engine {
  constructor(sr, car, seed) {
    const s = this.s = SPEC[car]||SPEC[0]; this.sr = sr; this.q = (seed||1)*7919+13|0; this.th = 0; this.n = s.bank.length; this.k = 0; this.trim = s.trim||s.bank.map(() => 1);
    this.rpm = s.idle; this.thr = 0; this.tr = s.idle; this.tt = 0; this.gain = 0; this.tg = 0; this.sp = 0; this.pt = 0; this.bv = 9; this.bs = 0; this.wh = 0; this.sc = 0; this.lo = 0; this.cr = [0,0]; this.nx = [0,0]; this.shift = 0;
    this.f1 = [0,0]; this.f2 = [0,0]; this.s1 = [0,0]; this.s2 = [0,0]; this.pipe = [0,1].map(i => new Pipe(sr, s.pipe[i], s.refl, .42)); this.hdr = [0,1].map(i => new Pipe(sr, s.hdr*(1+i*.07), .42, .7));
    this.m1 = [0,0]; this.m2 = [0,0]; this.h = [0,0]; this.hy = [0,0]; this.dc = [0,0]; this.dy = [0,0]; this.body = [0,1].map(() => s.body.map(b => new Band(sr, b[0], b[1]))); this.tb = [0,1].map(i => new Band(sr, 1300+i*170, .7)); this.ib = new Band(sr, s.intake[0], s.intake[1]); this.i1 = this.i2 = 0; this.mb = new Band(sr, 4300, .9); this.me = 0; this.bb = new Band(sr, 2600, 1.1); this.wn = 0; this.bad = 0;
  }
  rnd() { let t = this.q = (this.q+0x6D2B79F5)|0; t = Math.imul(t^(t>>>15), 1|t); t = (t+Math.imul(t^(t>>>7), 61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }
  /* rpm — доля оборотов 0..1 (0 — холостой ход, 1 — красная зона), thr — газ 0..1, gain — громкость */
  set(rpm, thr, gain, pitch, bad) { this.bad = bad||0; const s = this.s; this.tr = (s.idle+(s.red-s.idle)*clamp(rpm, -.05, 1.12))*(pitch||1); this.tt = clamp(thr, 0, 1.3); this.tg = gain; }
  cut() { this.shift = .07; }
  /* электромотор: свист статора и зубьев растёт со скоростью, под нагрузкой к нему добавляется низкий гул, без газа слышно возврат энергии */
  electric(L, R, len) {
    const s = this.s, sr = this.sr, dt = len/sr, w = 2*Math.PI/sr, P = this.ph || (this.ph = [0,0,0,0,0,0]); this.thr += (this.tt-this.thr)*(1-Math.exp(-dt/.05)); this.rpm += (this.tr-this.rpm)*(1-Math.exp(-dt/.05));
    const N = clamp((this.rpm-s.idle)/(s.red-s.idle), 0, 1.2), load = Math.min(1.25, this.thr), gk = 1-Math.exp(-1/(sr*.03)), regen = this.thr < .1 ? N*.55 : 0, f = 70+1080*N, amp = .10+.95*load*(.50+.50*N)+regen*.5, hum = .12+.42*load*(1-.45*N), hiss = .02+.10*N*N+.05*load; const F = [f, f*1.5, f*2.02, f*3.98, 52+96*N, 104+193*N];
    for (let i = 0; i < len; i++) { this.gain += (this.tg-this.gain)*gk; for (let k = 0; k < 6; k++) { P[k] += F[k]*w; if (P[k] > 6.283185307) P[k] -= 6.283185307; } const nz = this.rnd()*2-1, br = this.bad && (this.cr[0] > .02 || this.rnd() < this.bad*.0006) ? (this.cr[0] = this.cr[0] > .02 ? this.cr[0]*.9994 : 1) : 0;
      // лёгкое биение двух близких тонов, чтобы свист был живым
      this.wh += 5.3*w; if (this.wh > 6.283185307) this.wh -= 6.283185307; const v = 1+.12*Math.sin(this.wh), a = Math.sin(P[0]+.35*Math.sin(P[1])), b = Math.sin(P[1])*.42, c = Math.sin(P[2])*.34*v, d = Math.sin(P[3])*.13*(1-N*.5), h = Math.tanh((Math.sin(P[4])+.7*Math.sin(P[5]+.6*Math.sin(P[4])))*1.6)*hum;
      const air = this.ib.run(nz)*hiss*2, z = (a+c)*amp*(1-br*.8)+h+nz*br*.25, g = this.gain*s.vol; L[i] = Math.tanh(z+b*amp+d*amp+air)*g; R[i] = Math.tanh(z+b*amp*.7-d*amp+air)*g; }
  }
  render(L, R, len) {
    const s = this.s, sr = this.sr; if (this.tg < .0005 && this.gain < .0005) { this.gain = 0; for (let i = 0; i < len; i++) L[i] = R[i] = 0; return; }
    if (s.ev) return this.electric(L, R, len);
    // плавность: обороты догоняют цель, как маховик
    const dt = len/sr; if (this.shift > 0) this.shift -= dt; const thrT = this.shift > 0 ? 0 : this.tt; this.thr += (thrT-this.thr)*(1-Math.exp(-dt/(thrT > this.thr ? .035 : .022))); const r0 = this.rpm; this.wn += (this.rnd()-.5)*.0016-this.wn*.02; this.rpm += (this.tr*(1+this.wn*(this.thr < .1 ? 2.4 : 1))-this.rpm)*(1-Math.exp(-dt/.040)); const idle = this.rpm < s.idle*1.35 && this.thr < .1;
    const N = clamp((this.rpm-s.idle)/(s.red-s.idle), 0, 1.1), load = Math.min(1.25, this.thr), over = this.thr < .12 && N > .30;
    // турбина раскручивается не сразу; резкий сброс газа выпускает воздух
    if (s.turbo) { const g = load*(.25+.75*N), up = g > this.sp; this.sp += (g-this.sp)*(1-Math.exp(-dt/(up ? s.turbo[1] : .30))); if (s.bov && this.pt > .55 && this.thr < .25 && this.sp > .34 && this.bv > .5) { this.bv = 0; this.bs = this.sp; } if (this.thr > .55) this.pt = this.thr; else if (this.thr < .2) this.pt = 0; } this.bv += dt;
    const cyc = this.rpm/120, tau = (.0052+.00030*cyc)/cyc*sr, d = Math.exp(-1/Math.max(3, tau)), ds = Math.exp(-1/Math.max(12, tau*5.5)), fc = s.fc[0]+(s.fc[1]-s.fc[0])*(.12+.88*Math.min(1, load))*(.45+.55*N), mk = 1-Math.exp(-2*Math.PI*fc/sr), hp = Math.exp(-2*Math.PI*26/sr), rad = Math.exp(-2*Math.PI*620/sr);
    const base = idle ? .62 : .27+.73*Math.min(1.15, load), lvl = idle ? .80 : (.58+.42*Math.min(1, load))*(.74+.26*N), drive = s.drive*(.55+.75*load), crd = Math.exp(-1/(sr*.007)), med = Math.exp(-1/(sr*.0016)), popP = over ? s.pop*(.35+N) : 0, inA = s.intake[2]*(.05+.95*load*load), turb = s.turb*(.25+.75*load)*(.35+.65*N), gk = 1-Math.exp(-1/(sr*.03)), n = this.n;
    const twoPi = 2*Math.PI, wf = s.turbo ? (s.turbo[2]*(.30+.70*this.sp))*twoPi/sr : 0, wa = s.turbo ? s.turbo[0]*this.sp*this.sp : 0, sf = this.rpm/60*2.35*4*twoPi/sr, sa = s.whine ? s.whine*(.18+.82*load)*N : 0; let step = r0/120/sr; const st1 = (this.rpm-r0)/120/sr/len;
    for (let i = 0; i < len; i++) {
      this.gain += (this.tg-this.gain)*gk; step += st1; this.th += step; const in0 = this.nx[0], in1 = this.nx[1]; let x0 = in0, x1 = in1; this.nx[0] = this.nx[1] = 0; let hit = 0;
      // очередная вспышка: доля шага нужна, чтобы высота тона не дрожала
      const next = (this.k+1)/n; if (this.th >= next) { const f = clamp((this.th-next)/step, 0, 1), c = this.k, b = s.bank[c]; if (++this.k >= n) { this.k = 0; this.th -= 1; this.lo = s.lope ? (this.rnd()-.5)*2*s.lope*(1-N) : 0; }
        // битая машина троит: цилиндры пропускают вспышки
        let a = (this.bad && this.rnd() < this.bad*.22 ? .1 : 1)*base*this.trim[c]*(1+(this.rnd()-.5)*2*s.jit*(idle ? 2.2 : 1)+this.lo*(c < n/2 ? 1 : -.6)); if (popP && this.rnd() < popP) { const z = 1.4+this.rnd()*2.6; a += z*.55; this.cr[b] = Math.max(this.cr[b], z*.55); } if (this.shift > 0 && s.pop > .15 && this.rnd() < .7) { a += 1.6; this.cr[b] = .9; }
        // удар считается от скорости потока, поэтому на высоких оборотах вспышки сливаются в вой
        hit = a; if (b) { x1 += a*f; this.nx[1] += a*(1-f); } else { x0 += a*f; this.nx[0] += a*(1-f); } this.me = 1; }
      const nz = this.rnd()*2-1; let mixL = 0, mixR = 0;
      for (let b = 0; b < 2; b++) { const x = b ? x1 : x0; this.f1[b] = this.f1[b]*d+x; this.f2[b] = this.f2[b]*d+this.f1[b]*(1-d); this.s1[b] = this.s1[b]*ds+x; this.s2[b] = this.s2[b]*ds+this.s1[b]*(1-ds); const flow = this.f2[b]*2.7-this.s2[b]*2.7*(1-ds)/(1-d);
        this.cr[b] *= crd; const air = nz*(Math.abs(flow)*turb+this.cr[b]*.9); let p = this.pipe[b].run(this.hdr[b].run(flow+this.tb[b].run(air)*1.6)); p = Math.tanh(p*drive+.12)-.119; if (b) mixR = p; else mixL = p; }
      const c = s.cross, eL = mixL*(1-c)+mixR*c, eR = mixR*(1-c)+mixL*c; let oL = 0, oR = 0;
      for (let b = 0; b < 2; b++) { const e = b ? eR : eL; this.h[b] = this.h[b]*rad+e*(1-rad); const br = e-this.h[b]; this.m1[b] += (e-this.m1[b])*mk; this.m2[b] += (this.m1[b]-this.m2[b])*mk; let y = this.m2[b]*s.low+br*s.rasp*(.25+.75*Math.min(1, load))*(.4+.6*N); const B = this.body[b]; let z = 0; for (let j = 0; j < B.length; j++) z += B[j].run(y)*s.body[j][2]; y = y*.62+z; if (b) oR = y; else oL = y; }
      // впуск слышен под газом, клапаны и цепь — на холостых
      this.i1 = this.i1*d+hit*.8; this.i2 = this.i2*d+this.i1*(1-d); this.me *= med; let ctr = this.ib.run(this.i2*2.2+nz*.35*load)*inA+this.mb.run(nz*this.me)*s.mech*(1.15-.55*load);
      if (wa) { this.wh += wf; if (this.wh > twoPi) this.wh -= twoPi; ctr += (Math.sin(this.wh)+.35*nz*this.sp)*wa; }
      if (sa) { this.sc += sf; if (this.sc > twoPi*4) this.sc -= twoPi*4; ctr += (Math.sin(this.sc)+.55*Math.sin(this.sc*2)+.25*Math.sin(this.sc*3.25))*sa*.5; }
      if (this.bv < .7 && s.bov) { const t = this.bv+i/sr; let e; if (s.bov === 1) e = Math.exp(-t*7.5)*(1-Math.exp(-t*160)); else { const ph = (24-13*t)*t, fr = ph-Math.floor(ph); e = Math.exp(-fr*4.2)*(1-Math.exp(-fr*60))*Math.exp(-t*4.4); } if ((i&31) === 0) this.bb.set(s.bov === 1 ? 3600-2600*Math.min(1, t*2.2) : 1900-700*t, s.bov === 1 ? 1.0 : 1.5); ctr += this.bb.run(nz)*e*this.bs*.55; }
      const g = this.gain*s.vol; oL = (oL*lvl+ctr*.7); oR = (oR*lvl+ctr*.7); this.dy[0] = oL-this.dc[0]+hp*this.dy[0]; this.dc[0] = oL; this.dy[1] = oR-this.dc[1]+hp*this.dy[1]; this.dc[1] = oR;
      L[i] = (this.dy[0]*.82+this.dy[1]*.30)*g; R[i] = (this.dy[1]*.82+this.dy[0]*.30)*g;
    }
  }
}

/* шины, ветер и брызги своей машины. Визг — несколько узких дрожащих тонов из шума, на мокром он глохнет и шипит */
class Road {
  constructor(sr) { this.e = new Engine(sr, 0, 5); this.sr = sr; this.p = { v: 0, slip: 0, wet: 0, off: 0, gust: 0, on: 0 }; this.c = { ...this.p }; this.sq = [880,1130,1420,1990].map(f => ({ f, b: new Band(sr, f, 24) })); this.hiss = new Band(sr, 3400, .6); this.rum = new Band(sr, 95, .8); this.wind = new Band(sr, 520, .7); this.spray = new Band(sr, 5200, .8); this.gu = new Band(sr, 380, .8); this.w = [0,0,0,0]; this.t = 0; }
  render(L, R, len) { const c = this.c, p = this.p, k = 1-Math.exp(-len/this.sr/.05); for (const i in p) c[i] += (p[i]-c[i])*k; if (c.on < .002 && !p.on) { L.fill(0); R.fill(0); return; } this.t += len/this.sr;
    const s = clamp((c.slip-4)/11, 0, 1), dry = 1-.8*c.wet, sq = s*s*(3-2*s)*dry*(1-c.off)*clamp(c.v*4, 0, 1); for (let i = 0; i < 4; i++) { this.w[i] += ((this.e.rnd()-.5)*2-this.w[i])*.06; this.sq[i].b.set(this.sq[i].f*(1+.10*(c.v-.5)-.12*s+.05*this.w[i]+.02*Math.sin(this.t*(9+i*3.1))), 15+12*s); }
    this.wind.set(260+900*c.v, .7); this.rum.set(60+70*c.v+60*c.off, .8); const aW = c.v*c.v*.20, aR = (c.v*.16+c.off*c.v*1.1), aH = s*(.10+.28*c.wet)+c.off*c.v*.10, aS = c.wet*c.v*c.v*.12, aG = c.gust*.5;
    for (let i = 0; i < len; i++) { const n = this.e.rnd()*2-1, m = this.e.rnd()*2-1; let q = 0; if (sq > .002) for (let j = 0; j < 4; j++) q += this.sq[j].b.run(n)*(1-j*.2); q = Math.tanh(q*2.4)*sq*.34; const a = this.rum.run(m)*aR+this.hiss.run(n)*aH, w = this.wind.run(m)*aW+this.gu.run(n)*aG, z = this.spray.run(m)*aS; L[i] = (q+a+w*.9+z)*c.on; R[i] = (q+a+w*1.05+z*.9)*c.on; } }
}

if (typeof registerProcessor === 'function') registerProcessor('sv-engine', class extends AudioWorkletProcessor {
  constructor(o) { super(); const p = o.processorOptions||{}; this.v = p.road ? new Road(sampleRate) : new Engine(sampleRate, p.car|0, p.seed); this.next = -1; this.last = null;
    this.port.onmessage = m => { const d = m.data; if (d.car != null) this.next = d.car; else if (d.cut) this.v.cut(); else if (d.road) Object.assign(this.v.p, d.road); else { this.last = d; if (this.next < 0) this.v.set(d[0], d[1], d[2], d[3], d[4]); } }; }
  // машину меняем в тишине, чтобы не щёлкало
  process(_, out) { const o = out[0]; if (this.next >= 0) { this.v.tg = 0; if (this.v.gain < .003) { this.v = new Engine(sampleRate, this.next, 1+this.next); this.next = -1; const d = this.last; if (d) this.v.set(d[0], d[1], d[2], d[3], d[4]); } } this.v.render(o[0], o[1]||o[0], o[0].length); return true; }
});
if (typeof module === 'object') module.exports = { Engine, Road, SPEC };
})(typeof globalThis === 'object' ? globalThis : this);
