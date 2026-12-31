/* Семь ветров — правила: бонусы, снаряды, здоровье, круги, места, итоги.
   С картинкой и звуком общается только через SV.view, поэтому правила можно гонять и в Node.

   Кто за что отвечает в сети:
   - машиной управляет её хозяин (ботами — ведущий), он же решает, попали в неё или нет;
   - о каждом событии хозяин сообщает всем, поэтому попадания и аварии у всех одинаковы;
   - места, отставание, конец гонки и очки считает ведущий и раздаёт остальным. */
(function (root) {
'use strict';
const SV = root.SV, { clamp, lerp, angDiff } = SV, W = SV.WINDS, CARS = SV.CARS;
const now = () => SV.now(); SV.now = () => performance.now()/1000;
SV.MAXCAR = 8; SV.PTS = [10,8,6,5,4,3,2,1]; SV.TAIL_TIME = 30;
const BOTS = ['Зефир','Бора','Мистраль','Хамсин','Сирокко','Памперо','Борей'];
const S = SV.game = { phase: 'boot', net: null, id: 'me', off: null, g: null, r: 0, ents: [], me: null, tk: null, objs: [], ring: [], n: 0, seen: new Map(), meta: new Map(), rank: [], kills: new Map(), got: new Map(), wrecks: new Map(), hitAt: new Map(), gone: [], lead: [], pause: false, solo: false, spec: null };
const R = SV.rules = {}, V = () => SV.view;
const isHost = R.isHost = () => !S.net || S.net.isHost, clock = R.clock = () => now()-(S.off||0)-(S.lag||0), owned = R.owned = e => e.kind === 'me' || (e.kind === 'bot' && isHost());
const byId = R.byId = id => S.ents.find(e => e.id === id), num = v => Number.isFinite(+v) ? +v : 0, r1 = v => Math.round(v*10)/10, f2 = v => Math.round(v*100)/100;
const spd = e => Math.hypot(e.vx, e.vz), alive = e => !e.fin && !(e.wreck > 0);
R.maxHp = e => CARS[e.car].hp; R.raceTime = () => S.run ? S.tick/120 : clock()-S.g.st;

/* ---------- состав ---------- */
R.cleanName = n => String(n||'').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 13) || 'Гонщик';
const look = n => SV.gar ? SV.gar.clean(n) : 0;   // диски, наклейка и огонь турбо одним числом (garage.js)
R.info = p => ({ n: R.cleanName(p.n), c: clamp(p.c|0, 0, CARS.length-1), k: clamp(p.k|0, 0, SV.COLORS.length-1), lk: look(p.lk), rd: p.rd ? 1 : 0, sd: clamp(p.sd|0, 0, 2) });
R.freshG = (tr, tm, ss) => ({ ph: 'lobby', tr, lp: 3, bt: 5, sk: .95, r: 0, st: 0, gr: [], pt: {}, ff: 0, tm: tm|0, ss: ss|0, cup: null, tt: [], md: 0, ts: null, tw: [0, 0], ko: [], kn: 0 });
const mode = () => S.g ? S.g.md|0 : 0;   // 0 гонка, 1 команды, 2 выбывание, 3 арена: чем они отличаются, написано в modes.js
// состав заезда собирает ведущий: [id, имя, машина, цвет, бот ли, команда, вид из гаража]
R.lineup = (g, people) => { const rnd = SV.rng((Date.now()|0)+g.r*77), used = new Set(people.map(p => p.k)), l = people.map(p => [p.id, p.n, p.c, p.k, 0, 0, p.lk|0]); g.bt = Math.min(g.bt, SV.MAXCAR-l.length); const k = g.md|0, side = k === 1 ? SV.modes.size(people, g.bt) : 0, nb = side ? side*2-l.length : k ? Math.max(g.bt, 2-l.length) : g.bt;   // режимам нужен хотя бы один соперник
  // в чемпионате боты одни и те же от первой гонки до последней
  const old = g.cup && g.cup.i > 0 ? g.gr.filter(q => q[4]) : [];
  for (let i = 0; i < nb; i++) { if (old.length) { if (old[i]) { l.push(old[i].slice()); used.add(old[i][3]); } continue; } let c = Math.floor(rnd()*8); while (used.has(c) && used.size < 8) c = (c+1)%8; used.add(c); l.push(['b'+i, BOTS[(i+g.r)%BOTS.length], Math.floor(rnd()*CARS.length), c, 1, 0, SV.gar ? SV.gar.bot(rnd) : 0]); }
  if (side) return SV.modes.split(l, people, side, rnd);
  for (let i = l.length-1; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [l[i],l[j]] = [l[j],l[i]]; } return l; };
R.clearEnts = () => { for (const e of S.ents) V().delCar(e); S.ents = []; S.objs = []; V().fx.clear(); };
const enter = (q, i) => { const g = S.g, [id, n, c, k, bot, tm, lk] = q, e = SV.makeEnt(id, bot ? 'bot' : id === S.id ? 'me' : 'net', R.cleanName(n), clamp(c|0,0,CARS.length-1), clamp(k|0,0,SV.COLORS.length-1)), p = SV.gridSlot(S.tk, i); e.lk = look(lk); SV.place(e, S.tk, p.s, p.d, -1); if (p.turn) e.h += p.turn; if (g.md === 1) e.team = tm ? 1 : 0; e.out = 0; e.fans = 0; e.seed = i*13+g.r*5+3; e.skill = g.sk*(bot ? .97+SV.rng(e.seed)()*.06 : .95); V().addCar(e); S.ents.push(e); if (id === S.id) S.me = e; return e; };
R.setup = () => { const g = S.g; R.clearEnts(); S.me = null; S.rank = []; S.kills.clear(); S.got.clear(); S.wrecks.clear(); S.hitAt.clear(); S.gone = []; S.lead = []; S.ring = S.ring.slice(-3); Object.assign(S, { beep: 4, perfect: 0, pause: false, spec: null, endNow: false, warn: null, over: 0, place: 0 }); S.stat = { hit: 0, got: 0 };
  for (const k of S.tk.kites) { k.off = 0; k.gen = 0; k.kind = SV.kiteKind(k, g.r*3+g.tr); } g.gr.forEach(enter); R.rankLocal(); if (SV.ta) SV.ta.setup(); };
R.revive = id => { const i = S.g.gr.findIndex(q => q[0] === id); if (i >= 0 && !byId(id)) { S.gone = S.gone.filter(x => x.id !== id); enter(S.g.gr[i], i); } };
R.left = id => { const e = byId(id); if (!e) return; V().delCar(e); S.ents = S.ents.filter(x => x !== e); S.rank = S.rank.filter(x => x !== e); S.gone.push(e); };

/* ---------- события: каждый шлёт кольцо последних, получатели отсекают повторы ---------- */
const emit = R.emit = (...a) => { const ev = [++S.n, ...a]; ev.at = now(); S.ring.push(ev); if (S.ring.length > 20) S.ring.shift(); onEv(S.id, ev); };
// событие уходит в каждом пакете три секунды подряд: потеряться не успеет, а пакет не разрастается (у канала предел 16 КБ на всех)
R.ringOut = () => { const t = now()-3; while (S.ring.length && !(S.ring[0].at > t)) S.ring.shift(); return S.ring; };
R.hear = (id, ring) => { if (!Array.isArray(ring)) return; const last = S.seen.get(id); let m = last||0; for (const ev of ring) if (Array.isArray(ev) && typeof ev[0] === 'number') { if (last != null && ev[0] > last && (S.phase === 'race' || ev[1] === 's')) try { onEv(id, ev); } catch (e) { /* чужое кривое сообщение */ } m = Math.max(m, ev[0]); } S.seen.set(id, m); };
const near = e => V().near(e), snd = (e, n) => { if (near(e)) V().sfx(n, e.car); };
const fans = R.fans = (e, n, why) => { if (!e || !owned(e) || e.fin || S.g.ta) return; e.fans = (e.fans||0)+n; if (e === S.me) V().fans(n, why); };
const gone = (ids, boom) => { S.objs = S.objs.filter(o => { if (!ids.includes(o.id)) return true; V().fx.drop(o.id); if (boom && o.p) { if (o.k === 4 && !o.drop) V().fx.explode(o.p.x, o.p.y, o.p.z, W[4].col, .7); else V().fx.pop(o.p.x, o.p.y, o.p.z, W[o.k].col, .8); } return false; }); };
function onEv(from, ev) {
  const [n, t, a, b, c, d, x, y, z] = ev, fx = V().fx, wd = S.tk && S.tk.def.arena;
  if (t === 's') { if (SV.talk) SV.talk.hear(from, String(a), b|0); return; }
  if (t === 'k') { const k = S.tk.kites[a|0]; if (!k) return; fx.pop(k.x, k.y, k.z, W[k.kind].col, 1); fx.decal(k.x, k.y, k.z, 5, 2, .35, W[k.kind].col); k.gen = Math.max(k.gen, b|0); k.kind = SV.kiteKind(k, S.g.r*3+S.g.tr); k.off = SV.RESPAWN; return; }
  if (t === 'x') { gone(Array.isArray(a) ? a.map(String) : [], true); const e = byId(b); if (e) { snd(e, 'block'); fans(e, 60, 'Снаряд сбит'); if (e === S.me) V().toast('Сбил', .8); } return; }
  const e = byId(a); if (!e) return; const oid = from+':'+n;
  if (t === 'q') return snd(e, 'horn');
  if (t === 'g') return gone([String(b)]);
  if (t === 'd') { S.objs.push({ id: oid, k: b&7, drop: true, n: clamp(c|0,1,3), by: a, s: num(d), d: num(x), r: 2, age: 0, life: 22 }); return; }
  if (t === 'r') { fx.flash(e.x, e.y, e.z, SV.COLORS[e.col][1], 8, 12, .6); return; }
  if (t === 'u') { const w = b&7, dir = c < 0 ? -1 : 1, s = num(d), l = num(x), o = { id: oid, k: w, by: a, s, d: l, age: 0, dir }; snd(e, W[w].key); if ((w < 2 || w === 4) && near(e)) fx.muzzle(e.x, e.y, e.z, e.h, dir, W[w].col);
    if (w === 0) { const p = wd && S.tk.at(s, l), h = num(ev[9]); S.objs.push(p ? { ...o, v: num(y), h, to: String(z||''), f: { x: p.x+Math.sin(h)*3, z: p.z+Math.cos(h)*3, idx: p.i }, life: dir > 0 ? 5.2 : 2.6 } : { ...o, v: num(y), to: String(z||''), life: dir > 0 ? 7.5 : 3.6 }); }
    if (w === 1) { const p = S.tk.at(s, l), h = num(z), f = { x: p.x+Math.sin(h)*2.4, z: p.z+Math.cos(h)*2.4, idx: p.i }; S.tk.locate(f); S.objs.push({ ...o, v: dir*num(y), h, f, x0: f.x, y0: f.gy, z0: f.z, life: SV.SHOT.life }); }
    if (w === 2) { if (near(e)) fx.dust(e.x, e.y, e.z, 19); V().wave(e.x, e.y+.8, e.z, 1); fx.ring(e.x, e.y, e.z, W[2].col, 19, .7, true); fx.flash(e.x, e.y, e.z, W[2].col, 12, 20, .5); if (Array.isArray(y)) gone(y.map(String), true); if (e !== S.me && near(e)) V().shake(.4);
      for (const v of S.ents) if (v !== e && owned(v) && !v.out) { const dx = v.x-e.x, dz = v.z-e.z, q = Math.hypot(dx, dz)||1; if (q < 18 && Math.abs(v.y-e.y) < 5) hurt(v, 2, a, oid, dx/q, dz/q); } }
    if (w === 3 && Array.isArray(y)) y.slice(0, 3).forEach((p, i) => S.objs.push({ ...o, id: oid+i, s: num(p[0]), d: num(p[1]), r: 3.6, life: 6.5 })), y.slice(0, 3).forEach(p => { const q = S.tk.at(num(p[0]), num(p[1])); fx.bolt(q.x, q.y, q.z); });
    if (w === 4) { S.objs.push({ ...o, s0: num(y), d0: wd ? num(z) : l, r: 2.4, life: 45 }); const m = S.objs.filter(q => q.k === 4 && !q.drop); if (m.length > 18) gone([m[0].id]); }
    if (w === 5) { if (dir > 0) { fx.flash(e.x, e.y, e.z, W[5].col, 12, 12, .5); fx.decal(e.x, e.y, e.z, 7, 2, .4, W[5].col); scr(e, W[5].col, .22); if (e === S.me) V().shake(.5); } else fx.sparks(e.x, e.y, e.z, 16, 9, e.vx*.4, e.vz*.4); }
    if (w === 6) { fx.ring(e.x, e.y, e.z, W[6].col, 4, .5); scr(e, W[6].col, .18); }
    if (w === 7) { fx.helix(e.x, e.y, e.z, e.vx, e.vz); fx.ring(e.x, e.y, e.z, W[7].col, 4.5, .8); scr(e, W[7].col, .18); }
    return; }
  const by = byId(t === 'w' ? b : c), w = (t === 'w' ? c : b)|0;
  if (t === 'h') { if (w === 0 || w === 1 || w === 4) gone([String(x)]); if (w === 3) { const o = S.objs.find(q => q.id === String(x)); if (o) gone([o.id]); } V().hit(e, w); snd(e, 'hurt');
    if (by !== e) { const key = c+'|'+a+'|'+w, was = S.hitAt.get(key)||-9; S.hitAt.set(key, now()); if (now()-was > 1.6) { if (by) { S.kills.set(by.id, (S.kills.get(by.id)||0)+1); S.got.set(e.id, (S.got.get(e.id)||0)+1); } V().feed(by, e, w, false); if (SV.talk) SV.talk.react(e, by); } if (by) fans(by, w === 1 ? 30 : 80, 'Попадание'); }
    if (e === S.me) { V().toast(W[w].name+(by && by !== e ? ': '+by.name : ''), 1.1); V().shake(w === 1 ? .5 : 1); S.stat.got++; } else if (by === S.me) { S.stat.hit++; V().mark(e, 'h', w, num(d)); } }
  if (t === 'b') { if (w === 0 || w === 1 || w === 4) gone([String(x)]); fx.ring(e.x, e.y, e.z, W[6].col, 5, .5); snd(e, 'block'); fans(e, 40, 'Щит выдержал'); if (by === S.me && e !== S.me) V().mark(e, 'b', w); }
  if (t === 'w') { V().blast(e.x, e.y, e.z); snd(e, 'boom'); if (!owned(e)) e.wreck = 2.4; e.hp = 0; if (by && by !== e) { S.wrecks.set(by.id, (S.wrecks.get(by.id)||0)+1); fans(by, 150, 'Соперник разбит'); if (by === S.me) V().mark(e, 'w', w); } V().feed(by !== e ? by : null, e, w, true); if (e === S.me) { V().toast('Авария', 1.6); V().shake(1.4); } }
}

/* ---------- удары и здоровье ---------- */
function hurt(v, w, by, oid, nx, nz) {
  const t = now(), c = CARS[v.car], dm = Math.round(W[w].dmg*(mode() === 3 ? SV.modes.DMG : 1)); if (!alive(v) || v.inv > t || mode() === 1 && SV.modes.mate(byId(by), v)) return false;
  if (v.calm > 0) { v.inv = t+.25; emit('b', v.id, w, by, 0, oid); return true; }
  if (w === 0) { v.spin = v.spin0 = 1.15*c.tough; v.vy = 8.5; v.y += .3; v.vx *= .55; v.vz *= .55; v.inv = t+1.5; }
  if (w === 1) { const k = (Math.random() < .5 ? -1 : 1)*3.2/c.mass; v.vx = v.vx*.9+Math.cos(v.h)*k; v.vz = v.vz*.9-Math.sin(v.h)*k; v.inv = t+.1; }
  if (w === 2) { v.vx += nx*17/c.mass; v.vz += nz*17/c.mass; v.vy = 4.5; v.y += .2; v.spin = v.spin0 = .5*c.tough; v.inv = t+1; }
  if (w === 3) { v.zap = 1.7*c.tough; v.inv = t+1.2; }
  if (w === 4) { v.spin = v.spin0 = 1.2*c.tough; v.vy = 10; v.y += .3; v.vx *= .5; v.vz *= .5; v.inv = t+1.5; }
  v.hp -= dm; Object.assign(v, { hitBy: by, hitW: w, hitT: t }); emit('h', v.id, w, by, dm, oid); if (v.hp <= 0) wreck(v); return true;
}
// вмятины от стен и бортов: добивают, но сами по себе не страшны
R.scrape = (v, dmg) => { if (S.g.ta || !alive(v) || v.calm > 0 || v.inv > now() || dmg <= 0) return; v.hp -= dmg; if (v.hp <= 0) wreck(v); };
function wreck(v) { if (v.wreck > 0) return; const mine = v.hitT && now()-v.hitT < 6; v.hp = 0; v.wreck = 2.6; v.vy = 9; v.y += .3; v.calm = v.tail = v.zap = v.stop = 0; v.spin = v.spin0 = 1.6; emit('w', v.id, mine ? v.hitBy : '', mine ? v.hitW : 8); }
R.rescue = (e, full) => { if (!full && e.resAt > now()) return; e.resAt = now()+2; if (S.g.ta) return SV.ta.restart(e); if (S.tk.def.arena) return SV.modes.spawn(e, full); const lim = S.tk.W*.5; SV.place(e, S.tk, e.s, S.tk.clearD(e.s, clamp(e.d, -lim, lim), 1.6), e.lap); const v = full ? 26 : 14; e.vx = Math.sin(e.h)*v; e.vz = Math.cos(e.h)*v; e.inv = now()+(full ? 2.5 : 1.5); if (full) { e.hp = R.maxHp(e); emit('r', e.id); } };

/* ---------- выстрел: dir 1 вперёд, −1 назад ---------- */
R.fire = (e, dir) => {
  const b = e.wind[e.sel], tk = S.tk; if (!b || !alive(e) || (e.spin > 0 && b.k !== 6 && b.k !== 7)) return false; const w = b.k, sp = spd(e), s = r1(e.s), d = r1(e.d), V0 = Math.cos(e.h-e.ta)*sp; dir = dir < 0 ? -1 : 1;
  const others = S.ents.filter(o => o !== e && alive(o) && !(mode() === 1 && SV.modes.mate(e, o))), ahead = others.filter(o => o.total > e.total).sort((p, q) => p.total-q.total);
  if (--b.n <= 0) { e.wind.splice(e.sel, 1); e.sel = Math.max(0, Math.min(e.sel, e.wind.length-1)); }
  if (tk.def.arena && (w === 0 || w === 3 || w === 4)) { SV.modes.fire(e, w, dir, others); return true; }
  if (w === 0) { const t = ahead[0]; dir > 0 ? emit('u', e.id, w, 1, r1(tk.wrap(e.s+3)), d, r1(Math.max(86, V0+28)), t && t.total-e.total < 420 ? t.id : '') : emit('u', e.id, w, -1, r1(tk.wrap(e.s-3)), d, -42, ''); }
  // ровно туда, куда смотрит машина: без наведения
  if (w === 1) emit('u', e.id, w, dir, s, d, r1(dir > 0 ? SV.SHOT.fwd(V0) : SV.SHOT.back), Math.round(((e.h+(dir < 0 ? Math.PI : 0))%(2*Math.PI))*1e4)/1e4);
  if (w === 2) emit('u', e.id, w, 1, s, d, S.objs.filter(o => !o.drop && o.by !== e.id && o.p && Math.hypot(o.p.x-e.x, o.p.z-e.z) < 19 && Math.abs(o.p.y-e.y) < 5).map(o => o.id));
  if (w === 3) { const top = [e, ...others].sort((p, q) => q.total-p.total)[0], back = dir < 0 || top === e, l = [-.56,0,.56]; if (Math.random() < .5) l.reverse(); emit('u', e.id, w, back ? -1 : 1, s, d, l.map((q, i) => [r1(tk.wrap(back ? e.s-14-i*9 : top.s+92+i*20)), r1(q*tk.W+(Math.random()-.5)*3)])); }
  if (w === 4) emit('u', e.id, w, dir, r1(tk.wrap(dir > 0 ? e.s+26+Math.max(0, V0)*.6 : e.s-5)), r1(clamp(e.d, -tk.W-tk.wide(e.s)-2, tk.W+tk.wide(e.s)+2)), s);
  if (w === 5) { if (dir > 0) e.tail = 2.3; else { e.stop = .55; e.tail = 0; } emit('u', e.id, w, dir, s, d); }
  if (w === 6) { e.calm = 6; emit('u', e.id, w, 1, s, d); }
  if (w === 7) { e.hp = Math.min(R.maxHp(e), Math.max(e.hp, 0)+R.maxHp(e)*.65); emit('u', e.id, w, 1, s, d); }
  return true;
};
R.toss = e => { const b = e.wind[e.sel]; if (!b || !alive(e)) return; e.wind.splice(e.sel, 1); e.sel = Math.max(0, Math.min(e.sel, e.wind.length-1)); const p = S.tk.def.arena ? SV.modes.toss(e) : [r1(S.tk.wrap(e.s-6)), r1(clamp(e.d, -S.tk.W-S.tk.wide(e.s), S.tk.W+S.tk.wide(e.s)))]; emit('d', e.id, b.k, b.n, ...p); if (e === S.me) V().sfx('ui'); };
R.pickSlot = (e, i) => { if (i >= 0 && i < e.wind.length && i !== e.sel) { e.sel = i; if (e === S.me) V().sfx('ui'); } };
const take = (e, k, n) => { e.wind.push({ k, n }); if (e.wind.length === 1) e.sel = 0; if (e === S.me) V().sfx('pick'); scr(e, W[k].col, .14); };
const scr = (e, c, k) => { if (e === S.me && V().screen) V().screen(c, k); };
// ближайший снаряд, который догоняет машину: метров до него
const chase = R.chase = e => { if (S.tk.def.arena) return SV.modes.chase(e); let g = 1e9, k = -1; for (const o of S.objs) if (!o.drop && o.by !== e.id && !(mode() === 1 && SV.modes.mateId(o.by, e.id)) && (o.k === 0 || o.k === 1) && o.v > 0) { const q = S.tk.gap(o.s, e.s); if (q > 0 && q < (o.k ? 60 : 210) && q < g && (o.to === e.id || Math.abs(o.d-e.d) < 2.6)) { g = q; k = o.k; } } return k < 0 ? null : { k, gap: g }; };

/* ---------- снаряды, мины, разряды ---------- */
// выстрел Града: прямая в мире, а не вдоль дороги; упёрся в стену или остров — вспышка в этом месте
function shot(o, dt) {
  const tk = S.tk, f = o.f, hx = Math.sin(o.h), hz = Math.cos(o.h), all = Math.abs(o.v)*dt, n = Math.max(1, Math.ceil(all)), q = all/n; o.bx = f.x; o.bz = f.z; o.run = 0; let end = false;
  for (let i = 0; i < n && !end; i++) { f.x += hx*q; f.z += hz*q; o.run += q; tk.locate(f); const D = Math.abs(f.d); end = D > tk.W+tk.wide(f.s)+3.7 || D < tk.isle(f.s)-.4; }
  o.s = f.s; o.d = f.d; o.p = { x: f.x, y: f.gy, z: f.z }; if (end) V().fx.strike(f.x, f.gy, f.z); return end;
}
function objects(dt) {
  const tk = S.tk, wd = !!tk.def.arena, t = now(), fx = V().fx, kill = new Set(), gun = o => { const e = byId(o.by); return e ? owned(e) : isHost(); };
  for (const o of S.objs) { o.age += dt; if (o.age > o.life) { kill.add(o.id); continue; } const k = Math.min(1, o.age*5, (o.life-o.age)*3), line = !o.drop && (o.k === 1 || (wd && o.k === 0)); let ds = 0;   // line: летит по прямой в мире, а не вдоль дороги
    if (!o.drop && o.k < 2 && !(wd && o.k === 0)) { ds = o.v*dt; const v = o.to && byId(o.to);
      if (o.k === 0) { const g = v ? tk.gap(o.s, v.s) : 1e9; if (v && alive(v) && g > -3 && g < 130) { o.d += clamp(v.d-o.d, -8.6*dt, 8.6*dt); } else if (o.dir > 0) o.d *= Math.exp(-dt*.5); } else o.d += o.vd*dt; }
    const s0 = o.s; o.s = tk.wrap(o.s+ds); let run = 0; if (line) { if (o.k === 0) SV.modes.hunt(o, dt); if (shot(o, dt, k)) kill.add(o.id); run = o.run; ds = tk.gap(s0, o.s); }
    // мина летит вперёд дугой, потом лежит
    let ps = o.s, pd = o.d, up = 0; if (o.k === 4 && !o.drop && o.age < .6) { const q = o.age/.6; ps = tk.wrap(o.s0+tk.gap(o.s0, o.s)*q); pd = lerp(o.d0, o.d, q); up = Math.sin(q*Math.PI)*(o.dir > 0 ? 5 : .8); }
    if (run) { if (!kill.has(o.id)) fx.obj(o.id, W[o.k].key, o.p.x, o.p.y, o.p.z, t, k, o.k, o.h, o); } else {
    const p = tk.at(ps, pd); o.p = { x: p.x, y: p.y+up, z: p.z }; fx.obj(o.id, o.drop ? 'gift' : W[o.k].key, o.p.x, o.p.y, o.p.z, t, Math.max(.01, k), o.k, p.a+(o.v < 0 ? Math.PI : 0)+(o.k === 1 ? Math.atan2(o.vd, o.v)*(o.v < 0 ? -1 : 1) : 0));
    }
    const armed = o.drop ? .4 : o.k === 4 ? .6 : o.k === 3 ? .5 : 0; if (o.age < armed) continue;
    // встреча с машинами: снаряд за кадр пролетает метры, поэтому смотрим весь отрезок пути
    const lo = Math.min(0, ds), hi = Math.max(0, ds), L = 2.8, H = 2.1;
    for (const e of S.ents) { if (!owned(e) || !alive(e)) continue; const flat = wd && !line && o.p, g = flat ? Math.hypot(e.x-o.p.x, e.z-o.p.z) : tk.gap(s0, e.s), l = flat ? 0 : Math.abs(e.d-o.d);   // на арене мины и молнии меряем по земле, а не по дуге
      if (o.drop) { if (!(e.id === o.by && o.age < 2) && Math.abs(g) < 3 && l < 2.4 && e.wind.length < SV.SLOTS) { take(e, o.k, o.n); emit('g', e.id, o.id); kill.add(o.id); break; } continue; }
      if (line) { const hx = Math.sin(o.h), hz = Math.cos(o.h), rx = e.x-o.bx, rz = e.z-o.bz, q = rx*hx+rz*hz, side = Math.abs(rx*hz-rz*hx), a = e.h-o.h; if (e.id !== o.by && q > -2.2 && q < run+2.2 && side < (o.k ? .45 : 1.1)+Math.abs(Math.cos(a))+Math.abs(Math.sin(a))*2.1 && Math.abs(e.y-o.p.y) < 3.4 && hurt(e, o.k, o.by, o.id)) { kill.add(o.id); break; } continue; }
      if (o.k < 2) { if (e.id !== o.by && g > lo-L && g < hi+L && l < H && e.y-e.gy < 3.2 && hurt(e, o.k, o.by, o.id)) { kill.add(o.id); break; } continue; }
      if (e.y-e.gy > 2 || (o.k === 3 && e.id === o.by) || (o.k === 4 && e.id === o.by && o.age < 2)) continue;
      if (Math.hypot(g, l) < o.r+(o.k === 4 ? .9 : .4) && hurt(e, o.k, o.by, o.id) && o.k === 4) { kill.add(o.id); break; } }
    // град сбивает смерчи и мины, мина останавливает смерч
    if (!o.drop && (o.k === 1 || o.k === 4) && gun(o) && !kill.has(o.id)) for (const q of S.objs) if (!q.drop && q !== o && (q.k === 0 || (q.k === 4 && o.k === 1)) && q.by !== o.by && !kill.has(q.id) && !(mode() === 1 && SV.modes.mateId(o.by, q.by))) { const rel = ds-(q.v||0)*dt, g = tk.gap(s0, q.s); if (wd ? q.p && o.p && Math.hypot(q.p.x-o.p.x, q.p.z-o.p.z) < 3.4+run/2 : g > Math.min(0, rel)-3.4 && g < Math.max(0, rel)+3.4 && Math.abs(q.d-o.d) < 2.7) { emit('x', [o.id, q.id], o.by); break; } }
  }
  if (kill.size) S.objs = S.objs.filter(o => { if (!kill.has(o.id)) return true; fx.drop(o.id); return false; });
}

/* ---------- состояние по сети ---------- */
R.pack = e => [f2(e.x), f2(e.y), f2(e.z), f2(e.h), f2(e.vx), f2(e.vz), f2(e.yaw), f2(e.st), (e.tail>0?1:0)|(e.drift?2:0)|(e.calm>0?4:0)|(e.zap>0?8:0)|(e.wreck>0?16:0)|(e.stop>0?32:0)|(e.braking?64:0)|(e.air?128:0)|(e.inv>now()?256:0), f2(e.total), e.fin|0, f2(e.spin), f2(e.spin0), Math.max(0, Math.round(e.hp)), e.lap, e.cp, e.best|0, e.fans|0, Math.round(e.dS||0), Math.round(e.aS||0)];
R.unpack = (e, a) => { if (!Array.isArray(a) || a.length < 20 || !a.every(Number.isFinite)) return; e.net = { x: a[0], y: a[1], z: a[2], h: a[3], vx: clamp(a[4],-120,120), vz: clamp(a[5],-120,120), yaw: a[6], total: a[9], t: now() }; e.st = a[7]; const f = a[8]; e.tail = f&1 ? .3 : 0; e.drift = !!(f&2); e.calm = f&4 ? .3 : 0; e.zap = f&8 ? .3 : 0; if (f&16) e.wreck = Math.max(e.wreck, .3); else e.wreck = 0; e.stop = f&32 ? .3 : 0; e.braking = !!(f&64); e.air = !!(f&128); e.ghost = !!(f&256); e.fin = e.out || a[10]; e.spin = a[11]; e.spin0 = a[12]||1; e.hp = clamp(a[13], 0, R.maxHp(e)); e.lap = a[14]|0; e.cp = clamp(a[15]|0, 0, SV.CP-1); e.best = a[16]; e.fans = a[17]; e.dS = a[18]; e.aS = a[19]; };
R.moveNet = (e, dt) => { const q = e.net; if (!q) return; const age = Math.min(.35, now()-q.t+.045), k = 1-Math.exp(-dt*9), h = q.h+q.yaw*age, tx = q.x+q.vx*age, tz = q.z+q.vz*age; e.vx = q.vx; e.vz = q.vz; e.yaw = q.yaw; e.x += q.vx*dt; e.z += q.vz*dt; if (Math.hypot(tx-e.x, tz-e.z) > 26) { e.x = tx; e.z = tz; e.h = h; e.idx = Math.floor(S.tk.wrap(q.total)/S.tk.ds)%S.tk.N; }   // место на дороге берём из пути: на эстакаде под колёсами два участка трассы
   else { e.x += (tx-e.x)*k; e.z += (tz-e.z)*k; } e.h += angDiff(h-e.h)*(1-Math.exp(-dt*14)); S.tk.locate(e); e.y = e.air ? lerp(e.y, Math.max(q.y, e.gy), k) : e.gy; if (e.spin > 0) e.spin = Math.max(0, e.spin-dt); e.total = q.total+(q.vx*Math.sin(e.ta)+q.vz*Math.cos(e.ta))*age; };

/* ---------- места: порядок и отставание считает ведущий ---------- */
const order = () => mode() === 3 ? S.ents.slice().sort((a, b) => SV.modes.score(b.id)-SV.modes.score(a.id) || (S.got.get(a.id)||0)-(S.got.get(b.id)||0)) : S.ents.slice().sort((a, b) => a.out || b.out ? SV.modes.later(a, b) : (a.fin && b.fin) ? a.fin-b.fin : a.fin ? -1 : b.fin ? 1 : b.total-a.total);
R.rankLocal = () => { S.rank = order(); };
// когда первый проехал каждую восьмиметровку: отсюда отставание в секундах
function pace(rt) { let m = -1; for (const e of S.ents) m = Math.max(m, Math.floor(e.total/8)); for (let i = S.lead.length; i <= m; i++) S.lead[i] = rt; }
function gaps(rt) { if (mode() === 3) { for (const e of S.ents) e.gap = SV.modes.score(e.id); return; } const top = S.rank[0]; for (const e of S.rank) { if (e === top || e.total < 0) { e.gap = 0; continue; } if (e.fin && top.fin) { e.gap = (e.fin-top.fin)/1000; continue; } const i = Math.floor(e.total/8), a = S.lead[i], b = S.lead[i+1]; if (a != null) e.gap = Math.max(0, rt-lerp(a, b == null ? a : b, e.total/8-i)); } }
R.hostRank = l => { if (!Array.isArray(l)) return; const r = []; for (const q of l) { const e = Array.isArray(q) && byId(q[0]); if (e && !r.includes(e)) { e.gap = num(q[1]); r.push(e); } } for (const e of S.ents) if (!r.includes(e)) r.push(e); S.rank = r; };
R.rankOut = () => S.rank.map(e => [e.id, r1(e.gap||0)]);

// итоги: [id, имя, машина, цвет, время мс, лучший круг мс, подбито, очки, всего, зрители, разбито, команда]
R.award = () => { const g = S.g; g.pt = g.pt||{}; if (mode() > 1) for (const e of S.ents) if (!e.fin) e.fin = Math.max(1, Math.round(R.raceTime()*1000)); S.rank = order(); g.res = [...S.rank, ...S.gone.filter(e => !e.fin)].map((e, i) => { const p = e.fin ? SV.PTS[i]||0 : 0; g.pt[e.id] = (g.pt[e.id]||0)+p; return [e.id, e.name, e.car, e.col, e.fin||0, e.best|0, S.kills.get(e.id)||0, p, g.pt[e.id], e.fans|0, S.wrecks.get(e.id)||0, e.team]; }); if (mode() === 1) SV.modes.team(g, g.res); g.tt = SV.titles ? SV.titles.pick(SV.titles.stats(g, S.rank)) : []; if (g.cup) SV.cup.score(g); g.ph = 'res'; };

/* ---------- шаг гонки ---------- */
const phys = R.phys = {
  wall(e, v, side) { if (e === S.me) { V().shake(Math.min(.8, v*.03)); V().sfx('bump'); } const s = side || Math.sign(e.d); V().fx.sparks(e.x+Math.cos(e.ta)*s, e.y, e.z-Math.sin(e.ta)*s, Math.min(26, 4+v), 8, e.vx*.6, e.vz*.6); if (v > 13) R.scrape(e, Math.min(16, (v-13)*.7)); },
  land(e, v) { if (e === S.me) { V().sfx('land'); V().shake(Math.min(.5, v*.03)); } if (v > 9) V().fx.sparks(e.x, e.y, e.z, 8, 5, e.vx*.7, e.vz*.7); },
  lap(e) { if (S.g.ta) return SV.ta.cross(e); if (S.tk.def.arena) return; const rt = R.raceTime()*1000; if (e.lap > 0 && !e.fin) { const l = Math.round(rt-(e.lap0||0)); if (!e.best || l < e.best) { e.best = l; if (e === S.me && e.lap > 1) V().fans(0, 'Лучший круг'); } if (e === S.me && e.lap < R.laps()) { V().sfx('lap'); if (e.lap < R.laps()-1) V().toast('Круг '+(e.lap+1), 1.6); } } e.lap0 = e.lap > 0 ? rt : 0; },
};
const none = () => 0, FAR = 1e3; R.laps = () => mode() > 1 ? FAR : S.g.lp;   // в выбывании и на арене круги не кончаются
R.race = (dt, input) => {
  const g = S.g, tk = S.tk, rt = R.raceTime(), me = S.me, t = now(), left = Math.ceil(-rt);
  if (rt < 0 && left < S.beep && left <= 3) { S.beep = left; if (left > 0) { V().count(String(left)); V().sfx('beep'); } }
  if (rt >= 0 && S.beep > 0) { S.beep = 0; if (rt < 2) { V().count('Старт'); V().sfx('go'); if (me && !g.ta && S.perfect && t-S.perfect < .5) { me.tail = .9; fans(me, 50, 'Идеальный старт'); } } }
  if (rt < 0 && input && input.jump) S.perfect = t;
  if (g.ta) return me && SV.ta.race(dt, input, rt);
  const md = mode(), M = SV.modes, cars = md === 2 ? S.ents.filter(e => !e.out) : S.ents, haz = S.objs.filter(o => !o.drop && o.k > 2), ctx = { ents: cars, mate: md === 1 ? M.mate : none, hazards: haz, threat: e => { const c = chase(e); return c ? c.gap : 0; }, rank: e => S.rank.indexOf(e) }, best = Math.max(...cars.filter(e => e.kind !== 'bot').map(e => e.total), -1e9), sub = Math.max(1, Math.ceil(dt*90)), h = dt/sub;
  for (const e of cars) { if (!owned(e)) { R.moveNet(e, dt); continue; }
    if (md === 3 && e.kind === 'bot' && !e.fin) M.drive(e, dt, tk, ctx); else if (e.kind === 'bot' || e.fin) { SV.ai(e, dt, tk, ctx); if (e.fin) { e.ctl.use = 0; e.ctl.thr *= .55; } else e.mul = best > -1e8 ? clamp(1+(best-e.total)/1500, .93, 1.05) : 1; } else if (input) input.drive(e);
    if (rt < 0) { e.vx = e.vz = 0; Object.assign(e.ctl, { drift: false, use: 0, thr: 0, brk: 0 }); continue; }
    let dr = 0; if (md !== 3) for (const o of cars) if (o !== e) { const dx = o.x-e.x, dz = o.z-e.z, f = dx*Math.sin(e.h)+dz*Math.cos(e.h), l = Math.abs(dx*Math.cos(e.h)-dz*Math.sin(e.h)); if (f > 4 && f < 24 && l < 1.9 && Math.abs(o.y-e.y) < 4 && spd(e) > 30) dr = 1-(f-4)/30; } e.draft = lerp(e.draft, dr, 1-Math.exp(-dt*3));
    for (let i = 0; i < sub; i++) SV.step(e, h, tk, phys); e.braking = e.ctl.brk > 0 || e.stop > 0; if (md === 3) e.wrong = 0;   // на арене едут в любую сторону
    if (e.hp <= 0 && !(e.wreck > 0)) R.rescue(e, true);
    for (const o of cars) if (o !== e && !(o.wreck > 0) && !(e.wreck > 0)) { const v = SV.bump(e, o); if (v > 3) { if (e === me) { V().sfx('bump'); V().shake(Math.min(.6, v*.03)); } V().fx.sparks((e.x+o.x)/2, e.y+.2, (e.z+o.z)/2, Math.min(18, 3+v), 6, e.vx*.6, e.vz*.6); if (v > 9 && !(e.bumpT > t) && !(md === 1 && M.mate(e, o))) { e.bumpT = t+.4; e.hitBy = o.id; e.hitW = 8; e.hitT = t; R.scrape(e, (md === 3 ? 2 : 1)*Math.min(14, (v-9)*.9)*CARS[o.car].mass/CARS[e.car].mass); } } }
    if (e.fin) continue;
    // приёмы для зрителей
    if (e.drift && spd(e) > 20) { e.dT = (e.dT||0)+dt; e.dS = (e.dS||0)+dt; } else { if (e.dT > .9) fans(e, Math.round(e.dT*30), 'Занос'); e.dT = 0; }
    if (e.air && !(e.spin > 0)) { e.aT = (e.aT||0)+dt; e.aS = (e.aS||0)+dt; } else { if (e.aT > .7) fans(e, 40, 'Полёт'); e.aT = 0; }
    if (alive(e) && e.wind.length < SV.SLOTS) for (let i = 0; i < tk.kites.length; i++) { const k = tk.kites[i]; if (k.off <= 0 && Math.abs(k.x-e.x) < 2.5 && Math.abs(k.z-e.z) < 2.5 && Math.abs(k.y-e.y) < 4 && (!k.up || e.y-e.gy > .4)) { take(e, k.kind, W[k.kind].n); emit('k', i, k.gen+1); break; } }
    if (e.ctl.use) R.fire(e, e.ctl.use);
    if (e.kind === 'bot' && (e.stuck > 1.6 || e.wrong > 2 || e.lost)) { if (e.ai) e.ai.nb = 0; R.rescue(e); }
    if (md === 3 ? rt >= g.lp*60 : e.lap >= R.laps()) { e.fin = md === 3 ? g.lp*6e4 : Math.max(1, Math.round(rt*1000)); e.wind = []; if (e === me) V().finish(); }
  }
  for (const k of tk.kites) if (k.off > 0) k.off -= dt;
  objects(dt); if (rt > 0) pace(rt);
  const last = md === 2 && M.ko(rt, isHost()); if (isHost()) { R.rankLocal(); gaps(rt); }
  if (me) { const p = S.rank.indexOf(me); if (rt > 4 && !me.fin && S.place > p && md < 2) fans(me, 30*(S.place-p), 'Обгон'); S.place = p; S.warn = alive(me) ? chase(me) : null; }
  if (isHost()) { const fin = S.ents.filter(e => e.fin); if (!g.ff && fin.length && md < 2) g.ff = g.st+Math.min(...fin.map(e => e.fin))/1000;
    const all = md === 2 ? last : fin.length === S.ents.length; if (all && !S.over) S.over = t; if (S.endNow || (g.ff && clock()-g.ff > SV.TAIL_TIME) || (all && t-S.over > (md > 1 ? 4 : 3))) { R.award(); V().results(); } }
};
R.idle = dt => { for (const e of S.ents) if (owned(e)) { SV.ai(e, dt, S.tk, { ents: S.ents, hazards: [], threat: none, rank: none }); e.ctl.thr *= .5; e.ctl.use = 0; e.ctl.drift = false; e.wreck = 0; if (e.hp <= 0) e.hp = 1; for (let i = 0; i < 2; i++) SV.step(e, dt/2, S.tk); } else R.moveNet(e, dt); };

/* Винительный падеж для ленты: «Аня подбивает Бориса». Латиницу и незнакомые окончания не трогаем */
SV.acc = n => { if (!/[а-яё]$/i.test(n)) return n; const l = n.slice(-1).toLowerCase(), h = n.slice(0, -1), up = n.slice(-1) !== l, u = x => up ? x.toUpperCase() : x; if (l === 'а') return h+u('у'); if (l === 'я') return h+u('ю'); if (l === 'й') return h+u('я'); if (l === 'ь') return /(игорь|мистраль|лазарь|медведь|король)$/i.test(n) ? h+u('я') : n; if ('бвгджзклмнпрстфхцчшщ'.includes(l)) return n+u('а'); return n; };
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
