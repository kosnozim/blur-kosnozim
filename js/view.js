/* Семь ветров — картинка и табло: камера, подписи над машинами, приборы, лента, карта */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, S = SV.game, R = SV.rules, W = SV.WINDS, X = SV.show, { clamp, lerp, angDiff } = SV, $ = id => document.getElementById(id), now = () => SV.now();
const V = SV.view = {}, cam = new T.PerspectiveCamera(62, 1, .3, 1700), canvas = $('gl'); let fx = null, pr = 1;
const camS = V.cam = { p: new T.Vector3(0,5,-10), h: 0, fov: 62, shake: 0, orb: .6, snap: true, back: 0, view: 0 };
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
const hex = k => SV.COLORS[k][1], fmt = V.fmt = ms => { const s = Math.max(0, ms)/1000, m = Math.floor(s/60); return m+':'+(Math.floor((s-m*60)*100)/100).toFixed(2).padStart(5, '0').replace('.', ','); }, sec = v => v.toFixed(1).replace('.', ',');

/* ---------- запуск и размер ---------- */
V.init = () => { G.init(canvas, cam); recall(); V.size(); };
// эффекты создаём после загрузки текстур: дыму нужна своя
V.ready = () => { fx = V.fx = new SV.FX(G.scene); X.init(fx); V.fresh = 2; SV.replay.init(); };
let wide = 0, high = 0;
/* зеркало заднего вида: рамка и место заданы в стилях (#mir), картинку в неё рисует G.frame */
const rear = V.rear = { k: 0, on: false, was: [], before() { const t = now(); this.was = S.ents.filter(c => c.mesh).map(c => [c.mesh, c.mesh.visible]); for (const c of S.ents) if (c.mesh) c.mesh.visible = c !== S.me && !c.out && (!(c.ghost || c.inv > t) || Math.sin(t*26) > -.55); const b = fx.bub.get(S.me.id); if (b) { this.was.push([b, b.visible]); b.visible = false; } }, after() { for (const [m, v] of this.was) m.visible = v; } };
rear.place = () => { const e = $('mir'), b = e.getBoundingClientRect(), d = e.clientLeft; G.rearBox({ x: b.left+d, y: b.top+d, w: Math.max(8, b.width-d*2), h: Math.max(4, b.height-d*2), r: Math.max(0, parseFloat(getComputedStyle(e).borderTopLeftRadius)-d) }, wide, high, pr); rear.box = b; };
rear.update = (dt, on) => { const e = S.me; if (on !== rear.on) { rear.on = on; if (on) { document.body.dataset.mir = '1'; rear.place(); } else delete document.body.dataset.mir; } const k = clamp(rear.k+(on ? dt : -dt)*5, 0, 1); if (k !== rear.k) $('mir').style.opacity = rear.k = k; if (k && e && e.mesh) { const c = G.rv.cam, p = e.mesh.userData.gp||0, sx = Math.sin(e.h), sz = Math.cos(e.h); c.position.set(e.x+sx*1.2, e.y+1.55-Math.sin(p)*1.2, e.z+sz*1.2); c.up.set(0, 1, 0); c.lookAt(c.position.x-sx*Math.cos(p), c.position.y+Math.sin(p)-.06, c.position.z-sz*Math.cos(p)); c.updateMatrixWorld(); } };
V.size = () => { const w = canvas.clientWidth||innerWidth, h = canvas.clientHeight||innerHeight; wide = w; high = h; pr = G.fit(w, h); G.size(w, h, pr); rear.place(); cam.aspect = w/h; const menu = !$('menu').hidden;
  if (menu && w > 860) cam.setViewOffset(w, h, -200, 0, w, h); else if (menu) cam.setViewOffset(w, h, 0, h*.26, w, h); else if (w < h && S.phase === 'race') cam.setViewOffset(w, h, 0, h*.09, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); };
addEventListener('resize', () => V.size()); addEventListener('orientationchange', () => setTimeout(V.size, 250)); if (window.visualViewport) visualViewport.addEventListener('resize', () => V.size());
/* Подбор под компьютер. Раз в полсекунды смотрим, успевает ли картинка. Не успевает видеоядро: берём столько точек, сколько оно потянет. Не успевает процессор: реже рисуем зеркало,
   отражения и дальние тени. Есть запас: картинка снова становится чётче, но не выше того, на чём уже споткнулись. Что подошло этому компьютеру, помним три дня */
let slow = 0, frames = 0, sum = 0, ease = 0, calm = 0, roof = 9, jam = 0; const KEEP = 'sv.ease2', Q = G.Q;
const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify([G.tier, ease, Date.now(), +G.mp.toFixed(3)])); } catch (e) { /* хранилище закрыто */ } };
const step = () => { while (ease < 6) if (G.ease(++ease)) return true; return false; };
function recall() { try { const q = JSON.parse(localStorage.getItem(KEEP)); if (q && q[0] === G.tier && Date.now()-q[2] < 2592e5) { for (let i = Math.min(6, q[1]|0); i > 0; i--) G.ease(++ease); G.mp = clamp(+q[3]||Q.p0, Q.pm, Q.px); } } catch (e) { /* хранилище закрыто */ } }
V.adapt = raw => { if (raw > .4) { if (++jam < 3) return; raw = .4; } else jam = 0; frames++; sum += raw; if (raw > .0205) slow++; if (frames < 24 || (sum < .5 && frames < 90)) return; const avg = sum/frames*1000, g = G.ms, bad = slow > frames*.5; frames = slow = sum = 0; let to = 0;
  if (bad) { calm = 0; if (g && g < 10) { if (!step()) return; } else { const more = step(); if (g || !more || avg > 34) to = clamp(12.5/(g||avg*.8), .55, .9); } if (to) { if (G.mp <= Q.pm*1.02 && G.tier === 1 && avg > 30) try { localStorage.setItem('sv.low', Date.now()+2592e5*5); } catch (e) { /* хранилище закрыто */ } roof = Math.min(roof, G.mp*.97); G.mp = Math.max(Q.pm, Math.min(G.mp, wide*high*pr*pr/1e6)*to); } }
  else if (g && g < 8 && avg < 17.6 && G.mp < Math.min(Q.px, roof) && pr < Math.min(devicePixelRatio||1, Q.pr) && ++calm > 3) { calm = 0; to = 1; G.mp = Math.min(Q.px, roof, G.mp*1.18); } else if (!g || g >= 8) calm = 0;
  if (bad || to) { if (to) V.size(); G.clear(); keep(); } };
