/* Семь ветров — звук. Всё синтезируется на лету, файлов нет. Моторы считает js/engine-dsp.js в отдельном потоке. Мелодия своя, собирается по правилам. */
(function () {
'use strict';
const SV = window.SV; let A = null, on = true, master, mus, eng, nz, step = 0, next = 0, hot = false, fin = false;
const freq = n => 440*Math.pow(2, (n-69)/12);
function init() {
  // Safari на iPhone после звонка или блокировки ставит состояние interrupted, а не suspended
  if (A) { if (A.state !== 'running' && A.state !== 'closed') { const p = A.resume(); if (p && p.catch) p.catch(() => {}); } return; }
  try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const cmp = A.createDynamicsCompressor(); master = A.createGain(); master.gain.value = on ? .8 : 0; master.connect(cmp); cmp.connect(A.destination); mus = A.createGain(); mus.gain.value = .2; mus.connect(master);
  const buf = A.createBuffer(1, A.sampleRate*2, A.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1; nz = buf;
  const loop = (type, f, q) => { const s = A.createBufferSource(), fl = A.createBiquadFilter(), g = A.createGain(); s.buffer = buf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(master); s.start(); return { fl, g }; };
  const o1 = A.createOscillator(), o2 = A.createOscillator(), o3 = A.createOscillator(), lp = A.createBiquadFilter(), g = A.createGain(), g3 = A.createGain(); o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'triangle'; lp.type = 'lowpass'; lp.Q.value = 2; g.gain.value = 0; g3.gain.value = .8; o1.connect(lp); o2.connect(lp); o3.connect(g3).connect(lp); lp.connect(g).connect(master); o1.start(); o2.start(); o3.start();
  eng = { o1, o2, o3, lp, g, wind: loop('bandpass', 700, .6), skid: loop('bandpass', 1500, 2.2), gust: loop('bandpass', 420, .8) }; next = A.currentTime+.1; setInterval(seq, 40); motors();
}
function note(n, t, len, type, v, dst, cut) { const o = A.createOscillator(), g = A.createGain(), f = A.createBiquadFilter(); o.type = type; o.frequency.value = freq(n); f.type = 'lowpass'; f.frequency.setValueAtTime(cut||2400, t); f.frequency.exponentialRampToValueAtTime(300, t+len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t+.008); g.gain.exponentialRampToValueAtTime(.001, t+len); o.connect(f).connect(g).connect(dst||mus); o.start(t); o.stop(t+len+.05); }
function hit(t, f0, f1, len, v, dst, q, type) { const s = A.createBufferSource(), fl = A.createBiquadFilter(), g = A.createGain(); s.buffer = nz; fl.type = type||'bandpass'; fl.Q.value = q||1; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30,f1), t+len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+len); s.connect(fl).connect(g).connect(dst||master); s.start(t, Math.random()); s.stop(t+len+.05); }
function kick(t) { const o = A.createOscillator(), g = A.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t+.14); g.gain.setValueAtTime(.95, t); g.gain.exponentialRampToValueAtTime(.001, t+.22); o.connect(g).connect(mus); o.start(t); o.stop(t+.25); }
const ROOT = [45,45,41,43, 45,48,41,40], SC = [0,3,5,7,10,12,15,17]; // ля-минорная пентатоника
function seq() {
  if (!A || !on || A.state !== 'running') { if (A) next = Math.max(next, A.currentTime+.05); return; }
  if (next < A.currentTime-.5) next = A.currentTime+.05;
  const spb = 60/(hot ? fin ? 148 : 132 : 104)/4;
  while (next < A.currentTime+.16) {
    const b = step%16, bar = (step>>4)%8, r = ROOT[bar], h = (step*7+bar*5+((step>>5)*3))%8;
    if (hot) { if (b%4 === 0) kick(next); if (b%8 === 4) hit(next, 1900, 900, .14, .5, mus, .7); if (b%2) hit(next, 8200, 7000, .035, .2, mus, 1, 'highpass'); if ([0,3,6,8,11,14].includes(b)) note(r-12, next, .2, 'sawtooth', .5, mus, 620); }
    else if (b === 0) note(r-12, next, 1.5, 'triangle', .5, mus, 500);
    if (hot ? (b*5+bar)%8 < 5 : b%4 === 0 || b === 6) note(r+24+SC[h], next, hot ? .2 : .9, 'triangle', hot ? .34 : .28, mus, 3200);
    if (b === 0 && bar%2 === 0) for (const k of [0,7,12,15]) note(r+12+k, next, spb*28, 'sawtooth', .055, mus, 1100);
    next += spb*(b%2 ? .94 : 1.06); step++;
  }
}
const S = {
  pick: t => { note(76,t,.12,'triangle',.4,master); note(83,t+.07,.2,'triangle',.4,master); }, tail: t => { hit(t,300,2600,.7,.7,master,.8); note(57,t,.5,'sawtooth',.2,master); }, twister: t => { hit(t,200,900,1.1,.8,master,3); hit(t+.2,900,250,1,.5,master,4); }, hail: t => { for (let i = 0; i < 9; i++) hit(t+i*.07,4200,2400,.05,.4,master,3); }, storm: t => { for (let i = 0; i < 7; i++) hit(t+i*.09+Math.random()*.05,5200,1500,.09,.45,master,1.2); hit(t+.1,220,50,1.3,.9,master,.7); note(38,t,.9,'sawtooth',.14,master,700); }, flare: t => { note(64,t,.5,'sine',.35,master); note(71,t+.1,.6,'sine',.3,master); hit(t,2400,500,.4,.25,master,2); }, breeze: t => { [67,71,74,79].forEach((n,i) => note(n,t+i*.07,.5,'sine',.3,master)); hit(t,900,2600,.5,.18,master,.8); }, boom: t => { hit(t,900,40,1.2,1.1,master,.5,'lowpass'); hit(t,3000,300,.35,.5,master,.7); note(31,t,.8,'square',.3,master,400); }, calm: t => { [60,67,72].forEach((n,i) => note(n,t+i*.04,.7,'sine',.3,master)); }, squall: t => { hit(t,1600,120,.6,1,master,.7); }, 
  thunder: t => { hit(t,1800,200,.5,.35,master,.5); hit(t+.12,240,38,2.6,.8,master,.4,'lowpass'); hit(t+.7,150,34,2.2,.5,master,.4,'lowpass'); }, crack: t => { hit(t,1600,240,.32,.22,master,.6); for (let i = 0; i < 7; i++) hit(t+.22+Math.random()*.5,6200,3800,.03,.08,master,3); }, medal: (t, i) => { hit(t,500,40,.7,.9,master,.5,'lowpass'); (i ? i === 1 ? [57,64,69,73] : [52,59,64,68] : [57,64,69,73,76,81]).forEach((n, k) => { note(n,t+k*.055,1.3,'sawtooth',.2,master,3000); note(n+12,t+k*.055,.9,'triangle',.2,master); }); if (!i) hit(t+.25,900,2600,2.4,.3,master,.4); }, final: t => { [57,61,64,69,73,76,81].forEach((n, k) => note(n,t+k*.07,.7,'sawtooth',.24,master,3400)); hit(t,300,5200,.7,.4,master,.8); hit(t+.6,420,40,1.1,.9,master,.5,'lowpass'); }, near: t => { note(88,t,.16,'square',.16,master); note(93,t+.14,.3,'square',.16,master); }, whoosh: t => hit(t,260,1500,.8,.35,master,.7),
  hurt: t => { hit(t,700,90,.4,.9,master,.8); note(43,t,.35,'square',.25,master,900); }, block: t => { note(79,t,.4,'sine',.4,master); note(72,t+.06,.5,'sine',.3,master); }, bump: t => hit(t,420,80,.16,.8,master,.9), beep: t => note(69,t,.18,'square',.3,master,2200), go: t => note(81,t,.6,'square',.36,master,3000), lap: t => [69,76,81].forEach((n,i) => note(n,t+i*.09,.3,'triangle',.4,master)), fin: t => [69,73,76,81,85,88].forEach((n,i) => note(n,t+i*.1,.6,'triangle',.4,master)), horn: (t, car) => { for (const n of HORN[car|0]||HORN[0]) { note(n,t,.45,'sawtooth',.2,master,2600); note(n+.06,t,.45,'square',.09,master,1900); } }, ui: t => note(72,t,.07,'triangle',.25,master), mark: (t, k) => { note(88,t,.06,'square',.3,master,5200); note(95,t+.07,.2,'triangle',.6,master); if (k === 2) { note(100,t+.15,.34,'triangle',.6,master); hit(t,500,60,.3,.6,master,.7); } }, shut: t => { note(64,t,.12,'square',.22,master,1800); note(59,t+.09,.2,'square',.2,master,1500); }, warn: t => { note(84,t,.08,'square',.2,master); note(84,t+.12,.08,'square',.2,master); }, land: t => hit(t,240,60,.22,.9,master,.8),
};
const VOICE = [[1,2.01,.5],[1,1.5,.5],[.62,1.24,.5],[1.18,2.4,.6],[.7,1.05,.5],[1.08,1.62,.5],[.8,1.2,.5],[.9,1.8,.5],[2.6,3.9,1.3],[.55,1.1,.5],[.95,1.43,.5]]; // запасной простой мотор для старых браузеров

