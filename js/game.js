/* Семь ветров — экраны, управление, связь с сетью и главный цикл */
(function () {
'use strict';
const SV = window.SV, S = SV.game, R = SV.rules, V = SV.view, X = SV.show, G = SV.gfx, { clamp } = SV, $ = id => document.getElementById(id), now = () => SV.now(), isHost = R.isHost;
const store = { get(k, d) { try { const v = localStorage.getItem('sv.'+k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('sv.'+k, JSON.stringify(v)); } catch (e) { /* хранилище закрыто */ } } };
const opt = { nick: store.get('nick', ''), car: clamp(store.get('car', 5)|0, 0, SV.CARS.length-1), col: clamp(store.get('col', 0)|0, 0, 7), snd: store.get('snd', true), tm: clamp(store.get('tm', 0)|0, 0, 3), ss: clamp(store.get('ss', 0)|0, 0, 3), bt: clamp(store.get('bt', 5)|0, 0, 7), sk: clamp(+store.get('sk', .95)||.95, .5, 1.2), cp: clamp(store.get('cp', 0)|0, 0, 5), md: clamp(store.get('md', 0)|0, 0, 3), sd: clamp(store.get('sd', 0)|0, 0, 2) }, isTouch = matchMedia('(pointer:coarse)').matches;
let ready = 0, late = false;
const myInfo = () => ({ n: R.cleanName(opt.nick), c: opt.car, k: opt.col, rd: ready, sd: opt.sd }), roster = () => [{ id: S.id, me: true, ...myInfo() }, ...[...S.meta].map(([id, m]) => ({ id, ...m }))];

/* ---------- витрина и ход заезда ---------- */
function showroom() { R.clearEnts(); roster().slice(0, 8).forEach((p, i) => { const e = SV.makeEnt(p.id, i ? 'net' : 'me', p.n, p.c, p.k), row = Math.ceil(i/2); SV.place(e, S.tk, 24+(i ? 1+row*5.2 : 0), i ? (i%2 ? 1 : -1)*(3.2+row*.7) : 0, 0); e.show = true; V.addCar(e); S.ents.push(e); if (!i) S.me = e; }); }
// новая комната или гонка помнит, сколько ботов и какие они были в прошлый раз
const loop = tr => tr >= 0 && tr < SV.RACES ? tr : clamp(store.get('tr', 0)|0, 0, SV.RACES-1);   // трасса с кругами, а не арена
const fresh = tr => Object.assign(R.freshG(opt.md === 3 ? SV.modes.arena() : loop(tr), opt.tm, opt.ss), { bt: opt.bt, sk: opt.sk, md: opt.md, cup: opt.md ? null : SV.cup.make(opt.cp, loop(tr)) });
const atm = g => ({ tm: g ? g.tm|0 : opt.tm, ss: g ? g.ss|0 : opt.ss });
function begin() { late = false; ready = 0; V.track(S.g.tr, atm(S.g)); SV.names.race(); R.setup(); S.phase = 'race'; V.cam.snap = true; V.cam.h = S.me ? S.me.h : 0; V.hudReset(); V.toast(S.g.md ? SV.modes.LIST[S.g.md][0].split(':')[0]+': '+S.tk.def.name : S.tk.def.name, 2.2); SV.audio.mode(true); ui(); SV.visits.race(); if (document.activeElement) document.activeElement.blur(); }
function startRace(tr) { if (!isHost() || !S.g) return; const g = S.g; if (g.cup) tr = SV.cup.next(g); if (tr != null) g.tr = tr; g.r++; g.gr = R.lineup(g, roster()); Object.assign(g, { ff: 0, res: null, ts: null, ko: [], kn: 0, ph: 'race', st: R.clock()+(g.ta ? 4.2 : 6) }); S.r = g.r; begin(); }
function toLobby() { if (isHost()) { S.g.ph = 'lobby'; S.g.res = null; SV.cup.stop(S.g); late = false; } ready = 0; S.phase = 'lobby'; SV.audio.mode(false); V.track(S.g.tr, atm(S.g)); showroom(); ui(); }

/* ---------- сеть ---------- */
let sendAt = 0;
function netTick() { const n = S.net; if (!n || n.dead) return; const t = now(); if (t < sendAt) return; sendAt = t+.05; const race = S.phase === 'race'; n.set({ ...myInfo(), k2: race ? 0 : SV.rec.say(t), e: R.ringOut(), s: race && S.me ? R.pack(S.me) : 0, r: S.r, g: undefined, b: undefined }); if (n.isHost && S.g) n.set({ g: { ...S.g, now: R.clock(), rk: race ? R.rankOut() : 0 }, b: race ? S.ents.filter(e => e.kind === 'bot').map(e => [e.id, R.pack(e)]) : 0 }); n.flush(); }
function onPeer(id, p, fresh) {
  const old = S.meta.get(id), m = R.info(p), diff = !old || old.n !== m.n || old.c !== m.c || old.k !== m.k; S.meta.set(id, m); SV.rec.hear(id, p.k2); const lead = !S.net.isHost && id === S.net.hostId;
  if (lead && p.g && typeof p.g === 'object') hostSays(p.g); if (S.phase === 'race' && p.r === S.r && !R.byId(id)) R.revive(id); R.hear(id, p.e);
  if (S.phase === 'race') { const e = R.byId(id); if (e && e.kind === 'net' && p.r === S.r) R.unpack(e, p.s); if (lead && Array.isArray(p.b)) for (const b of p.b) { const q = Array.isArray(b) && R.byId(b[0]); if (q && q.kind === 'bot') R.unpack(q, b[1]); } }
  else if (S.phase === 'lobby') { if (diff) showroom(); if (diff || old.rd !== m.rd || old.sd !== m.sd) ui(); } if (fresh) SV.audio.sfx('ui');
}
function hostSays(g) {
  const T3 = SV.TRACKS.length, ng = { ph: g.ph, tr: clamp(g.tr|0,0,T3-1), lp: clamp(g.lp|0,1,9), bt: clamp(g.bt|0,0,7), sk: clamp(+g.sk||.95,.5,1.2), tm: clamp(g.tm|0,0,3), ss: clamp(g.ss|0,0,3), r: g.r|0, st: +g.st||0, ff: +g.ff||0, gr: Array.isArray(g.gr) ? g.gr.filter(Array.isArray).slice(0,8) : [], pt: g.pt||{}, res: Array.isArray(g.res) ? g.res : null, cup: SV.cup.clean(g.cup), tt: SV.titles.clean(g.tt), md: clamp(g.md|0,0,3), ts: nums(g.ts, 3), tw: nums(g.tw, 2)||[0,0], ko: Array.isArray(g.ko) ? g.ko.filter(q => Array.isArray(q) && +q[1] > 0).slice(0,8).map(q => [String(q[0]), +q[1]]) : [], kn: g.kn|0 };
  // часы ведущего: берём самую быструю доставку, медленно забываем
  const o = now()-(+g.now||0); S.off = S.off == null || Math.abs(o-S.off) > 3 ? o : Math.min(o, S.off+.0004); const was = S.g||{}; S.g = ng;
  if (ng.ph === 'race' && S.r !== ng.r) { S.r = ng.r; if (ng.gr.some(q => q[0] === S.id)) return begin(); late = true; S.phase = 'lobby'; V.track(ng.tr, atm(ng)); showroom(); return ui(); }
  if (ng.ph === 'race' && S.phase === 'race') return R.hostRank(g.rk);
  if (ng.ph === 'res' && S.phase === 'race' && S.r === ng.r) return results();
  if ((ng.ph === 'lobby' && S.phase !== 'lobby') || S.phase === 'join') { late = ng.ph !== 'lobby'; return toLobby(); }
  if (S.phase === 'lobby') { const l = ng.ph !== 'lobby'; if (l !== late || was.tr !== ng.tr || was.lp !== ng.lp || was.bt !== ng.bt || was.sk !== ng.sk || was.tm !== ng.tm || was.ss !== ng.ss || was.md !== ng.md || cupKey(was) !== cupKey(ng)) { late = l; if (was.tr !== ng.tr || was.tm !== ng.tm || was.ss !== ng.ss) { V.track(ng.tr, atm(ng)); showroom(); } ui(); } }
}
const nums = (l, n) => Array.isArray(l) && l.length === n ? l.map(v => v|0) : null, cupKey = g => g.cup ? g.cup.l.join() : '';
function onLeft(id) { const m = S.meta.get(id); S.meta.delete(id); S.seen.delete(id); if (S.phase === 'lobby') { showroom(); ui(); } else if (S.phase === 'race') { R.left(id); if (m) V.note(m.n+': выход из гонки'); } }
function onHost(id) { if (id === S.id) { S.g = S.g||fresh(S.tk.idx); if (S.phase === 'race') R.rankLocal(); if (late) { late = false; S.g.ph = 'lobby'; } } const n = id === S.id ? 'ты' : (S.meta.get(id)||{}).n||'другой игрок'; const s = 'Ведущий вышел. Теперь ведёшь '.replace('ведёшь ', id === S.id ? 'ведёшь ты' : 'ведёт '+n); S.phase === 'race' ? V.note(s) : say(s); ui(); if (S.phase === 'res') buttons(); }

/* ---------- управление ---------- */
const key = {}, tap = {}, tch = {}, MAP = { KeyW:'up', KeyS:'dn', KeyA:'l', KeyD:'r', ArrowUp:'use', ArrowDown:'bck', ArrowLeft:'prev', ArrowRight:'swap', Space:'drift', KeyE:'use', Enter:'use', KeyF:'bck', KeyQ:'swap', Tab:'swap', KeyX:'toss', Digit1:'s1', Digit2:'s2', Digit3:'s3', Digit4:'s4', Digit5:'s5', Digit6:'s6', Digit7:'s7', Digit8:'s8', KeyT:'say', KeyG:'ghost', KeyC:'back', KeyR:'res', KeyH:'horn', KeyM:'mute', Escape:'esc' };
addEventListener('keydown', e => { const k = MAP[e.code]; if (!k || S.phase !== 'race') return; if (e.target.closest && e.target.closest('#pause') && k !== 'esc') return; e.preventDefault(); if (!e.repeat) tap[k] = 1; key[k] = 1; });
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) key[k] = 0; }); addEventListener('blur', () => { for (const k in key) key[k] = 0; });
document.querySelectorAll('#touch button').forEach(b => { const k = b.dataset.k; if (k === 'l' || k === 'r') return; const set = v => e => { e.preventDefault(); tch[k] = v; if (v) tap[k] = 1; b.classList.toggle('on', !!v); if (v && b.setPointerCapture) b.setPointerCapture(e.pointerId); }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup','pointercancel']) b.addEventListener(n, set(0)); });
// руль: палец можно вести с «влево» на «вправо» и обратно, не отрывая от экрана
{ const fing = new Map(), sb = k => document.querySelector(`#touch [data-k=${k}]`), held = k => [...fing.values()].includes(k), put = (k, v) => { tch[k] = v; sb(k).classList.toggle('on', !!v); };
  for (const k of ['l','r']) { const b = sb(k);
    b.addEventListener('pointerdown', e => { e.preventDefault(); fing.set(e.pointerId, k); put(k, 1); tap[k] = 1; if (b.setPointerCapture) b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', e => { const was = fing.get(e.pointerId); if (!was) return; const o = document.elementFromPoint(e.clientX, e.clientY), q = o && o.closest ? o.closest('#touch button') : null, n = q && q.dataset.k; if (n !== 'l' && n !== 'r' || n === was) return; fing.set(e.pointerId, n); if (!held(was)) put(was, 0); put(n, 1); });
    for (const ev of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(ev, e => { const was = fing.get(e.pointerId); if (!was) return; fing.delete(e.pointerId); if (!held(was)) put(was, 0); }); } }
// слоты: касание выбирает, долгое касание выбрасывает
[...$('win').children].forEach((q, i) => { let tm = 0; q.addEventListener('pointerdown', e => { e.preventDefault(); clearTimeout(tm); tm = setTimeout(() => { tm = 0; if (S.me && S.me.wind[i]) { S.me.sel = i; tap.toss = 1; } }, 450); }); q.addEventListener('pointerup', () => { if (tm) { clearTimeout(tm); tm = 0; tap['s'+(i+1)] = 1; } }); q.addEventListener('pointercancel', () => clearTimeout(tm)); q.addEventListener('contextmenu', e => e.preventDefault()); });
let padWas = {}; const pad = () => { const p = navigator.getGamepads ? [...navigator.getGamepads()].find(q => q && q.connected) : null; if (!p) return null; const B = i => p.buttons[i] ? p.buttons[i].value : 0; return { ax: p.axes[0]||0, B, edge: i => { const v = B(i) > .5, w = v && !padWas[i]; padWas[i] = v; return w; } }; };
const input = { jump: false, drive(e) {
  if (S.pause) { Object.assign(e.ctl, { st: 0, thr: 0, brk: 0, drift: false, use: 0 }); return; }
  const u = e.ctl, p = pad(); let st = (key.r||tch.r ? 1 : 0)-(key.l||tch.l ? 1 : 0), thr = key.up || (isTouch && !tch.brk) ? 1 : 0, brk = key.dn||tch.brk ? 1 : 0, dr = !!(key.drift||tch.drift), us = tap.bck ? -1 : tap.use ? 1 : 0;
  if (p) { if (Math.abs(p.ax) > .14) st = p.ax; if (p.B(14) > .5) st = -1; if (p.B(15) > .5) st = 1; thr = Math.max(thr, p.B(7)); brk = Math.max(brk, p.B(6)); dr = dr || p.B(0) > .5; if (p.edge(2)) us = 1; if (p.edge(1)) us = -1; if (p.edge(3) || p.edge(5)) tap.swap = 1; if (p.edge(13)) tap.toss = 1; if (p.edge(8)) tap.res = 1; }
  Object.assign(u, { st, thr, brk, drift: dr, use: us }); for (const i of [1,2,3]) if (tap['s'+i]) R.pickSlot(e, i-1); { const n = e.wind.length; if (n > 1 && tap.swap) R.pickSlot(e, (e.sel+1)%n); if (n > 1 && tap.prev) R.pickSlot(e, (e.sel+n-1)%n); } if (tap.toss) R.toss(e); if (tap.horn) R.emit('q', e.id); if (tap.res && !(e.wreck > 0)) R.rescue(e);
  // на телефоне нет кнопки «на дорогу»: застрял или едешь не туда — машину ставит на трассу сама игра
  if (isTouch && !(e.wreck > 0) && (e.wrong > 3 || e.stuck > 2.5)) R.rescue(e);
} };

/* ---------- итоги ---------- */
const MED = ['gold', 'silver', 'bronze'];
const cell = (big, small, cls) => { const t = document.createElement('td'); if (cls) t.className = cls; t.append(String(big)); if (small != null) { const s = document.createElement('small'); s.textContent = small; t.append(s); } return t; };
function results() {
  if (S.phase === 'res') return; S.phase = 'res'; S.pause = false; SV.audio.mode(false); const r = (S.g.res||[]).slice(0, 8), b = $('rB'), mine = r.findIndex(x => x[0] === S.id), md = S.g.md|0, t0 = r[0] && r[0][4], bl = Math.min(...r.map(x => x[5]||1e9)), top = Math.max(1, ...r.map(x => x[8]|0)); b.textContent = '';
  $('rT').textContent = r.length < 2 ? (mine === 0 && r[0][4] ? 'Финиш' : 'Заезд окончен') : mine === 0 && r[0][4] ? 'Победа, золото твоё' : mine >= 0 ? (r[mine][4] ? `Твоё место: ${mine+1}${X.METAL[mine] ? ', '+X.METAL[mine].name.toLowerCase() : ''}` : 'Не финишировал') : 'Итоги заезда'; const cup = S.g.cup; $('rS').textContent = cup ? `Чемпионат, гонка ${cup.i+1} из ${cup.l.length}. ${S.tk.def.name}, кругов: ${S.g.lp}.` : `${S.tk.def.name}, кругов: ${S.g.lp}. Заезд ${S.g.r} в серии.`; if (md) said(md, r, mine); head(md === 3 ? ['', 'Гонщик', 'Счёт боя', 'Попаданий', 'Разбил машин', 'Очки', 'Всего'] : ['', 'Гонщик', md === 2 ? 'Продержался' : 'Время', 'Лучший круг', 'Подбито', 'Очки', 'Всего']); titles(r); clearTimeout(crownT);
  r.forEach((x, i) => { const tr = document.createElement('tr'), n = cell(R.cleanName(x[1]), SV.CARS[clamp(x[2]|0,0,SV.CARS.length-1)].name+(md === 1 && x[11] != null ? ', '+SV.modes.TEAM[x[11] ? 1 : 0].name : ''), 'nm'), c = document.createElement('i'); tr.className = (x[0] === S.id ? 'me ' : '')+(x[4] && MED[i] || ''); n.dataset.who = x[0]; tr.style.setProperty('--i', r.length-1-i); c.style.background = SV.COLORS[clamp(x[3]|0,0,7)][1]; n.prepend(c);
    const pl = cell(i+1, null, 'pl'); if (x[4] && MED[i]) { const q = document.createElement('div'); q.className = 'md'; q.textContent = i+1; pl.replaceChildren(q); } tr.append(pl, n, ...(md === 3 ? [cell((x[6]|0)+(x[10]|0)*SV.modes.WRECK), cell(x[6]|0), cell(x[10]|0)] : [md === 2 ? cell(V.fmt(+x[4]), i ? null : 'до конца') : x[4] ? cell(V.fmt(+x[4]), i ? '+'+((x[4]-t0)/1000).toFixed(2).replace('.', ',') : 'лидер') : cell('–', 'Не финишировал', 'dnf'), cell(x[5] ? V.fmt(+x[5]) : '–', null, x[5] && x[5] === bl ? 'best' : ''), cell(x[6]|0, x[10] ? 'разбито '+(x[10]|0) : null)]), cell('+'+(x[7]|0), null, 'pt'), cell(x[8]|0, cup ? SV.cup.place(S.g, x[0])+' место' : S.g.r > 1 && (x[8]|0) === top ? 'лидер серии' : null, 'tot')); b.append(tr); }); $('sayR').hidden = !S.net;
  // после последней гонки чемпионата пьедестал один, общий: сначала таблица гонки, потом награждение
  const end = SV.cup.last(S.g); S.crown = false; if (end) crownT = setTimeout(crown, 11000);
  const pod = !end && X.podium(r); $('res').className = pod ? 'pod wait' : ''; $('res').classList.toggle('cup', !!cup || md === 1); ui(); buttons(); $('res').scrollTop = 0; if (!pod) reveal(); else if (X.still) X.skip();
}
// заголовок итогов в командах, выбывании и на арене
function said(md, r, mine) { const g = S.g, M = SV.modes, me = r[mine], pl = mine >= 0 ? `Твоё место: ${mine+1}${X.METAL[mine] ? ', '+X.METAL[mine].name.toLowerCase() : ''}` : 'Итоги заезда'; let t = pl, s = '';
  if (md === 1 && g.ts) { const w = g.ts[2] ? 1 : 0, a = me && me[11] != null ? me[11]|0 : -1; t = `Победа ${M.TEAM[w].of}, ${g.ts[w]} : ${g.ts[1-w]}`; s = `${a < 0 ? '' : a === w ? 'Это твоя команда. ' : `Твоя команда: ${M.TEAM[a].name}. `}${S.tk.def.name}, кругов: ${g.lp}. Побед в серии: Север ${g.tw[0]}, Юг ${g.tw[1]}.`; }
  if (md === 2) { if (mine === 0) t = 'Победа твоя, остальные вылетели'; s = `Выбывание, ${S.tk.def.name}. Каждые ${M.EVERY} секунд вылетал последний.`; }
  if (md === 3) { if (mine === 0) t = 'Арена твоя'; s = `Арена «${S.tk.def.name}», минут: ${g.lp}. За попадание 1 очко, за разбитую машину ещё ${M.WRECK}.`; }
  $('rT').textContent = t; $('rS').textContent = s; }
const head = l => { const h = $('rH'); h.textContent = ''; for (const s of l) h.append(Object.assign(document.createElement('th'), { textContent: s })); };
const runs = l => { const t = document.createElement('td'); t.className = 'run'; for (const p of l) { const s = document.createElement('span'); s.textContent = p||'–'; if (p && p < 4) s.className = MED[p-1]; t.append(s); } return t; };
function titles(r) { const b = $('rN'); b.textContent = ''; for (const q of S.g.tt||[]) { const x = r.find(y => y[0] === q[1]); if (!x) continue; const [n, w] = SV.titles.text(q), d = document.createElement('div'), a = document.createElement('b'), s = document.createElement('span'), m = document.createElement('small'); a.textContent = n; s.textContent = R.cleanName(x[1]); m.textContent = w; d.className = x[0] === S.id ? 'me' : ''; d.append(a, s, m); b.append(d); } b.hidden = !b.children.length; }
/* награждение чемпионата: общий пьедестал с кубком и таблица по гонкам */
let crownT = 0; function crown() {
  clearTimeout(crownT); if (S.phase !== 'res' || S.crown || !SV.cup.last(S.g)) return; S.crown = true; $('res').classList.remove('cup'); const c = S.g.cup, l = c.t.slice(0, 8), mine = l.findIndex(q => q[0] === S.id), b = $('rB'); b.textContent = ''; $('rN').hidden = true;
  $('rT').textContent = mine === 0 ? 'Кубок твой' : mine > 0 ? `Чемпионат: ${mine+1} место` : 'Итоги чемпионата'; $('rS').textContent = `Чемпион: ${R.cleanName(l[0][1])}. Трассы: ${c.l.map(i => SV.TRACKS[i].name).join(', ')}.`; head(['', 'Гонщик', 'Места в гонках', 'Побед', 'Очки']);
  l.forEach((q, i) => { const tr = document.createElement('tr'), n = cell(R.cleanName(q[1]), SV.CARS[q[2]].name, 'nm'), k = document.createElement('i'); tr.className = (q[0] === S.id ? 'me ' : '')+(MED[i]||''); tr.style.setProperty('--i', l.length-1-i); k.style.background = SV.COLORS[q[3]][1]; n.prepend(k); n.dataset.who = q[0]; const pl = cell(i+1, null, 'pl'); if (MED[i]) { const m = document.createElement('div'); m.className = 'md'; m.textContent = i+1; pl.replaceChildren(m); } tr.append(pl, n, runs(q[5]), cell(q[5].filter(p => p === 1).length), cell(q[4], null, 'tot')); b.append(tr); });
  const pod = X.podium(l.map(q => [q[0], q[1], q[2], q[3], 1, q[4]]), true); $('res').className = pod ? 'pod wait' : ''; ui(); buttons(); $('res').scrollTop = 0; if (!pod) reveal(); else if (X.still) X.skip();
}
/* сначала пьедестал, потом таблица */
function stage() { const d = X.pod; if (!d) return; const k = now()-d.t0, q = d.shots.find(z => k >= z.a && k < z.b), i = q ? q.c.i : -1; if (i !== d.last) { d.last = i; const c = $('card'); c.hidden = i < 0; if (q) { const x = q.c.row; c.className = MED[i]; $('cdM').textContent = X.METAL[i].name; $('cdP').textContent = i+1; $('cdN').textContent = R.cleanName(x[1]); $('cdT').textContent = SV.CARS[clamp(x[2]|0,0,SV.CARS.length-1)].name+'   '+(d.cup ? 'Очки: '+x[5] : S.g.md === 3 ? 'Счёт: '+((x[6]|0)+(x[10]|0)*SV.modes.WRECK) : V.fmt(+x[4])); } } if (k >= d.wide && $('res').classList.contains('wait')) reveal(); }
function reveal() { const e = $('res'); e.classList.remove('wait'); e.classList.add('in'); $('card').hidden = true; if (X.still) return;
  // очки набегают на глазах
  const t0 = now(), L = [...$('rB').children].filter(tr => tr.querySelector('.pt')).map((tr, i, a) => { const p = tr.querySelector('.pt'), q = tr.querySelector('.tot').firstChild; return { p: p.firstChild, q, n: +p.textContent, m: +q.data, d: .35+(a.length-1-i)*.09 }; }); const step = () => { if (S.phase !== 'res') return; let go = false; for (const o of L) { const k = clamp((now()-t0-o.d)/.9, 0, 1), v = Math.round(o.n*(1-(1-k)*(1-k))); o.p.data = '+'+v; o.q.data = String(o.m-o.n+v); if (k < 1) go = true; } if (go) requestAnimationFrame(step); }; step(); }
function buttons() { const h = isHost(), c = S.g.cup, last = SV.cup.last(S.g); $('bCrown').hidden = !last || S.crown; $('bAgain').hidden = !h || (last && !S.crown); $('bNext').hidden = !h || !!c || S.g.md === 3; $('bLob').hidden = !h; $('rW').hidden = h; $('bLob').textContent = c && !last ? 'Закончить чемпионат' : 'В лобби'; $('rW').textContent = c && !last ? 'Следующую гонку запускает ведущий: '+SV.TRACKS[c.l[c.i+1]].name+'.' : 'Следующий заезд выбирает ведущий.';
  if (c) { $('bAgain').textContent = last ? 'Новый чемпионат' : 'Следующая гонка: '+SV.TRACKS[c.l[c.i+1]].name; return; } $('bAgain').textContent = S.ents.length > 1 ? 'Реванш' : 'Ещё раз'; $('bNext').textContent = 'Следующая трасса: '+SV.TRACKS[(S.g.tr+1)%SV.RACES].name; }

/* ---------- экраны ---------- */
function ui() {
  const p = S.phase, L = p === 'lobby', menu = p === 'menu' || L || p === 'join'; $('menu').hidden = !menu; $('home').hidden = L; $('lobby').hidden = !L; $('hud').hidden = p !== 'race'; $('touch').hidden = !(p === 'race' && isTouch); document.body.classList.toggle('touch', isTouch); document.body.dataset.p = p; document.body.classList.toggle('ta', !!(S.g && S.g.ta)); if (p !== 'menu' && SV.rec.open) SV.rec.show(false); $('res').hidden = p !== 'res'; if (p !== 'res') { X.clear(); $('card').hidden = true; } $('pause').hidden = !S.pause; if (menu) garage();
  if (L) { const h = isHost(), r = roster(), g = S.g, hid = S.net ? S.net.hostId : S.id, rd = r.filter(q => q.rd).length; $('inv').hidden = !S.net; $('code').textContent = S.net ? S.net.code : ''; $('pc').textContent = S.net ? `Игроков: ${r.length} из 8, готовы: ${rd}` : g.bt ? 'Гонка против ботов' : 'Гонка без ботов'; const ul = $('plist'); ul.textContent = ''; const tot = g.pt||{};
    if (S.net) r.forEach(q => { const li = document.createElement('li'), i = document.createElement('i'), a = document.createElement('span'), b = document.createElement('em'); i.style.background = SV.COLORS[q.k][1]; a.textContent = q.n; const s = document.createElement('small'); s.textContent = [SV.CARS[q.c].name, q.id === hid ? 'ведущий' : '', q.me ? 'это ты' : '', g.md === 1 ? (q.sd ? 'за '+SV.modes.TEAM[q.sd-1].name : 'команда любая') : '', tot[q.id] ? tot[q.id]+' очков' : ''].filter(Boolean).join(', '); a.append(s); b.textContent = q.rd ? 'Готов' : 'Ждём'; b.className = q.rd ? 'ok' : ''; li.dataset.who = q.id; li.append(i, a, b); ul.append(li); }); $('sayL').hidden = !S.net;
    const mb = SV.MAXCAR-r.length, bx = $('nBt'); if (h && g.bt > mb) g.bt = mb; if (!bx.children.length) for (let i = 0; i < 8; i++) { const b = document.createElement('button'); b.type = 'button'; b.textContent = i || 'Без ботов'; b.dataset.n = i; bx.append(b); } [...bx.children].forEach((b, i) => { b.disabled = !h || i > mb; b.classList.toggle('no', i > mb); b.setAttribute('aria-pressed', i === Math.min(g.bt, mb)); }); const md = g.md|0, M = SV.modes; $('sMd').value = md; $('mdn').hidden = !md; $('mdn').textContent = M.LIST[md][1]; $('tmB').hidden = md !== 1; [...$('nSd').children].forEach((b, i) => b.setAttribute('aria-pressed', [1,2,0][i] === opt.sd)); $('lCp').hidden = !!md; $('lTr').hidden = md === 3; $('lLp').hidden = md === 2; $('lLp').firstChild.data = md === 3 ? 'Минуты' : 'Круги'; $('sMd').disabled = !h; $('lSk').hidden = !g.bt; $('sCp').value = g.cup ? g.cup.l.length : 0; $('lTr').firstChild.data = g.cup ? 'Первая трасса' : 'Трасса'; $('bMix').hidden = !g.cup || !h; $('sTr').value = g.tr; $('sTm').value = g.tm|0; $('sSs').value = g.ss|0; $('sLp').value = g.lp; $('sSk').value = [.86,.95,1.04].reduce((a, b) => Math.abs(b-g.sk) < Math.abs(a-g.sk) ? b : a); $('trn').textContent = g.cup ? 'Едем по порядку: '+g.cup.l.map(i => SV.TRACKS[i].name).join(', ')+'. Очки складываются, чемпиону кубок.' : SV.TRACKS[g.tr].note; for (const i of ['sCp','sTr','sTm','sSs','sLp','sSk']) $(i).disabled = !h;
    const alone = !S.net; $('bGo').hidden = late; $('bGo').textContent = alone ? 'Старт' : ready ? 'Не готов' : 'Готов'; $('bGo').classList.toggle('hot', alone || !ready); $('bForce').hidden = alone || late || !h || !ready || rd === r.length; $('wait').hidden = alone; $('wait').textContent = late ? 'Гонка уже идёт. Ты поедешь в следующей, пока выбери машину.' : rd === r.length ? 'Все готовы, стартуем.' : 'Старт, когда все нажмут «Готов».'; }
  V.size();
}
const ST = [['Скорость', c => (c.max-57.5)/11], ['Разгон', c => (8.4-SV.sprint(c, 43))/4.6], ['Сцепление', c => (c.grip-3)/8.5], ['Занос', c => (c.keep-.3)/.55], ['Прочность', c => (c.hp-180)/270], ['Тормоза', c => (c.brk-34)/29], ['Обочина', c => (c.off-.25)/.7], ['Вес', c => (c.mass-.45)/1.5]];
function garage() { const c = SV.CARS[opt.car]; $('cName').textContent = c.name; $('cType').textContent = c.type; const [tn, tt] = $('cTop').children; tn.textContent = c.name; tt.textContent = c.type; $('cFeel').textContent = c.feel; $('stats').innerHTML = ST.map(([n, f]) => `<span>${n}</span><div><i style="width:${Math.round(clamp(f(c), .06, 1)*100)}%"></i></div>`).join(''); $('cols').innerHTML = SV.COLORS.map((k, i) => `<button style="background:${k[1]}" aria-label="${k[0]}" title="${k[0]}" aria-pressed="${i === opt.col}" data-i="${i}"></button>`).join(''); }
function pickCar(d) { opt.car = (opt.car+d+SV.CARS.length)%SV.CARS.length; store.set('car', opt.car); SV.audio.sfx('ui'); SV.audio.rev(opt.car); showroom(); ui(); }
function say(m) { $('msg').hidden = !m; $('msg').textContent = m||''; }
function reset() { S.net = null; S.id = 'me'; S.off = null; S.meta.clear(); S.seen.clear(); S.ring = []; S.g = null; S.r = 0; S.solo = false; S.pause = false; ready = 0; late = false; }
function toMenu(m) { $('home').classList.remove('called'); if (S.net) { S.net.onEnd = () => {}; S.net.leave(); } reset(); S.phase = 'menu'; SV.audio.mode(false); showroom(); ui(); say(m); if (location.hash) history.replaceState(null, '', location.pathname+location.search); }
function wire(n) { S.net = n; S.id = n.id; n.onPeer = onPeer; n.onLeft = onLeft; n.onHost = onHost; n.onEnd = m => { S.net = null; toMenu(m); }; }
let busy = false; async function guard(btn, txt, f) { if (busy) return; busy = true; const was = btn.textContent; btn.textContent = txt; btn.disabled = true; say(''); try { await f(); } catch (e) { reset(); S.phase = 'menu'; ui(); say(e.message); } btn.textContent = was; btn.disabled = false; busy = false; }
const saveNick = () => { opt.nick = $('nick').value; store.set('nick', opt.nick); };
$('bHost').onclick = () => { SV.audio.init(); saveNick(); guard($('bHost'), 'Создаём комнату…', async () => { let n; for (let i = 0; i < 4 && !n; i++) try { n = await SV.hostGame(SV.newCode()); } catch (e) { if (e.message !== 'busy') throw e; } if (!n) throw new Error('Не получилось создать комнату, попробуйте ещё раз.'); reset(); S.g = fresh(S.tk.idx); wire(n); history.replaceState(null, '', '#'+n.code); toLobby(); }); };
const join = code => guard($('bJoin'), 'Входим…', async () => { if (code.length < 4) throw new Error('Введите код комнаты: пять букв и цифр.'); S.phase = 'join'; const n = await SV.joinGame(code); reset(); S.phase = 'join'; wire(n); history.replaceState(null, '', '#'+code); for (const [id, p] of n.peers) onPeer(id, p, true); });
$('bJoin').onclick = () => { SV.audio.init(); saveNick(); join(SV.cleanCode($('jc').value)); }; $('jc').onkeydown = e => { if (e.key === 'Enter') $('bJoin').click(); };
$('bSolo').onclick = () => { SV.audio.init(); saveNick(); say(''); reset(); S.solo = true; S.g = fresh(S.tk.idx); toLobby(); };
$('nick').value = opt.nick; $('nick').oninput = saveNick;
// заезд на время: один на трассе, условия для всех одни
SV.rec.init({ opt, nick(v) { $('nick').value = v; saveNick(); }, car(i) { opt.car = i; store.set('car', i); SV.audio.init(); SV.audio.rev(i); showroom(); ui(); }, start(tr) { SV.audio.init(); say(''); reset(); S.solo = true; S.g = SV.ta.fresh(tr); startRace(); } });
SV.visits.init({ opt, touch: isTouch }); SV.talk.init();
$('bLeave').onclick = $('bQuit').onclick = () => toMenu(''); $('pOut').onclick = () => { const ta = S.g && S.g.ta, tr = S.tk.idx; toMenu(''); if (ta) SV.rec.show(true, tr); }; $('bGo').onclick = () => { SV.audio.init(); if (!S.net) return startRace(); ready = ready ? 0 : 1; SV.audio.sfx('ui'); ui(); }; $('bForce').onclick = () => startRace();
$('bAgain').onclick = () => startRace(); $('bNext').onclick = () => startRace((S.g.tr+1)%SV.RACES); $('bLob').onclick = toLobby; $('bEnd').onclick = () => { S.endNow = true; };
$('bCopy').onclick = async () => { const u = location.href.replace(/#.*$/, '')+'#'+S.net.code; try { if (isTouch && navigator.share) await navigator.share({ title: 'Семь ветров', text: 'Заходи в гонку, код '+S.net.code, url: u }); else { await navigator.clipboard.writeText(u); $('bCopy').textContent = 'Ссылка скопирована'; } } catch (e) { if (e.name !== 'AbortError') window.prompt('Скопируйте ссылку', u); } setTimeout(() => { $('bCopy').textContent = 'Поделиться ссылкой'; }, 2200); };
$('cPrev').onclick = () => pickCar(-1); $('cNext').onclick = () => pickCar(1); $('cols').onclick = e => { const b = e.target.closest('button'); if (b) { opt.col = +b.dataset.i; store.set('col', opt.col); showroom(); ui(); } };
SV.TRACKS.forEach((t, i) => { if (!t.arena) $('sTr').add(new Option(t.name, i)); }); SV.modes.LIST.forEach((t, i) => $('sMd').add(new Option(t[0], i)));
// режим меняет ведущий: у арены своя площадка, чемпионат бывает только из обычных гонок
$('sMd').onchange = e => { const g = S.g, k = opt.md = +e.target.value; store.set('md', k); const tr = k === 3 ? SV.modes.arena() : loop(g.tr); Object.assign(g, { md: k, tr, pt: {}, tw: [0, 0], cup: k ? null : SV.cup.make(opt.cp, tr) }); V.track(tr, atm(g)); showroom(); ui(); };
$('nSd').append(...[1,2,0].map(k => { const b = document.createElement('button'), i = document.createElement('i'); b.type = 'button'; if (k) { i.style.background = SV.COLORS[SV.modes.TEAM[k-1].col][1]; b.append(i, SV.modes.TEAM[k-1].name); } else b.append('Любая'); b.onclick = () => { opt.sd = k; store.set('sd', k); SV.audio.sfx('ui'); ui(); }; return b; }));
 $('sTr').onchange = e => { S.g.tr = +e.target.value; store.set('tr', S.g.tr); if (S.g.cup) S.g.cup = SV.cup.make(S.g.cup.l.length, S.g.tr); V.track(S.g.tr, atm(S.g)); showroom(); ui(); };
$('sCp').onchange = e => { opt.cp = +e.target.value; store.set('cp', opt.cp); S.g.cup = SV.cup.make(opt.cp, S.g.tr); S.g.pt = {}; ui(); }; $('bMix').onclick = () => { S.g.cup = SV.cup.make(S.g.cup.l.length, S.g.tr); SV.audio.sfx('ui'); ui(); }; $('bCrown').onclick = () => crown();
SV.TIMES.forEach((t, i) => $('sTm').add(new Option(t[1], i))); SV.SEASONS.forEach((t, i) => $('sSs').add(new Option(t[1], i)));
for (const [i, k] of [['sTm','tm'],['sSs','ss']]) $(i).onchange = e => { S.g[k] = opt[k] = +e.target.value; store.set(k, opt[k]); V.track(S.g.tr, atm(S.g)); showroom(); ui(); }; $('sLp').onchange = e => { S.g.lp = +e.target.value; }; $('sSk').onchange = e => { S.g.sk = opt.sk = +e.target.value; store.set('sk', opt.sk); };
$('nBt').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled || !isHost()) return; S.g.bt = opt.bt = +b.dataset.n; store.set('bt', opt.bt); SV.audio.sfx('ui'); ui(); };
$('leg').innerHTML = SV.WINDS.map((w, i) => `<div><span class="ic" style="--c:${w.col}">${SV.icon(i, w.col, 3)}</span><span><b>${w.name}</b>: ${w.hint}</span></div>`).join('');
$('sGf').value = String(store.get('q', -1)); $('sGf').onchange = e => { store.set('q', +e.target.value); try { localStorage.removeItem('sv.ease2'); localStorage.removeItem('sv.low'); } catch (x) { /* хранилище закрыто */ } if (!S.net && !$('home').hidden) location.reload(); else say('Графика изменится после обновления страницы.'); }; $('soft').hidden = !SV.gfx.soft || /[?&]q=/.test(location.search);
$('pGo').onclick = () => setPause(false); $('pSnd').onclick = mute; function mute() { const v = SV.audio.toggle(); store.set('snd', v); $('pSnd').textContent = v ? 'Выключить звук' : 'Включить звук'; }
$('wPrev').onclick = () => V.spec(-1); $('wNext').onclick = () => V.spec(1);
function setPause(v) { if (v && !S.pause) S.pAt = now(); if (!v && S.pause && S.solo) { const d = now()-S.pAt; S.g.st += d; if (S.g.ff) S.g.ff += d; } S.pause = v; $('pN').textContent = S.g && S.g.ta ? 'Время стоит. Начать круг заново можно клавишей R.' : S.solo ? 'Гонка стоит, никто не уедет.' : 'Гонка по сети продолжается без тебя.'; $('pause').hidden = !v; }
if (!opt.snd) { SV.audio.toggle(); $('pSnd').textContent = 'Включить звук'; }

// весь экран: кнопка в меню и клавиша F
const full = () => { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {}); }, () => {}); };
$('bFull').onclick = full; $('bFull').hidden = !document.documentElement.requestFullscreen; addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName||'')) { e.preventDefault(); full(); } });
for (const n of ['pointerdown', 'keydown']) addEventListener(n, e => { if (S.phase === 'res' && X.pod && $('res').classList.contains('wait') && now()-X.pod.t0 > .6 && !e.repeat) { e.preventDefault(); X.skip(); } });