V.adaptReset = () => { slow = frames = sum = ease = calm = jam = 0; roof = 9; V.size(); };
V.track = (i, a) => { a = a || { tm: 0, ss: 0 }; const key = i+'|'+a.tm+'|'+a.ss; if (S.tk && S.tk.idx === i && V.atmKey === key) return; V.atmKey = key; if (S.w) { G.scene.remove(S.w.group); S.w.dispose(); } if (!S.tk || S.tk.idx !== i) { S.tk = new SV.Track(SV.TRACKS[i]); S.tk.idx = i; for (const k of S.tk.kites) k.kind = SV.kiteKind(k, i); }
  S.w = SV.buildWorld(S.tk, SV.TIMES[a.tm][0], SV.SEASONS[a.ss][0]); X.track(S.tk, S.w); SV.names.place(S.tk.L|0); G.scene.add(S.w.group); mapBase(); V.fresh = Math.max(1, V.fresh||0); };

/* ---------- машины и подписи ---------- */
V.addCar = e => { e.mesh = SV.makeCar(e.car, hex(e.col), e.lk, e.col); G.scene.add(e.mesh); if (e.kind === 'me' || e.show) return; const d = e.tag = el('div', 'tag'); d.append(el('b'), el('span', '', e.name), el('i')); d.lastChild.append(el('u')); d.style.setProperty('--c', hex(e.col)); d.style.opacity = 0; $('tags').append(d); };
V.ghost = (m, on) => { if (on) { G.scene.add(m); V.fresh = Math.max(1, V.fresh||0); } else { G.scene.remove(m); SV.freeCar(m); } };
V.delCar = e => { e.say = null; if (e.mesh) { G.scene.remove(e.mesh); SV.freeCar(e.mesh); e.mesh = null; } if (e.tag) { e.tag.remove(); e.tag = null; } if (fx) fx.bubble(e.id, false, 0, -99, 0, 0); };
const KEY = G.C('#ffe6cc'), RIM = G.C('#9fc4ff'), v3 = new T.Vector3(), look = new T.Vector3(), boxes = [];
/* Подписи не накладываются: ближние занимают место первыми, дальние сдвигаются вверх, а если места нет, скрываются */
function tags(dt) {
  const on = S.phase === 'race', far = document.body.classList.contains('touch') ? 45 : 125, L = []; for (const e of S.ents) if (e.tag) { v3.set(e.x, e.y+1.95, e.z); const d = v3.distanceTo(cam.position); v3.project(cam); const ok = on && !e.gone && !e.out && v3.z < 1 && d < far && Math.abs(v3.x) < 1.02 && Math.abs(v3.y) < 1.1 && e !== target(); if (ok) L.push({ e, d, x: (v3.x+1)/2*wide, y: (1-v3.y)/2*high }); else if (e.tv) { e.tag.style.opacity = 0; e.tv = 0; } }
  L.sort((a, b) => a.d-b.d); boxes.length = 0; if (rear.on) { const b = rear.box; boxes.push({ x: b.left+b.width/2, y: b.top+b.height/2, w: b.width, h: b.height }); }
  for (const q of L) { const e = q.e, k = clamp(1.12-q.d/150, .56, 1); if (!e.tw) { e.tw = e.tag.offsetWidth; e.th = e.tag.offsetHeight; } const w = e.tw*k+8, h = e.th*k+4; let y = q.y, ok = false; for (let i = 0; i < 4 && !ok; i++) { ok = !boxes.some(b => Math.abs(b.x-q.x) < (b.w+w)/2 && Math.abs(b.y-(y-h/2)) < (b.h+h)/2); if (!ok) y -= h*.6; }
    const a = ok && y > 12 ? clamp((far-q.d)/(far > 99 ? 28 : 10), 0, 1) : 0; if (ok) boxes.push({ x: q.x, y: y-h/2, w, h }); const up = q.y-y; e.tu = e.tv ? lerp(e.tu||0, up, 1-Math.exp(-dt*12)) : up; e.ta2 = ok ? lerp(e.ta2||0, a, 1-Math.exp(-dt*12)) : 0; e.tag.style.transform = `translate(${(q.x-e.tw/2).toFixed(1)}px,${(q.y-e.tu-e.th).toFixed(1)}px) scale(${k.toFixed(3)})`; e.tag.style.opacity = e.ta2.toFixed(2); e.tv = 1;
    const pl = S.rank.indexOf(e)+1, hp = Math.round(clamp(e.hp/R.maxHp(e), 0, 1)*100); if (e.tp !== pl) { e.tag.firstChild.textContent = pl||''; e.tp = pl; e.tw = 0; } if (e.tq !== hp) { const u = e.tag.lastChild.firstChild; u.style.width = hp+'%'; u.className = hp < 35 ? 'low' : ''; e.tq = hp; } }
}
// точка на экране над машиной
const pt = (e, h) => { v3.set(e.x, e.y+h, e.z).project(cam); return [(v3.x+1)/2*wide, (1-v3.y)/2*high]; };
/* ---------- камера: своя машина, а после финиша — кто ещё едет ---------- */
const target = V.target = () => { const me = S.me; if (X.pod) return X.pod.focus; if (SV.replay.on) return SV.replay.on.b; if (S.phase !== 'race' || !me || !me.fin) return me || S.ents[0]; const run = S.rank.filter(e => !e.fin && e !== me); if (!run.length) return me; const s = R.byId(S.spec); if (s && run.includes(s)) return s; if (now() < (S.specAt||0)) return me; S.spec = run[0].id; camS.snap = true; return run[0]; };
V.spec = d => { const run = S.rank.filter(e => !e.fin && e !== S.me); if (!run.length) return; const i = run.findIndex(e => e.id === S.spec); S.spec = run[(i+d+run.length)%run.length].id; S.specAt = 0; camS.snap = true; };
// вид: сзади, с капота, из салона. После аварии, при взгляде назад и в заставках камера снаружи
const inside = c => { const x = cam.position.x-c.x, z = cam.position.z-c.z, s = Math.sin(c.h), k = Math.cos(c.h), h = c.mesh.userData.half; return Math.abs(x*k-z*s) < h[0]+.25 && Math.abs(x*s+z*k) < h[1]+.3; };
let eye = false; try { camS.view = clamp(+localStorage.getItem('sv.view')|0, 0, 2); } catch (e) { /* хранилище закрыто */ }
V.setView = v => { camS.view = (v+3)%3; try { localStorage.setItem('sv.view', camS.view); } catch (e) { /* хранилище закрыто */ } return SV.cabin.NAMES[camS.view]; };
function camera(dt) {
  const e = target(), t = now(); eye = false; if (!e) return null; let fv = 0; const sp = Math.hypot(e.vx, e.vz), chase = S.phase === 'race' && (!e.fin);
  if (chase) {
    const back = camS.back && e === S.me ? Math.PI : 0, vd = sp > 6 && !(e.wreck > 0) ? e.h+clamp(angDiff(Math.atan2(e.vx, e.vz)-e.h), -.7, .7)*.55 : e.h; camS.h += angDiff(vd-camS.h)*(1-Math.exp(-dt*(camS.snap ? 1e3 : e.wreck > 0 ? 1 : 6.5))); const H = camS.h+back; { const ac = (sp-(camS.sp||0))/Math.max(dt, .008); camS.sp = sp; camS.ac = lerp(camS.ac||0, clamp(ac, -40, 30), 1-Math.exp(-dt*5)); camS.sw = lerp(camS.sw||0, clamp((e.yaw||0)*sp*.012, -.85, .85), 1-Math.exp(-dt*3.2)); } const low = clamp((sp-30)/45, 0, 1), dist = 6.5+sp*.016+clamp(camS.ac*.05, -1.1, 1.3)+(e.tail > 0 ? .7 : 0)+(wide < high ? 1.6 : 0); v3.set(e.x-Math.sin(H)*dist-Math.cos(H)*camS.sw, 0, e.z-Math.cos(H)*dist+Math.sin(H)*camS.sw);
    camS.y = camS.snap ? e.y : lerp(camS.y, e.y, 1-Math.exp(-dt*11)); const q = { x: v3.x, z: v3.z, idx: e.idx }; S.tk.locate(q); v3.y = Math.max(camS.y+2.45-low*.5, q.gy+1.2); camS.snap = false; cam.position.copy(v3); look.set(e.x+Math.sin(H)*7, camS.y+1.15, e.z+Math.cos(H)*7);
    camS.fov = lerp(camS.fov, 60+clamp(sp/66, 0, 1.3)*13+(e.tail > 0 ? 15 : 0)+(wide < high ? 12 : 0), 1-Math.exp(-dt*(e.tail > 0 ? 9 : 3.4)));
  } else { const r = S.phase === 'race' || S.phase === 'res'; camS.orb += dt*(r ? .3 : .16); camS.tail = lerp(camS.tail||0, r ? 0 : V.flame ? 1 : V.side2 ? .34 : 0, 1-Math.exp(-dt*3)); const a = e.h+Math.PI*(.12+.62*camS.tail)+(r ? camS.orb : .34+Math.sin(camS.orb)*.34), D = r ? 8.5 : 7.4; cam.position.set(e.x+Math.sin(a)*D, e.y+(r ? 2.6 : 1.5), e.z+Math.cos(a)*D); look.set(e.x, e.y+(r || wide <= 860 ? .7 : .18), e.z); camS.fov = lerp(camS.fov, wide > 860 ? 42 : 54, 1-Math.exp(-dt*5)); camS.snap = true; }
  fv = camS.fov; const q = X.cam(t, S.me); if (chase && !q && camS.view && e === S.me && !camS.back && !(e.wreck > 0) && e.mesh) { eye = true; fv = SV.cabin.place(camS.view, e, cam, look, dt, wide < high); } if (!eye || camS.view !== 2) SV.cabin.hide(); if (q) { cam.position.lerp(v3.set(...q.p), q.k); look.lerp(v3.set(...q.l), q.k); fv = lerp(fv, q.fov, q.k); }
  // дрожь от скорости и удары
  const buzz = chase && !q ? clamp((sp-44)/40, 0, 1)*.0045+(e.tail > 0 ? .004 : 0) : 0; camS.shake = Math.max(0, camS.shake-dt*1.9); const k = camS.shake*camS.shake*.4; cam.position.x += Math.sin(t*61)*k; cam.position.y += Math.sin(t*73)*k; cam.lookAt(look); if (k > .001 || buzz) { cam.rotateX((Math.sin(t*47)+Math.sin(t*83+1))*(k*.022+buzz*.5)); cam.rotateY((Math.sin(t*53+2)+Math.sin(t*71))*(k*.018+buzz*.4)); } cam.rotateZ((chase && !q ? camS.sw*(eye ? -.02 : -.062) : 0)+Math.sin(t*39)*k*.03); if (Math.abs(cam.fov-fv) > .05) { cam.fov = fv; cam.updateProjectionMatrix(); }
  return e;
}
V.draw = dt => {
  if (V.fresh) { if (V.fresh > 1) fx.warm(cam.position); G.prime(); if (V.fresh > 1) fx.clear(); V.fresh = 0; }
  const RP = SV.replay; if (RP.on && S.phase !== 'res') RP.stop(); RP.tick(); dt = RP.step(dt);
  const t = now(), e = camera(dt), race = S.phase === 'race', calm = !race && !X.pod && !RP.on, cars = S.ents.filter(c => !c.out), near = cars.map(c => [Math.hypot(c.x-cam.position.x, c.z-cam.position.z), c]).sort((a, b) => a[0]-b[0]);
  near.forEach(([d, c], i) => { if (!c.mesh) return; if (c.show) c.vx = c.vz = 0; SV.poseCar(c.mesh, c, dt, t); SV.carLod(c.mesh, i < G.Q.lod && d < 34 ? 0 : 1); if (c.mesh.userData.beam) c.mesh.userData.beam.visible = d < 95 && G.u.uNight.value > .3 && !(c.wreck > 0); c.mesh.visible = (c === e || (eye ? !inside(c) : d > 3.1)) && (!(c.ghost || c.inv > t) || c.kind === 'me' || Math.sin(t*26) > -.55); fx.car(c, dt, S.tk.W+S.tk.wide(c.s||0), race || S.phase === 'res'); fx.bubble(c.id, c.calm > 0, c.x, c.y, c.z, t, c === S.me); if (V.flame && c.show && c === S.me) { c.tail = 1; fx.jet(c, dt, c.mesh.userData, Math.sin(c.h), Math.cos(c.h)); } });
  for (const c of S.ents) if (c.out && c.mesh && c.mesh.visible) { c.mesh.visible = false; fx.bubble(c.id, false, 0, -99, 0, 0); }
  // витрина: мягкий ключевой свет со стороны камеры и холодный контровой
  X.studio(calm && e ? e : null, cam);
  if (calm && e) { const kx = cam.position.x-e.x, kz = cam.position.z-e.z, L = Math.hypot(kx, kz)||1, px = kx/L, pz = kz/L; G.dyn.add(3, e.x+px*3.4-pz*2.6, e.z+pz*3.4+px*2.6, 7.5, 7.5, KEY, 2.3, 0); G.dyn.add(3, e.x+px*2.6+pz*3.6, e.z+pz*2.6-px*3.6, 6, 6, RIM, 1.5, 0); }
  const sp = e ? Math.hypot(e.vx, e.vz) : 0, live = race && e && !e.fin; fx.update(t, dt, cam, camS.h, live ? clamp((sp-48)/40, 0, .5)+(e.tail > 0 ? .5 : 0) : 0); X.update(t, dt, cam); SV.names.update(cam); const foc = X.pod ? X.gate : e && e.mesh ? e.mesh.position : cam.position; S.w.road.cars(cars); S.w.update(t, dt, cam, foc); tags(dt); marker(); SV.talk.update(dt, pt);
  const me = S.me, mine = race && me && !me.fin; const go = !(S.solo && S.pause); SV.audio.engine({ me, ents: cars, cam, rt: race ? R.raceTime() : 0, run: race && go, live: !!mine && !(me.wreck > 0) && go, coast: !!(race && me && me.fin) && go, W: S.tk.W+(me ? S.tk.wide(me.s) : 0), wet: G.u.uWet.value, echo: !race ? .12 : me && (S.tk.def.overs||[]).some(f => Math.abs(S.tk.gap(f*S.tk.L, me.s)) < 11) ? .42 : ['salt','river'].includes(S.tk.def.key) ? .15 : .07 });
  rear.update(dt, !!mine && !camS.back && filmed !== '1' && !X.still);
  G.frame(dt, foc, { rear, blur: live ? clamp((sp-32)/40, 0, 1)*.7+(e.tail > 0 ? .3 : 0) : 0, lens: lens(dt, t, live && e === me ? me : null) });
  if (race && e && document.body.dataset.film !== '1') SV.gauge.draw(dt, e, clamp(e.hp/R.maxHp(e), 0, 1), R.raceTime());
  film(race && !X.still ? (R.raceTime() < -1.5 || (me && me.fin && X.fc && t < S.specAt) ? '1' : me && me.wreck > .35 ? '2' : '') : RP.on || (X.pod && t-X.pod.t0 < X.pod.wide) ? '1' : '');
  if (X.pod) { const s = V.side = lerp(V.side||0, t-X.pod.t0 > X.pod.wide+.2 ? 1 : 0, 1-Math.exp(-dt*4)); if (s > .002) { if (wide > 860 || wide > high) cam.setViewOffset(wide, high, wide*.25*s, 0, wide, high); else cam.setViewOffset(wide, high, 0, high*.27*s, wide, high); } } else V.side = 0;
};
let filmed = ''; const film = v => { if (v !== filmed) { filmed = v; document.body.dataset.film = v; } };
// волна воздуха: круг на экране расходится от места удара
V.wave = (x, y, z, k) => { S.wave = { x, y, z, k, t: now() }; };
function lens(dt, t, me) { const o = X.lens(dt, { wreck: me && me.wreck > .2, boost: me && me.tail > 0, low: me && !(me.wreck > 0) && me.hp/R.maxHp(me) < .3 ? .3+.16*Math.sin(t*5.5) : 0 }), w = S.wave; o.wave = null; if (w) { const u = (t-w.t)/.62; v3.set(w.x, w.y, w.z); const D = v3.distanceTo(cam.position); v3.project(cam); if (u >= 1) S.wave = null; else if (v3.z < 1 && !X.still) o.wave = [v3.x*.5+.5, v3.y*.5+.5, u*20/(2*D*Math.tan(cam.fov*Math.PI/360)), .055*w.k*(1-u)*(1-u)]; } return o; }

