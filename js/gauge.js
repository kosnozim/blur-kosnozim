/* Семь ветров — приборы: стрелочные спидометр и тахометр, как в настоящей машине */
(function () {
'use strict';
const SV = window.SV, { clamp, lerp } = SV, W = 430, H = 270, A0 = Math.PI*.75, SW = Math.PI*1.5, TAU = Math.PI*2, NUM = '"Sofia Sans Extra Condensed",sans-serif', TXT = '"Golos Text",sans-serif';
const SP = { x: 294, y: 136, r: 126, max: 340 }, TA = { x: 90, y: 172, r: 86, max: 9 };
// у каждой машины свой цвет стрелок и подсветки
const LOOK = { strizh: ['#ff4a1c','#fff2dc'], poloz: ['#ff2b2b','#f4f6fa'], buran: ['#ff7a18','#ffe3b8'], lis: ['#ff2438','#eaf2ff'], vepr: ['#ffb020','#f1f6ea'], krechet: ['#ff3322','#dcecff'], rys: ['#ff9d2e','#fff0d0'], berkut: ['#e9edf2','#bcd4ff'], sapsan: ['#37d6ff','#e6fbff'], zubr: ['#ff8a1f','#ffe9c9'], bars: ['#ff3b2b','#eef0f4'] };
let cv, x, k = 0, key = '', back, glass, L = LOOK.lis; const S = SV.gauge = {}, st = { v: 0, vv: 0, r: 0, rv: 0, hp: 1, t: 0, on: 0, gear: 0, sh: 0 };
const layer = f => { const c = document.createElement('canvas'); c.width = Math.round(W*k); c.height = Math.round(H*k); const g = c.getContext('2d'); g.scale(k, k); f(g); return c; };
const disc = (g, r, f) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = f; g.fill(); }, ring = (g, r, w, s) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = w; g.strokeStyle = s; g.stroke(); };
const lin = (g, r, a) => { const q = g.createLinearGradient(-r*.7, -r, r*.7, r); a.forEach(([p, c]) => q.addColorStop(p, c)); return q; };

