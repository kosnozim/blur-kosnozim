/* Семь ветров — звук. Всё синтезируется на лету, файлов нет. Мелодия своя, собирается по правилам. */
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
  eng = { o1, o2, o3, lp, g, wind: loop('bandpass', 700, .6), skid: loop('bandpass', 1500, 2.2), gust: loop('bandpass', 420, .8) }; next = A.currentTime+.1; setInterval(seq, 40);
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
  hurt: t => { hit(t,700,90,.4,.9,master,.8); note(43,t,.35,'square',.25,master,900); }, block: t => { note(79,t,.4,'sine',.4,master); note(72,t+.06,.5,'sine',.3,master); }, bump: t => hit(t,420,80,.16,.8,master,.9), beep: t => note(69,t,.18,'square',.3,master,2200), go: t => note(81,t,.6,'square',.36,master,3000), lap: t => [69,76,81].forEach((n,i) => note(n,t+i*.09,.3,'triangle',.4,master)), fin: t => [69,73,76,81,85,88].forEach((n,i) => note(n,t+i*.1,.6,'triangle',.4,master)), horn: t => { note(62,t,.4,'sawtooth',.25,master,1600); note(66,t,.4,'sawtooth',.25,master,1600); }, ui: t => note(72,t,.07,'triangle',.25,master), warn: t => { note(84,t,.08,'square',.2,master); note(84,t+.12,.08,'square',.2,master); }, land: t => hit(t,240,60,.22,.9,master,.8),
};
const VOICE = [[1,2.01,.5],[1,1.5,.5],[.62,1.24,.5],[1.18,2.4,.6],[.7,1.05,.5],[1.08,1.62,.5]]; // тембр мотора по машинам
SV.audio = {
  init, wake() { if (A) init(); }, sfx(n, v) { if (A && on && S[n] && A.state === 'running') S[n](A.currentTime+.005, v); }, mode(h) { hot = h; fin = false; }, last(v) { fin = v; },
  get on() { return on; }, toggle() { on = !on; if (A) master.gain.setTargetAtTime(on ? .8 : 0, A.currentTime, .05); return on; },
  engine(car, sp, thr, slip, boost, live) { if (!eng) return; const t = A.currentTime, k = SV.CARS[car], f = Math.min(1.25, sp/k.max), gear = Math.min(4, Math.floor(f*5)), r = (f*5-gear), rpm = live ? 48+(.34+r*.66)*92+gear*9+(boost ? 16 : 0) : 0, v = VOICE[car]; eng.o1.frequency.setTargetAtTime(rpm*v[0], t, .045); eng.o2.frequency.setTargetAtTime(rpm*v[0]*v[1], t, .045); eng.o3.frequency.setTargetAtTime(rpm*v[0]*v[2], t, .045); eng.lp.frequency.setTargetAtTime(320+thr*900+f*700, t, .06); eng.g.gain.setTargetAtTime(live ? .05+thr*.045 : 0, t, .08); eng.wind.g.gain.setTargetAtTime(live ? f*f*.11 : .012, t, .15); eng.wind.fl.frequency.setTargetAtTime(420+f*900, t, .2); eng.skid.g.gain.setTargetAtTime(live ? Math.min(.16, Math.max(0, slip-5)*.012) : 0, t, .05); eng.gust.g.gain.setTargetAtTime(live && boost ? .4 : 0, t, .08); },
};
})();