/* ---------- сообщения ---------- */
const touchy = matchMedia('(pointer:coarse)').matches; // телефон: ничего лишнего поверх дороги
let tT = 0, cT = 0, fT = 0, fS = 0, hudAt = 0, slotWas = ''; const pop = e => { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); };
V.toast = (s, d) => { const e = $('toast'); e.textContent = s; tT = now()+(d||1.4); pop(e); };
V.count = s => { const e = $('cnt'); e.textContent = s; e.classList.toggle('word', s.length > 1); cT = now()+.9; pop(e); };
V.note = s => { if (touchy) return; const d = el('div', 'n', s), f = $('feed'); f.append(d); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => d.remove(), 5000); };
let lastF = null;
V.feed = (a, b, w, big) => { if (touchy) return; const lf = lastF; if (!big && a && lf && lf.a === a && lf.w === w && now()-lf.t < 1.5 && lf.n < 3 && lf.d.isConnected) { const q = el('b', '', SV.acc(b.name)); q.style.color = `color-mix(in srgb,${hex(b.col)} 62%,#fff)`; lf.d.append(', ', q); lf.n++; if (b === S.me) lf.d.classList.add('me'); return; }
  const d = el('div', big ? 'big' : ''), f = $('feed'), who = (e, s) => { const q = el('b', '', s); q.style.color = `color-mix(in srgb,${hex(e.col)} 62%,#fff)`; return q; }, me = e => e === S.me; if (W[w]) { const i = el('i'); i.innerHTML = SV.icon(w, W[w].col, 4); d.append(i); }
  if (a) d.append(who(a, a.name), big ? ' разбивает ' : ' подбивает ', who(b, SV.acc(b.name))); else d.append(who(b, b.name), W[w] ? ' попадает на свою мину' : ' разбивается'); lastF = !big && a ? { a, w, d, t: now(), n: 1 } : null; if (me(a) || me(b)) d.classList.add('me'); f.append(d); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => d.remove(), 5000); };