/* ---------- цикл ---------- */
let last = now();
function logic(raw) {
  if (S.phase === 'race') { const gp = pad(); if (gp && gp.edge(9)) tap.esc = 1; if (tap.esc) setPause(!S.pause); if (tap.mute) mute(); if (S.me && S.me.fin) { if (tap.l || tap.prev) V.spec(-1); if (tap.r || tap.swap) V.spec(1); } V.cam.back = key.back; if (tap.say) { if (!S.g.ta) SV.talk.toggle(); } if (SV.talk.open) for (let i = 1; i < 9; i++) if (tap['s'+i]) { SV.talk.send(i-1); delete tap['s'+i]; } if (tap.ghost && S.g.ta) SV.ghost.cycle(); input.jump = tap.up || (isTouch && tap.use) || (tap.pad = 0);
    // кадры могут проседать: время гонки при этом не отстаёт от остальных
    if (!(S.solo && S.pause)) for (let left = Math.min(.6, raw); left > 1e-4 && S.phase === 'race'; left -= .1) { S.lag = Math.max(0, left-.1); R.race(Math.min(.1, left), input); for (const k in tap) delete tap[k]; } S.lag = 0; }
  else if (S.phase === 'res') { if (X.pod) stage(); else R.idle(Math.min(.1, raw)); } else if (S.phase === 'lobby' && S.net && isHost() && S.g.ph === 'lobby') { const r = roster(); if (r.every(p => p.rd)) startRace(); }
  for (const k in tap) delete tap[k]; netTick();
}
function frame() { requestAnimationFrame(frame); const t = now(), raw = t-last; last = t; if (raw <= 0) return; logic(raw); const w = SV.ta.lead(); SV.ghost.frame(Math.min(.1, raw)); V.draw(Math.min(.1, raw)); SV.ta.back(w); V.hud(); if (S.phase === 'race') V.adapt(raw); }
// вкладка свёрнута: гонка не должна замирать у остальных, тикаем из воркера
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); w.onmessage = () => { if (!document.hidden || !S.net) return; const t = now(), raw = t-last; last = t; if (raw > 0) logic(raw); }; } catch (e) { /* без воркера просто замрём */ }
addEventListener('pagehide', () => { if (S.net) S.net.leave(); });
// одиночная гонка: свернули вкладку или заблокировали телефон — ставим паузу, иначе часы гонки уйдут вперёд без машин
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.phase === 'race' && S.solo && !S.pause) setPause(true); } else SV.audio.wake(); });
// iPhone глушит звук после блокировки экрана: оживляем его при первом касании или нажатии
for (const n of ['pointerdown','keydown','touchend']) addEventListener(n, () => SV.audio.init(), { capture: true, passive: true });
$('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); say('Видеокарта сбросила картинку. Обновите страницу.'); });
V.results = results;

(async () => {
  let done = 0; const all = 6+SV.TEXN, tick = () => { done++; $('bootB').style.width = Math.min(100, done/all*92)+'%'; };
  try { V.init(); await Promise.all([SV.loadCars(tick), SV.loadTex(tick)]); await SV.kit.makeSigns(); V.ready(); } catch (e) { $('bootS').textContent = 'Не получилось загрузить игру. Обновите страницу. Нужен браузер с WebGL 2.'; throw e; }
  await new Promise(r => setTimeout(r, 30)); V.track(loop(-1), atm(null)); S.phase = 'menu'; showroom(); ui(); $('boot').remove(); last = now(); frame();
  const c = SV.cleanCode(location.hash); if (c.length >= 4) { $('jc').value = c; $('home').classList.add('called'); say('Тебя позвали в гонку. Впиши имя и нажми «Войти».'); if (!isTouch) $('nick').focus(); }
})();
})();