/* корпус и циферблат: рисуются один раз */
function dial(g, D) {
  const R = D.r; g.save(); g.translate(D.x, D.y);
  g.shadowColor = '#000c'; g.shadowBlur = 18; g.shadowOffsetY = 5; disc(g, R, '#08090b'); g.shadowColor = 'transparent';
  // хромовый ободок: два скоса с разным наклоном света
  ring(g, R-2.5, 5, lin(g, R, [[0,'#f6f8fb'],[.22,'#8b929b'],[.45,'#24272c'],[.62,'#5d646d'],[.8,'#d5dae0'],[1,'#4b5159']])); ring(g, R-6.5, 3, lin(g, R, [[0,'#0c0d10'],[.4,'#3a3f46'],[.7,'#a9b0b8'],[1,'#eef1f5']])); ring(g, R-9.5, 4, '#050607');
  // матовая шкала с круговой шлифовкой
  const f = g.createRadialGradient(0, -R*.25, R*.1, 0, 0, R); f.addColorStop(0, '#23262c'); f.addColorStop(.62, '#13151a'); f.addColorStop(1, '#090a0d'); disc(g, R-11, f);
  if (g.createConicGradient) { const c = g.createConicGradient(.6, 0, 0); for (let i = 0; i <= 8; i++) c.addColorStop(i/8, i%2 ? '#ffffff14' : '#ffffff00'); disc(g, R-11, c); }
  for (let r = R*.3; r < R-12; r += 1.6) ring(g, r, .5, (r*10|0)%3 ? '#ffffff07' : '#0000001f');
  // утопленный внутренний круг
  const I = R > 100 ? .52 : .43; ring(g, R*I, 1.4, lin(g, R*.5, [[0,'#000'],[1,'#ffffff30']])); disc(g, R*I-.6, '#0b0c0fb0');
  g.restore();
}
function ticks(g, D, big, small, lab, red, fs) {
  const R = D.r-15; g.save(); g.translate(D.x, D.y); g.lineCap = 'butt'; const an = v => A0+v/D.max*SW;
  g.beginPath(); g.arc(0, 0, R-1, an(red), an(D.max)); g.lineWidth = 4; g.strokeStyle = '#d3161c'; g.stroke();
  for (let v = 0; v <= D.max+1e-6; v += small) { const a = an(v), b = Math.abs(v/big-Math.round(v/big)) < 1e-6, hot = v >= red-1e-6; g.save(); g.rotate(a); g.fillStyle = hot ? '#ff4a44' : L[1]; g.shadowColor = hot ? '#ff2a22' : L[1]; g.shadowBlur = b ? 5 : 2; g.fillRect(R-(b ? 12 : 6.5), b ? -1.25 : -.6, b ? 12 : 6.5, b ? 2.5 : 1.2); g.restore(); }
  g.font = `600 ${fs}px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let v = 0; v <= D.max+1e-6; v += lab) { const a = an(v), q = R-13-fs*.56; g.fillStyle = v >= red ? '#ff6a62' : L[1]; g.shadowColor = g.fillStyle; g.shadowBlur = 7; g.fillText(String(v), Math.cos(a)*q, Math.sin(a)*q+1); }
  g.restore();
}
function build() {
  back = layer(g => { dial(g, TA); ticks(g, TA, 1, .5, 1, 7.5, 19); dial(g, SP); ticks(g, SP, 20, 10, 40, 281, 23);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#aab3bd'; g.font = `500 10.5px ${TXT}`; g.fillText('об/мин ×1000', TA.x, TA.y+TA.r*.66); g.font = `500 11px ${TXT}`; g.fillText('км/ч', SP.x, SP.y+35); });
  // стекло: блик сверху и отсвет снизу
  glass = layer(g => { for (const D of [TA, SP]) { const R = D.r-11; g.save(); g.translate(D.x, D.y); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip(); const q = g.createLinearGradient(0, -R, 0, R*.1); q.addColorStop(0, '#ffffff2e'); q.addColorStop(1, '#ffffff03'); g.beginPath(); g.ellipse(-R*.12, -R*.62, R*1.02, R*.62, -.28, 0, TAU); g.fillStyle = q; g.fill(); const e = g.createRadialGradient(0, 0, R*.86, 0, 0, R); e.addColorStop(0, '#0000'); e.addColorStop(1, '#000a'); disc(g, R, e); g.restore(); } });
}
function needle(D, v, len, tail) {
  const a = A0+clamp(v/D.max, -.012, 1.02)*SW, R = D.r; x.save(); x.translate(D.x, D.y); const shape = () => { x.beginPath(); x.moveTo(-tail, -3.4); x.lineTo(len*.9, -1.15); x.lineTo(len, 0); x.lineTo(len*.9, 1.15); x.lineTo(-tail, 3.4); x.closePath(); };
  x.save(); x.translate(2.5, 4.5); x.rotate(a); shape(); x.fillStyle = '#0009'; x.fill(); x.restore();
  x.save(); x.rotate(a); x.shadowColor = L[0]; x.shadowBlur = 11*k; shape(); x.fillStyle = L[0]; x.fill(); x.shadowBlur = 0; x.beginPath(); x.moveTo(0, -.7); x.lineTo(len*.94, 0); x.lineTo(0, .7); x.fillStyle = '#fff9'; x.fill(); x.restore();
  // ступица
  const h = R*.135; x.shadowColor = '#000b'; x.shadowBlur = 8*k; x.shadowOffsetY = 3*k; disc(x, h, '#0b0c0e'); x.shadowColor = 'transparent'; x.shadowOffsetY = 0; ring(x, h-.8, 1.6, lin(x, h, [[0,'#e9edf2'],[.5,'#3b4047'],[1,'#a8afb7']])); const q = x.createRadialGradient(-h*.35, -h*.45, 0, 0, 0, h); q.addColorStop(0, '#565c65'); q.addColorStop(.5, '#1c1f24'); q.addColorStop(1, '#0a0b0d'); disc(x, h-1.6, q); x.restore();
}
// контрольные лампы: двигатель, щит, ускорение, разряд
const LAMP = [g => { g.moveTo(-7,-2); g.lineTo(-7,5); g.moveTo(-7,1.5); g.lineTo(-4,1.5); g.lineTo(-4,-3); g.lineTo(3,-3); g.lineTo(5.5,-.5); g.lineTo(7.5,-.5); g.lineTo(7.5,5); g.lineTo(5,5); g.lineTo(3.5,6.5); g.lineTo(-2,6.5); g.lineTo(-4,4.5); g.lineTo(-4,1.5); g.moveTo(-2.5,-6); g.lineTo(2.5,-6); g.moveTo(0,-6); g.lineTo(0,-3); },
  g => { g.moveTo(0,-7); g.lineTo(6,-4.5); g.lineTo(5.4,2); g.quadraticCurveTo(4,5.6,0,7.5); g.quadraticCurveTo(-4,5.6,-5.4,2); g.lineTo(-6,-4.5); g.closePath(); },
  g => { g.moveTo(-6,5); g.lineTo(0,-1); g.lineTo(6,5); g.moveTo(-6,0); g.lineTo(0,-6); g.lineTo(6,0); }, g => { g.moveTo(2.5,-7.5); g.lineTo(-4,1); g.lineTo(0,1); g.lineTo(-2.5,7.5); g.lineTo(4.5,-1.5); g.lineTo(.5,-1.5); g.closePath(); }];
const lamp = (i, on, col, X, Y) => { x.save(); x.translate(X, Y); x.lineWidth = 1.5; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = on ? col : '#ffffff17'; if (on) { x.shadowColor = col; x.shadowBlur = 10*k; } x.beginPath(); LAMP[i](x); x.stroke(); x.restore(); };

/* обороты по скорости и передаче: их же слышно в моторе (js/audio.js). 0.9 — холостой ход, 7.6 — пора переключать */
S.rev = (e, rt) => {
  const c = SV.CARS[e.car], sp = Math.hypot(e.vx, e.vz), f = Math.min(1.25, sp/c.max), g = e.gear = e.kind === 'net' ? SV.gear(e, f) : e.gear||0, thr = e.ctl && !(e.wreck > 0) ? e.ctl.thr||0 : 0; let rpm;
  if (e.wreck > 0) rpm = 0; else if (c.one) rpm = Math.min(8.8, .9+f*7+(e.tail > 0 ? .6 : 0)); else if (rt < 0 || sp < 1.5) rpm = .9+thr*(5.4+Math.sin(rt*31)*.5); else rpm = Math.min(8.8, Math.max(1.1, SV.revs(g, f)*7.7+(g || thr < .5 ? 0 : 1.6*Math.max(0, 1-f/.12))+(e.tail > 0 ? .7 : 0)+(e.air ? .8 : 0)));   // на первой колёса и сцепление проскальзывают
  return { rpm, gear: g, thr, f };
};
S.reset = () => { Object.assign(st, { v: 0, vv: 0, r: 0, rv: 0, t: 0, gear: 0, sh: 0 }); };
S.draw = (dt, e, hp, rt) => {
  if (!cv) { cv = document.getElementById('gz'); x = cv.getContext('2d'); }
  const c = SV.CARS[e.car]; st.t -= dt; if (st.t <= 0 || !back) { st.t = .5; const w = cv.getBoundingClientRect().width; if (!w) return; const q = Math.min(4, Math.max(1, Math.round(w/W*(devicePixelRatio||1)*4)/4)), id = q+c.key+document.fonts.status; if (id !== key) { key = id; k = q; L = LOOK[c.key]||LOOK.lis; cv.width = Math.round(W*k); cv.height = Math.round(H*k); build(); } }
  const sp = Math.hypot(e.vx, e.vz), vf = e.vx*Math.sin(e.h)+e.vz*Math.cos(e.h), q = S.rev(e, rt), g = q.gear; let rpm = q.rpm;
  if (g !== st.gear) { st.sh = g > st.gear ? .09 : 0; st.gear = g; } st.sh -= dt; if (st.sh > 0) rpm -= 1.2;
  let kmh = sp*3.6; const hot = rt > -1.6 && rt < -.5; if (hot) { const u = Math.sin((rt+1.6)/1.1*Math.PI); kmh = Math.max(kmh, u*SP.max); rpm = Math.max(rpm, u*TA.max); } // проверка приборов при включении
  // стрелка на пружине: чуть отстаёт и вздрагивает, как живая
  for (let h = Math.min(dt, .5); h > 1e-5; h -= .012) { const d = Math.min(h, .012); st.vv += ((kmh-st.v)*420-st.vv*36)*d; st.v += st.vv*d; st.rv += ((rpm-st.r)*620-st.rv*38)*d; st.r += st.rv*d; } st.hp = lerp(st.hp, hp, 1-Math.exp(-dt*9));
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(back, 0, 0); x.setTransform(k, 0, 0, k, 0, 0); x.textAlign = 'center'; x.textBaseline = 'middle';
  const blink = performance.now()%700 < 420; x.shadowBlur = 0;
  // передача в тахометре и точная скорость в спидометре
  x.fillStyle = L[1]; x.font = `600 40px ${NUM}`; x.fillText(vf < -1 ? 'R' : rt < 0 ? 'N' : c.one ? 'D' : String(g+1), TA.x, TA.y+TA.r*.36);
  x.font = `600 38px ${NUM}`; x.fillText(String(Math.round(sp*3.6)), SP.x, SP.y+57);
  // прочность в нижнем разрыве шкалы, как указатель топлива
  x.save(); x.translate(SP.x, SP.y); const low = st.hp < .35, N = 12, a0 = Math.PI*.69, a1 = Math.PI*.31; for (let i = 0; i < N; i++) { const p = lerp(a0, a1, (i+.12)/N), q = lerp(a0, a1, (i+.88)/N), on = st.hp*N > i+.35; x.beginPath(); x.arc(0, 0, SP.r-21, p, q, true); x.lineWidth = 7; x.strokeStyle = on ? low ? (blink ? '#ff3b30' : '#8d1c17') : st.hp < .6 ? '#ffb53d' : '#5fe0a5' : '#ffffff1c'; x.stroke(); } x.fillStyle = low ? '#ff8a80' : '#aab3bd'; x.font = `500 10.5px ${TXT}`; x.fillText('Прочность '+Math.ceil(hp*100), 0, SP.r*.655); x.restore();
  lamp(0, low && blink, '#ffab1f', SP.x-36, SP.y-36); lamp(2, e.tail > 0, '#5ad1ff', SP.x-12, SP.y-42); lamp(1, e.calm > 0, '#7ef0c0', SP.x+12, SP.y-42); lamp(3, e.zap > 0, '#c79bff', SP.x+36, SP.y-36);
  needle(TA, st.r, TA.r-24, 15); needle(SP, st.v, SP.r-27, 22); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(glass, 0, 0);
};
})();