V.fans = (n, why) => { if (touchy || why === 'Попадание') return;   // о попадании говорит отметка
  const e = $('fans'); fS = now() < fT && n ? fS+n : n; fT = now()+1.6; e.textContent = n ? `+${fS} ${why.toLowerCase()}` : why; e.classList.add('on'); };
V.shake = v => { camS.shake = Math.max(camS.shake, v); }; // вспышка на весь экран цветом бонуса: подбор, ускорение, щит
/* попал в соперника: прицельная отметка на нём, имя, урон и короткий звук; если он за спиной — отметка наверху */
let mk = null; V.mark = (e, t, w, dmg) => { const n = now(), h = $('hit'), more = mk && mk.t === 'h' && t !== 'b' && n-mk.at < 1.5; mk = { e, t, at: n, n: t === 'h' && more ? mk.n+1 : 1 };
  set(h.children[1], t === 'w' ? 'Разбил' : t === 'b' ? 'Щит' : 'Попал'+(mk.n > 1 ? ' ×'+mk.n : '')); set(h.children[2], e.name+(t === 'h' && W[w].dmg ? '  −'+(dmg||W[w].dmg) : t === 'b' ? ' закрылся' : '')); h.className = t; h.hidden = false; void h.offsetWidth; h.classList.add('on');
  SV.audio.sfx(t === 'b' ? 'shut' : 'mark', t === 'w' ? 2 : 1); if (t !== 'b') { fx.flash(e.x, e.y+1, e.z, '#ffffff', 16, 9, .25); if (touchy && navigator.vibrate) try { navigator.vibrate(t === 'w' ? [35,45,70] : 35); } catch (x) { /* не умеет */ } } };