/* ---------- моторы: свой, три ближайших соперника, шины и ветер ---------- */
const OTHERS = 3, HORN = [[66,70],[64,68],[57,61,64],[69,73],[50,57,62],[62,67],[67,72],[58,62,67],[71,76],[45,52,57],[60,65,69]]; let M = null, demo = null;
function motors() {
  if (!A.audioWorklet || !window.AudioWorkletNode) return;
  A.audioWorklet.addModule('js/engine-dsp.js').then(() => {
    const node = o => new AudioWorkletNode(A, 'sv-engine', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: o }), bus = A.createGain(); bus.gain.value = 1; bus.connect(master);
    // отражения от домов и ограждений: короткий затухающий отклик
    const n = Math.round(A.sampleRate*.9), ir = A.createBuffer(2, n, A.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let z = 0; for (let i = 0; i < n; i++) { const t = i/A.sampleRate; z += ((Math.random()*2-1)-z)*(.55-.4*t/.9); d[i] = t < .012 ? 0 : z*Math.exp(-t*7.5)*.5; } for (const [t, a] of [[.019,.8],[.031,-.6],[.047,.5],[.068,-.35]]) d[Math.round((t+c*.0043)*A.sampleRate)] += a; }
    const cv = A.createConvolver(), wet = A.createGain(); cv.buffer = ir; wet.gain.value = .1; cv.connect(wet).connect(master);
    const own = node({ car: 0, seed: 3 }), og = A.createGain(); own.connect(og).connect(bus); og.connect(cv); const road = node({ road: true }); road.connect(bus);
    const vs = Array.from({ length: OTHERS }, (_, i) => { const w = node({ car: 0, seed: 11+i }), lp = A.createBiquadFilter(), pan = A.createStereoPanner ? A.createStereoPanner() : A.createGain(), g = A.createGain(); lp.type = 'lowpass'; lp.frequency.value = 6000; w.connect(lp).connect(pan).connect(g); g.connect(bus); g.connect(cv); return { w, lp, pan, e: null, car: 0, d: 0, off: 9 }; });
    M = { own, road, vs, wet, car: 0, gear: 0, last: 0 };
  }).catch(() => {}); // нет потока — остаётся простой мотор
}
const send = (n, a) => n.port.postMessage(a), frac = q => (q-.9)/6.7;
function drive(o) {
  const t = A.currentTime, me = o.me, live = o.live, dt = Math.min(.1, Math.max(.001, t-M.last)); M.last = t; eng.g.gain.value = 0; for (const k of ['wind','skid','gust']) eng[k].g.gain.value = 0;
  if (me && !demo) { if (me.car !== M.car) { M.car = me.car; send(M.own, { car: me.car }); }
    const q = SV.gauge.rev(me, o.rt), up = q.gear > M.gear; if (up && live && q.thr) send(M.own, { cut: 1 }); M.gear = q.gear; const hp = me.hp/SV.rules.maxHp(me); send(M.own, [frac(q.rpm), q.thr*(me.tail > 0 ? 1.25 : 1), live ? .56 : o.coast ? .34 : 0, 1, hp < .35 ? 1-hp/.35 : 0]); }
  const sp = me ? Math.hypot(me.vx, me.vz)/66 : 0, slip = me && !me.air ? Math.abs(me.vx*Math.cos(me.h)-me.vz*Math.sin(me.h)) : 0; send(M.road, { road: { v: live || o.coast ? sp : 0, slip: live ? slip : 0, wet: o.wet, off: live && Math.abs(me.d) > o.W ? 1 : 0, gust: live && me.tail > 0 ? 1 : 0, on: live ? .75 : o.coast ? .4 : 0 } });
  // соперники: кто ближе к камере, тот и слышен; тон плывёт, когда машина проносится мимо
  const c = o.cam, near = !o.run ? [] : o.ents.filter(e => e !== me && !(e.wreck > 0)).map(e => ({ e, d: Math.hypot(e.x-c.position.x, e.z-c.position.z) })).filter(q => q.d < 95).sort((a, b) => a.d-b.d), keep = near.slice(0, OTHERS+1).map(q => q.e), take = near.slice(0, OTHERS).map(q => q.e).filter(e => !M.vs.some(v => v.e === e)), m = c.matrixWorld.elements;
  for (const v of M.vs) { if (v.e && !keep.includes(v.e)) { v.e = null; v.off = 0; send(v.w, [0,0,0,1]); } v.off += dt; if (!v.e && v.off > .15 && take.length) { v.e = take.shift(); v.d = 0; v.vr = 0; if (v.car !== v.e.car) { v.car = v.e.car; send(v.w, { car: v.car }); } }
    if (!v.e) continue; const e = v.e, dx = e.x-c.position.x, dy = (e.y||0)+.6-c.position.y, dz = e.z-c.position.z, D = Math.hypot(dx, dy, dz), vr = v.d ? Math.max(-60, Math.min(60, (D-v.d)/dt)) : 0; v.d = D; v.vr += (vr-v.vr)*Math.min(1, dt*9);
    const side = (dx*m[0]+dy*m[1]+dz*m[2])/(D+3), q = SV.gauge.rev(e, o.rt), thr = e.ctl && e.kind !== 'net' ? q.thr : o.rt < 0 ? 0 : 1; send(v.w, [frac(q.rpm), thr, .62/(1+Math.pow(D/9, 1.4)), Math.max(.82, Math.min(1.22, 343/(343+v.vr)))]); if (v.pan.pan) v.pan.pan.setTargetAtTime(side*.85, t, .04); v.lp.frequency.setTargetAtTime(700+13000*Math.exp(-D/38), t, .06); }
  M.wet.gain.setTargetAtTime(o.echo, t, .08);
}
/* перегазовка в гараже: слышно, что за мотор выбран */
function rev(car) {
  if (!A || !M || !on) return; clearTimeout(demo); M.car = car; send(M.own, { car }); const say = [[60,[.02,.2,.5]],[380,[.62,1,.62]],[760,[.05,0,.55]],[1150,[.86,1,.66]],[1700,[.04,0,.55]],[2900,[0,0,0]]]; let i = 0;
  const step = () => { send(M.own, [...say[i][1], 1, 0]); if (++i < say.length) demo = setTimeout(step, say[i][0]-say[i-1][0]); else demo = null; }; demo = setTimeout(step, say[0][0]);
}
SV.audio = {
  init, rev, wake() { if (A) init(); }, sfx(n, v) { if (A && on && S[n] && A.state === 'running') S[n](A.currentTime+.005, v); }, mode(h) { hot = h; fin = false; if (h && demo) { clearTimeout(demo); demo = null; } }, last(v) { fin = v; },
  get on() { return on; }, get worklet() { return !!M; }, get rivals() { return M ? M.vs.filter(v => v.e).length : 0; }, toggle() { on = !on; if (A) master.gain.setTargetAtTime(on ? .8 : 0, A.currentTime, .05); return on; },
  engine(o) { if (!eng) return; if (M) return drive(o); const me = o.me; if (!me) return; const live = o.live, sp = Math.hypot(me.vx, me.vz), thr = me.ctl.thr||0, slip = live ? Math.abs(me.vx*Math.cos(me.h)-me.vz*Math.sin(me.h)) : 0, boost = me.tail > 0, car = me.car;
    const t = A.currentTime, k = SV.CARS[car], f = Math.min(1.25, sp/k.max), gear = Math.min(4, Math.floor(f*5)), r = (f*5-gear), rpm = live ? 48+(.34+r*.66)*92+gear*9+(boost ? 16 : 0) : 0, v = VOICE[car]; eng.o1.frequency.setTargetAtTime(rpm*v[0], t, .045); eng.o2.frequency.setTargetAtTime(rpm*v[0]*v[1], t, .045); eng.o3.frequency.setTargetAtTime(rpm*v[0]*v[2], t, .045); eng.lp.frequency.setTargetAtTime(320+thr*900+f*700, t, .06); eng.g.gain.setTargetAtTime(live ? .05+thr*.045 : 0, t, .08); eng.wind.g.gain.setTargetAtTime(live ? f*f*.11 : .012, t, .15); eng.wind.fl.frequency.setTargetAtTime(420+f*900, t, .2); eng.skid.g.gain.setTargetAtTime(live ? Math.min(.16, Math.max(0, slip-5)*.012) : 0, t, .05); eng.gust.g.gain.setTargetAtTime(live && boost ? .4 : 0, t, .08); },
};
})();