function marker() { const h = $('hit'); if (!mk) return; if (now()-mk.at > (mk.t === 'w' ? 1.5 : 1.15) || S.phase !== 'race') { mk = null; h.hidden = true; return; } const e = mk.e; v3.set(e.x, e.y+.9, e.z); v3.project(cam); const ok = v3.z < 1 && Math.abs(v3.x) < .92 && Math.abs(v3.y) < .8; h.classList.toggle('far', !ok); h.style.transform = `translate(${((ok ? v3.x+1 : 1)/2*wide).toFixed(1)}px,${(ok ? (1-v3.y)/2*high : Math.max(.31*high, rear.on ? rear.box.bottom+66 : 0)).toFixed(1)}px)`; }
V.screen = (col, k) => X.punch(Math.sqrt(k)*.8, col, .35); V.near = e => Math.hypot(e.x-cam.position.x, e.z-cam.position.z) < 130; V.sfx = (n, v) => SV.audio.sfx(n, v);
V.hit = (e, w) => { const me = e === S.me, H = SV.FX.HUE, { x, y, z } = e; if (w === 0 || w === 4) { fx.boom(x, y, z, w ? .95 : .85, w ? H[4] : H[0].clone().lerp(new T.Color('#ff7a26'), .45)); if (!w) fx.swirl(x, y, z, W[0].col); V.wave(x, y+.8, z, .8); boomNear(x, z, .8); } else if (w === 1) fx.shards(x, y, z, W[1].col, e.vx, e.vz); else if (w === 3) fx.bolt(x, y, z); else { fx.pop(x, y, z, W[w].col, 1); fx.sparks(x, y, z, 24, 11, e.vx*.6, e.vz*.6); }
  if (me) { X.punch(w === 1 ? .35 : .8, H[w], .4); X.hurt(w === 1 ? .4 : .9); } };
const boomNear = (x, z, k) => { const d = Math.hypot(x-cam.position.x, z-cam.position.z); if (d < 70) { V.shake(k*(1-d/70)*1.1); if (d < 34) X.punch(.5*k*(1-d/34), '#ffb070', .35); } };
V.blast = (x, y, z) => { const m = S.me; fx.blast(x, y, z, m && Math.hypot(m.x-x, m.z-z) < 2); V.wave(x, y+1, z, 1.2); boomNear(x, z, 1.2); };
// крупная неоновая надпись
V.banner = (s, sub, cls, d) => { const e = $('ban'); e.className = cls||''; e.children[0].textContent = s; e.children[1].textContent = sub||''; e.hidden = false; void e.offsetWidth; e.classList.add('lit'); bT = now()+(d||2.6); tT = 0; $('toast').textContent = ''; }; let bT = 0, lastS = 0;

/* ---------- карта ---------- */
let mapB = null, mp = null;
function mapBase() { const tk = S.tk, c = document.createElement('canvas'); c.width = c.height = 340; let a = 1e9, b = -1e9, d = 1e9, f = -1e9; for (let i = 0; i < tk.N; i++) { a = Math.min(a,tk.x[i]); b = Math.max(b,tk.x[i]); d = Math.min(d,tk.z[i]); f = Math.max(f,tk.z[i]); } const ar = tk.def.arena, k = 296/(Math.max(b-a, f-d)+(ar ? tk.W*2 : 0)); mp = (x, z) => [170-(x-(a+b)/2)*k, 170-(z-(d+f)/2)*k]; const x = c.getContext('2d'); x.lineJoin = 'round'; for (const [w, col] of ar ? [[tk.W*2*k+16,'rgba(226,234,242,.55)'],[tk.W*2*k+8,'rgba(20,26,36,.92)']] : [[15,'rgba(6,9,14,.72)'],[5,'rgba(226,234,242,.82)']]) { x.beginPath(); for (let i = 0; i < tk.N; i += 2) x.lineTo(...mp(tk.x[i], tk.z[i])); x.closePath(); x.lineWidth = w; x.strokeStyle = col; x.stroke(); } if (ar) { x.fillStyle = 'rgba(226,234,242,.4)'; for (let i = 0; i < tk.N; i++) if (tk.isl[i] > .4) { x.beginPath(); x.arc(...mp(tk.x[i], tk.z[i]), Math.max(2, tk.isl[i]*k), 0, 7); x.fill(); } mapB = c; return; }
  const p = mp(tk.x[0], tk.z[0]); x.fillStyle = '#ffb14a'; x.translate(...p); x.rotate(-tk.a[0]); x.fillRect(-12,-3,24,6); mapB = c; }
function map() { const x = $('map').getContext('2d'), e = target(); x.clearRect(0,0,340,340); x.drawImage(mapB, 0, 0); for (const r of S.rank.slice().reverse()) { if (r === e || r.out) continue; const q = mp(r.x, r.z); x.beginPath(); x.arc(q[0], q[1], 8.5, 0, 7); x.fillStyle = hex(r.col); x.globalAlpha = r.wreck > 0 ? .35 : 1; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#0a0e14'; x.stroke(); x.globalAlpha = 1; } if (e) { const q = mp(e.x, e.z); x.save(); x.translate(q[0], q[1]); x.rotate(-e.h); x.beginPath(); x.moveTo(0,-18); x.lineTo(12,12); x.lineTo(0,6); x.lineTo(-12,12); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 4; x.strokeStyle = hex(e.col); x.stroke(); x.restore(); } const h = SV.ghost.ent; if (h) { const q = mp(h.x, h.z); x.beginPath(); x.arc(q[0], q[1], 9, 0, 7); x.lineWidth = 7; x.strokeStyle = '#0a0e14'; x.stroke(); x.lineWidth = 4; x.strokeStyle = SV.ghost.mode === 'mine' ? '#38d6ff' : '#ffc04a'; x.stroke(); } }

/* ---------- приборы ---------- */
const set = (e, s) => { if (e.textContent !== s) e.textContent = s; };
V.hud = force => {
  const t = now(); if (bT && t > bT) { $('ban').hidden = true; bT = 0; } if (t > tT) set($('toast'), ''); if (t > cT) set($('cnt'), ''); if (t > fT) $('fans').classList.remove('on'); if (S.phase !== 'race' || (t < hudAt && !force)) return; hudAt = t+.06; const me = S.me, g = S.g, rt = R.raceTime(); if (!me) return; const p = S.rank.indexOf(me)+1, e = target(), watch = e !== me, md = g.md|0, M = SV.modes, run = md === 2 ? S.ents.filter(r => !r.out).length : S.ents.length, clk = Math.max(0, g.lp*60-Math.max(0, rt));
  set($('posN'), String(p||1)); set($('posA'), '/'+(me.out ? S.ents.length : run)); set($('lapL'), md === 3 ? 'Осталось' : 'Круг'); set($('lapN'), md === 3 ? Math.floor(Math.ceil(clk)/60)+':'+String(Math.ceil(clk)%60).padStart(2, '0') : md === 2 ? String(Math.max(1, me.lap+1)) : g.ta ? String(Math.max(1, me.lap+1)) : `${clamp(me.lap+1, 1, g.lp)}/${g.lp}`); set($('tLap'), md === 3 ? String(M.score(me.id)) : me.fin ? fmt(me.fin) : fmt(rt < 0 || (g.ta && me.lap < 0) ? 0 : rt*1000-(me.lap0||0))); if (dT && t > dT) { dT = 0; if (gapV == null) $('dl').hidden = true; else gap(); } set($('tLapL'), md === 3 ? 'Мои очки' : me.fin ? 'Моё время' : 'Время круга'); set($('tBstL'), md === 1 ? 'Север : Юг' : md === 2 ? 'На трассе' : md === 3 ? 'Разбил машин' : 'Лучший круг');
  if (md === 1) { const s = M.live(S.rank), q = s.join(' : '); if ($('tBest').textContent !== q) { $('tBest').textContent = ''; s.forEach((v, i) => { const b = el('q', '', String(v)); b.style.color = `color-mix(in srgb,${hex(M.TEAM[i].col)} 70%,#fff)`; $('tBest').append(...(i ? [' : ', b] : [b])); }); } } else set($('tBest'), md === 2 ? String(run) : md === 3 ? String(S.wrecks.get(me.id)||0) : me.best ? (g.ta ? SV.rec.fmt(me.best) : fmt(me.best)) : '–');
  // список по местам
  const ol = $('ord'); while (ol.children.length < S.rank.length) { const li = el('li'); li.append(el('b'), el('i'), el('span'), el('em')); ol.append(li); } while (ol.children.length > S.rank.length) ol.lastChild.remove();
  const few = touchy && S.rank.length > 3 ? clamp(p-2, 0, S.rank.length-3) : -1; // на телефоне только соседи: кто впереди и кто сзади
  S.rank.forEach((r, i) => { const li = ol.children[i], c = li.children; li.hidden = few >= 0 && (i < few || i > few+2); if (li.hidden) return; set(c[0], String(i+1)); c[1].style.background = hex(r.col); const w = SV.talk.of(r.id); set(c[2], r.name+(w ? '  '+SV.PHRASES[w.i][0] : '')); set(c[3], r.out ? 'вылет' : r.wreck > 0 ? 'авария' : md === 3 ? String(r.gap||0) : i === 0 ? (r.fin ? 'финиш' : '') : rt < 1 ? '' : '+'+sec(r.gap||0)); const k = (r === me ? 'me' : '')+(r.out ? ' out' : r.fin ? ' fin' : ''); if (li.className !== k) li.className = k; });
  // последний круг: напоминаем о нём до самой черты
  if (md > 1) clockHud(md, me, rt, p, run, clk); else set($('flT'), 'Последний круг'); const last = md < 2 && rt > 1.2 && !me.fin && me.lap >= g.lp-1, left2 = Math.max(0, g.lp*S.tk.L-me.total); if (md < 2) $('fl').hidden = !last; $('lapN').classList.toggle('last', last); if (last) { set($('flN'), left2 >= 1000 ? (left2/1000).toFixed(1).replace('.', ',')+' км' : Math.ceil(left2/10)*10+' м'); $('fl').classList.toggle('near', left2 < 350); $('flB').style.transform = `scaleX(${clamp(1-left2/S.tk.L, 0, 1).toFixed(3)})`;
    if (lastS < 1) { lastS = 1; V.banner('Последний круг', S.ents.length < 2 ? '' : p === 1 ? 'Держи первое место' : `Сейчас ты ${p}-й из ${S.ents.length}`, 'pink', touchy ? 1.8 : 3); SV.audio.sfx('final'); SV.audio.last(true); X.punch(.5, '#ff2d7a', .6); } else if (lastS < 2 && left2 < S.tk.L*.5) { lastS = 2; V.toast('Последний круг: осталась половина', 2); SV.audio.sfx('lap'); } else if (lastS < 3 && left2 < 350) { lastS = 3; SV.audio.sfx('near'); } }
  // скорость, здоровье, слоты
  const sl = me.sel+'|'+me.wind.map(b => b.k+':'+b.n).join(); if (sl !== slotWas) { slotWas = sl; [...$('win').children].forEach((q, i) => { const b = me.wind[i], w = b && W[b.k]; q.innerHTML = w ? SV.icon(b.k, w.col, 3)+(b.n > 1 || w.n > 1 ? `<em>${b.n}</em>` : '') : ''; q.style.setProperty('--c', w ? w.col : 'transparent'); q.className = 'slot'+(w ? ' full' : '')+(w && i === me.sel ? ' sel' : ''); q.setAttribute('aria-label', w ? w.name : 'Пустой слот'); }); const b = me.wind[me.sel], w = b && W[b.k]; $('wn').hidden = !w; if (w) { set($('wnN'), w.name); set($('wnH'), w.fwd === w.back ? '↑ '+w.hint : '↑ '+w.fwd+'   ↓ '+w.back); } }
  $('kh').hidden = rt > 2.5 || document.body.classList.contains('touch');
  $('win').hidden = $('wnw').hidden = watch || !!me.fin; $('watch').hidden = !watch; if (watch) set($('watchN'), e.name);
  // конец гонки и предупреждения
  const left = g.ff && md < 2 ? Math.ceil(SV.TAIL_TIME-(R.clock()-g.ff)) : 0; $('tail').hidden = !(left > 0); set($('tailN'), String(Math.max(0, left))); const hum = S.ents.filter(x => x.kind !== 'bot'); $('bEnd').hidden = !(R.isHost() && me.fin && hum.every(x => x.fin));
  $('warn').hidden = !(me.wrong > .8 && !me.fin); const c = S.warn, iw = $('inc'); iw.hidden = !c; if (c) { if (S.incK !== c.k) { $('incI').innerHTML = SV.icon(c.k, W[c.k].col, 3.5); S.incK = c.k; } set($('incN'), Math.round(c.gap)+' м'); iw.style.setProperty('--p', clamp(c.gap/140, .18, 1)*.7+'s'); if (!S.wAt || t > S.wAt) { S.wAt = t+clamp(c.gap/170, .14, .9); SV.audio.sfx('warn'); } }
  map();
};
/* обратный отсчёт на табличке сверху: до вылета последнего в выбывании, до конца боя на арене */
let tick = 0; function clockHud(md, me, rt, p, run, clk) {
  const f = $('fl'), l = md === 2 ? SV.modes.left(Math.max(0, rt)) : clk, mine = md === 2 && p === run, on = !me.fin && rt > 0 && (md === 2 ? run > 1 : clk <= 30), n = Math.ceil(l); f.hidden = !on; if (!on) return;
  set($('flT'), md === 3 ? 'До конца' : mine ? 'Ты последний!' : touchy ? 'Вылет через' : 'Вылет последнего'); set($('flN'), n+' с'); f.className = mine || (md === 3 && n < 11) ? '' : 'wait'; $('flB').style.transform = `scaleX(${clamp(l/(md === 2 ? SV.modes.EVERY : 30), 0, 1).toFixed(3)})`;
  if (n !== tick) { tick = n; if ((mine && n < 6) || (md === 3 && n < 6)) SV.audio.sfx('beep'); }
  if (lastS < 1 && (md === 2 ? run === 2 : true)) { lastS = 1; md === 2 ? V.banner('Дуэль', 'Вас осталось двое', 'pink', touchy ? 1.8 : 2.6) : V.toast('Последние 30 секунд', 2); SV.audio.sfx('final'); SV.audio.last(true); X.punch(.4, '#ff2d7a', .6); }
}
// отрыв от рекорда на промежуточной отсечке
let dT = 0, gapV = null; const gap = () => { const e = $('dl'), s = SV.rec.diff(gapV); if (e.textContent !== s) e.textContent = s; e.className = 'live '+(gapV < 0 ? 'up' : 'down'); e.hidden = false; };
// отрыв от призрака, пока едем
V.gap = d => { if (d == null && gapV == null) return; gapV = d; if (dT) return; if (d == null) $('dl').hidden = true; else gap(); };
V.delta = d => { const e = $('dl'); e.textContent = SV.rec.diff(d); e.className = d < 0 ? 'up' : 'down'; e.hidden = false; dT = now()+2.2; };
V.hudReset = () => { $('dl').hidden = true; dT = 0; gapV = null; SV.talk.reset(); slotWas = '?'; $('feed').textContent = ''; $('fans').classList.remove('on'); fT = 0; hudAt = 0; lastS = 0; SV.gauge.reset(); $('ban').hidden = true; $('fl').hidden = true; S.wave = null; X.reset(); };
// вылет: своя машина взрывается, дальше смотрим за остальными
V.out = (e, place, late) => { if (e !== S.me) { if (!late) V.note(`${e.name}: вылет, ${place} место`); return; } S.specAt = now()+2.6; $('fl').hidden = true; SV.audio.last(false); V.banner('Вылет', `${place} место из ${S.ents.length}`, 'pink', 2.6); };
V.finish = () => { const p = R.isHost() ? (R.rankLocal(), S.rank.indexOf(S.me)+1) : S.ents.filter(e => e.fin && e.fin < S.me.fin).length+1; const m = X.METAL[p-1], md = S.g.md|0; if (md > 1) { V.banner(md === 2 ? 'Победа' : 'Время вышло', md === 2 ? 'Все остальные вылетели' : `${p} место, очков: ${SV.modes.score(S.me.id)}`, ['gold','silver','bronze'][p-1]||'cyan', 3.8); V.sfx('fin'); $('fl').hidden = true; S.specAt = now()+9; return; } const solo = S.g.gr.length < 2; V.banner(p === 1 && !solo ? 'Победа' : 'Финиш', solo ? 'Время '+fmt(S.me.fin) : m ? `${p} место, ${m.name.toLowerCase()}` : p+' место', ['gold','silver','bronze'][p-1]||'cyan', 3.4); V.sfx('fin'); $('fl').hidden = true; S.specAt = now()+3.4; X.finishCam(S.me); };
})();
