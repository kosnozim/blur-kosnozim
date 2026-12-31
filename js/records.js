/* Семь ветров — заезд на время и рекорды трасс.
   Условия у всех одни: пустая трасса, без ботов, бонусов и повреждений, летняя ночь, физика ровно 120 шагов в секунду
   на любом компьютере. Круг меряется от черты до черты, до тысячных.

   Таблица: на каждую пару «трасса/машина» по одному лучшему времени от каждого имени. Списки складываются в любом порядке
   с одним итогом, поэтому копия лежит у каждого в браузере, а новые рекорды приходят двумя путями:
   - из общей таблицы (server/records.gs), если её адрес вписан в SERVER;
   - от игроков, с которыми ты в одной комнате. */
(function (root) {
'use strict';
const SV = root.SV, S = SV.game, R = SV.rules, V = () => SV.view;
const SERVER = 'https://script.google.com/macros/s/AKfycbwl8LxELxzU3ZABd9iZHfM-46lIAf_90rgiFbAtfox0MRmknlEPABO6CHla5KdD9PVC/exec'; // общая таблица (server/records.gs)
const VER = 1, KEEP = 20, SAVE = 'sv.rec3', H = 1/120, RUN = 150;
/* В общей таблице перед именем стоит знак машины: ① — первая, ② — вторая. Он же говорит, по каким правилам ехали.
   Изменилась скорость машин или трасса — старые времена несравнимы: сдвинь MARK к другим знакам (0x24D0 — ⓐ, ⓑ…) и подними цифру в SAVE.
   Строки без нынешнего знака игра не показывает. Сам скрипт в Google при этом трогать не надо: он хранит шесть списков на трассу,
   и машина с номером c лежит в списке c%6 */
const MARK = 0x2460, CARS = SV.CARS.length;
const pack = b => { const o = {}; for (const k in b) { const [tr, c] = k.split('/'), q = tr+'/'+c%6; (o[q] = o[q]||[]).push(...b[k].map(r => [String.fromCharCode(MARK+(+c))+r[0], ...r.slice(1)])); } return o; };
const unpack = b => { const o = {}; for (const k in b) for (const r of Array.isArray(b[k]) ? b[k] : []) { if (!Array.isArray(r) || typeof r[0] !== 'string') continue; const c = r[0].charCodeAt(0)-MARK; if (c >= 0 && c < CARS && c%6 === +k.split('/')[1]) (o[k.split('/')[0]+'/'+c] = o[k.split('/')[0]+'/'+c]||[]).push([r[0].slice(1), ...r.slice(1)]); } return o; };
// быстрее этого круг не проехать даже на предельной скорости, секунды
const MIN = SV.LAPMIN = { salt: 26.5, light: 25.2, pass: 22.4, river: 22.8, taiga: 24.5, cliff: 24.5, forest: 22.2, ice: 25, gp: 24.4 };

/* ---------- таблица ---------- */
const board = {}, fmt = ms => `${Math.floor(ms/6e4)}:${(Math.floor(ms/1e3)%60+'').padStart(2, '0')},${(ms%1e3+'').padStart(3, '0')}`, low = n => n.toLowerCase();
// строка: [имя, время мс, когда (секунды), [семь промежуточных отсечек]]
function clean(tr, r) {
  if (!Array.isArray(r) || typeof r[0] !== 'string' || !r[0].trim()) return null; const ms = r[1], at = r[2], sp = r[3];
  if (!Number.isInteger(ms) || ms < MIN[tr]*1000 || ms > 6e5 || !Number.isInteger(at) || at < 17e8 || at > Date.now()/1000+172800) return null;
  const ok = Array.isArray(sp) && sp.length === 7 && sp.every((v, i) => Number.isInteger(v) && v > (i ? sp[i-1] : 0) && v < ms); return [R.cleanName(r[0]), ms, at, ok ? sp.slice() : []];
}
function merge(tr, car, rows) {
  if (!Object.hasOwn(MIN, tr) || !(car >= 0 && car < CARS) || !Array.isArray(rows)) return false; const k = tr+'/'+(car|0), m = new Map((board[k]||[]).map(r => [low(r[0]), r])); let ch = false;
  for (const q of rows.slice(0, 60)) { const r = clean(tr, q); if (!r) continue; const o = m.get(low(r[0])); if (!o || r[1] < o[1] || (r[1] === o[1] && r[2] < o[2])) { m.set(low(r[0]), r); ch = true; } }
  if (!ch) return false; const was = JSON.stringify(board[k]||[]); board[k] = [...m.values()].sort((a, b) => a[1]-b[1] || a[2]-b[2] || (low(a[0]) < low(b[0]) ? -1 : 1)).slice(0, KEEP); return JSON.stringify(board[k]) !== was;
}
const mergeAll = b => { let ch = false; if (b && typeof b === 'object') for (const k in b) { const [tr, c] = k.split('/'); if (merge(tr, +c, b[k])) ch = true; } return ch; };
// лучшие на трассе: у каждого имени одна строка; car −1 — на любой машине
function top(tr, car) { const m = new Map(); for (let c = 0; c < CARS; c++) if (car == null || car < 0 || car === c) for (const r of board[tr+'/'+c]||[]) { const o = m.get(low(r[0])); if (!o || r[1] < o.ms) m.set(low(r[0]), { name: r[0], ms: r[1], at: r[2], sp: r[3], car: c }); } return [...m.values()].sort((a, b) => a.ms-b.ms || a.at-b.at); }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(board)); } catch (e) { /* хранилище закрыто */ } };
try { mergeAll(JSON.parse(localStorage.getItem(SAVE))); } catch (e) { /* первый запуск */ }
const changed = () => { save(); panel(); draw(); if (SV.week) SV.week.menu(); };

/* ---------- общая таблица ---------- */
let state = 'none', busy = false, again = false;
// на своём компьютере разработчика общая таблица не трогается: проверки не должны оставлять в ней следов
const url = () => { try { return new URLSearchParams(location.search).get('records')||(/^(localhost|127\.|\[::1\])/.test(location.hostname) ? '' : SERVER); } catch (e) { return ''; } };
const call = async body => { const c = new AbortController(), tm = setTimeout(() => c.abort(), 15000); try { const r = await fetch(url(), body ? { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, signal: c.signal } : { signal: c.signal }), j = await r.json(); if (!j || j.v !== VER || typeof j.b !== 'object') throw new Error('чужой ответ'); return j.b; } finally { clearTimeout(tm); } };
// чего в общей таблице ещё нет: такое дошлём, в том числе то, что не ушло без связи
const missing = b => { const o = {}; for (const k in board) { const have = new Map((Array.isArray(b[k]) ? b[k] : []).filter(Array.isArray).map(r => [low(String(r[0])), r[1]])), full = have.size >= KEEP ? Math.max(...have.values()) : 1e9, l = board[k].filter(r => { const h = have.get(low(r[0])); return h == null ? r[1] < full : r[1] < h; }); if (l.length) o[k] = l; } return o; };
async function sync() {
  if (!url()) return; if (busy) { again = true; return; } busy = true;
  try { const W = SV.week; let raw = await call(), b = unpack(raw), ch = mergeAll(b); if (W && W.take(raw)) ch = true; const m = missing(b), wm = W && W.missing(raw); if (Object.keys(m).length || wm) { const o = pack(m); for (const k in wm) (o[k] = o[k]||[]).push(...wm[k]); raw = await call(JSON.stringify({ v: VER, b: o })); b = unpack(raw); ch = mergeAll(b) || ch; if (W && W.take(raw)) ch = true; } state = 'ok'; if (ch) changed(); else draw(); } catch (e) { state = 'off'; draw(); }
  busy = false; if (again) { again = false; sync(); }
}

/* ---------- обмен в комнате: по одному списку за раз, по кругу ---------- */
let turn = 0, li = 0, chunkAt = 0, chunk = 0; const heard = new Map();
const say = t => { if (t < chunkAt) return chunk; chunkAt = t+.4; turn++; const g = turn%2 && SV.ghost ? SV.ghost.piece() : null; if (g) return chunk = [turn, '*', ...g]; const w = turn%4 === 0 && SV.week ? SV.week.say() : null; if (w) return chunk = [turn, '#', ...w]; const l = Object.keys(board).filter(k => board[k].length); if (!l.length) return chunk = 0; const k = l[li++%l.length], [tr, c] = k.split('/'); return chunk = [turn, tr, +c, board[k].slice(0, 10)]; };
const hear = (id, k) => { if (!Array.isArray(k) || heard.get(id) === k[0]) return; heard.set(id, k[0]); if (k[1] === '*') { if (SV.ghost) SV.ghost.hear(id, k.slice(2)); return; } if (k[1] === '#' ? SV.week && SV.week.merge(k[2], k[3]) : merge(k[1], k[2], k[3])) { changed(); sync(); } };

/* ---------- заезд ---------- */
const TA = SV.ta = {
  fresh: tr => ({ ...R.freshG(tr, 0, 0), ta: 1, bt: 0, lp: 999 }),
  setup() { Object.assign(S, { run: false, tick: 0, acc: 0, split: [], ref: null }); if (!S.g.ta) return; for (const k of S.tk.kites) k.off = 1e9; const e = S.me; SV.place(e, S.tk, S.tk.L-RUN, 0, -1); ref(); panel(); },
  // круг заново: та же точка перед чертой, машина уже катится
  restart(e) { SV.place(e, S.tk, S.tk.L-RUN, 0, -1); e.vx = Math.sin(e.h)*30; e.vz = Math.cos(e.h)*30; e.drift = false; S.split = []; if (SV.ghost) SV.ghost.restart(); if (V().cam) { V().cam.snap = true; V().cam.h = e.h; } V().toast('Круг заново', 1); },
  race(dt, input, rt) {
    const e = S.me, u = e.ctl; if (input) input.drive(e); u.use = 0; if (rt < 0) { e.vx = e.vz = 0; Object.assign(u, { drift: false, thr: 0, brk: 0 }); return; }
    S.run = true; S.acc += dt; while (S.acc >= H) { S.acc -= H; S.tick++; const cp = e.cp; SV.step(e, H, S.tk, R.phys); if (e.cp === cp+1) mark(e); if (SV.ghost) SV.ghost.tick(e); } e.braking = u.brk > 0;
  },
  cross(e) { const t = when(e, 0); if (e.lap > 0) done(e, Math.round(t-e.lap0)); e.lap0 = t; S.split = []; if (SV.ghost) SV.ghost.cross(e, t); },
  // шаг физики не совпадает с кадром: на остаток времени машину дорисовываем по скорости
  lead() { const e = S.me; if (!S.run || !e || S.phase !== 'race') return null; const was = [e.x, e.y, e.z, e.h], r = S.acc; e.x += e.vx*r; e.y += e.vy*r; e.z += e.vz*r; e.h += e.yaw*r; return was; },
  back(w) { if (w) [S.me.x, S.me.y, S.me.z, S.me.h] = w; },
};
// миг, когда машина пересекла отметку s: конец шага минус то, что проехала после неё
const when = (e, s) => (S.tick*H-(e.s-s)/Math.max(5, e.vx*Math.sin(e.ta)+e.vz*Math.cos(e.ta)))*1000;
const ref = () => { const l = top(S.tk.def.key), m = SV.ghost && SV.ghost.mode === 'mine' ? l.find(q => S.me && low(q.name) === low(S.me.name)) : null; S.ref = (m && m.sp.length === 7 ? m : l.find(q => q.sp.length === 7))||null; if (SV.ghost) SV.ghost.pick(); };
const diff = d => (d < 0 ? '−' : '+')+(Math.abs(d)/1000).toFixed(2).replace('.', ',');
function mark(e) { if (e.lap < 0) return; const k = e.cp, t = Math.round(when(e, k*S.tk.L/SV.CP)-e.lap0); S.split[k-1] = t; if (S.ref && V().delta) V().delta(t-S.ref.sp[k-1]); }
function done(e, ms) {
  const tr = S.tk.def.key, was = top(tr), best = was[0], mine = was.find(q => low(q.name) === low(e.name)), row = [e.name, ms, Math.floor(Date.now()/1000), S.split.length === 7 && !S.split.includes(undefined) ? S.split.slice() : []];
  if (!e.best || ms < e.best) e.best = ms; const ch = merge(tr, e.car, [row]); if (SV.ghost && (!mine || ms < mine.ms)) SV.ghost.keep(e, ms);
  const wk = SV.week ? SV.week.lap(tr, e.car, row) : null, inW = wk && S.g.wk;
  if (inW && wk.best && wk.place === 1 && best && ms >= best.ms) { V().banner('Лидер недели', fmt(ms), 'gold', 4); V().sfx('fin'); }
  else if (!best || ms < best.ms) { V().banner('Рекорд трассы', fmt(ms)+(best ? `, быстрее на ${((best.ms-ms)/1000).toFixed(3).replace('.', ',')}. Было у: ${best.name}` : ''), 'gold', 4); V().sfx('fin'); }
  else if (inW) { V().toast(wk.best ? `${fmt(ms)}: ${wk.place} место недели` : `${fmt(ms)}, лучший круг недели был быстрее`, 2.8); V().sfx('lap'); }
  else { const p = top(tr).findIndex(q => low(q.name) === low(e.name))+1; V().toast(!mine || ms < mine.ms ? `${fmt(ms)}: ${p} место на трассе` : `${fmt(ms)}, ${diff(ms-mine.ms)} к твоему лучшему`, 2.8); V().sfx('lap'); }
  ref(); if (ch || (wk && wk.best)) { changed(); sync(); } else panel();
}

/* ---------- на экране ---------- */
const D = typeof document === 'undefined' ? null : document, $ = id => D.getElementById(id), el = (t, c, s) => { const e = D.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
let hook = null, open = false, sel = 0, only = -1;
// во время заезда: пятёрка лучших слева
function panel() { if (!D || !S.g || !S.g.ta || !S.tk) return; const wk = S.g.wk && SV.week.info(SV.week.cur()), l = wk ? wk.rows.map(r => ({ name: r[0], ms: r[1] })) : top(S.tk.def.key), i = l.findIndex(q => S.me && low(q.name) === low(S.me.name)), show = l.slice(0, 5), o = $('tr'); if (i > 4) show[4] = l[i]; o.textContent = ''; if (!l.length) o.append(el('li', 'no', 'Рекорда ещё нет, поставь первый')); for (const q of show) { const n = l.indexOf(q), li = el('li', n === i ? 'me' : ''); li.append(el('b', '', n+1), el('span', '', q.name), el('em', '', fmt(q.ms))); o.append(li); } $('tRec').textContent = l[0] ? fmt(l[0].ms) : '–'; $('tRecL').textContent = wk ? 'Лидер недели' : 'Рекорд трассы'; }
const day = at => new Date(at*1000).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }).replace(' г.', '');
function draw() {
  if (!D || !open) return; const T = SV.TRACKS, ol = $('kT'), WK = SV.week.info(SV.week.cur()), wk = sel === 'w'; ol.textContent = '';
  { const q = WK.rows[0], li = el('li', 'wk'), b = el('button'), w = el('span', 'w', q ? q[0] : 'лидера ещё нет'); b.type = 'button'; b.setAttribute('aria-pressed', wk); w.append(el('small', '', WK.auto)); b.append(el('span', 'n', 'Неделя: '+WK.track), w, el('em', '', q ? fmt(q[1]) : '–')); b.onclick = () => { sel = 'w'; draw(); $('kT').children[0].firstChild.focus(); }; li.append(b); ol.append(li); }
  T.forEach((t, i) => { if (t.arena) return; const q = top(t.key, only)[0], li = el('li'), b = el('button', q ? '' : 'no'), n = el('span', 'n', t.name), w = el('span', 'w', q ? q.name : 'рекорда ещё нет'); b.type = 'button'; b.setAttribute('aria-pressed', i === sel); if (q) w.append(el('small', '', SV.CARS[q.car].name)); b.append(n, w, el('em', '', q ? fmt(q.ms) : '–')); b.onclick = () => { sel = i; draw(); $('kT').children[i+1].firstChild.focus(); }; li.append(b); ol.append(li); });
  const t = T[wk ? WK.tr : sel], l = wk ? WK.rows.map(r => ({ name: r[0], ms: r[1], at: r[2], car: WK.car })) : top(t.key, only), nick = low(R.cleanName($('kM').value)), b = $('kB'); $('kN').textContent = wk ? 'Трасса недели: '+t.name : t.name; $('kI').textContent = wk ? `Все едут на одной машине: ${WK.auto}. В зачёт идёт лучший круг за неделю, осталось ${SV.week.left()}. Победитель получит ${SV.week.PRIZE} ★ в гараж.` : t.note; past(wk); b.textContent = '';
  l.slice(0, 10).forEach((q, i) => { const r = el('tr', low(q.name) === nick ? 'me' : ''), p = el('td', 'pl'); if (i < 3) { const m = el('div', 'md '+['gold','silver','bronze'][i], i+1); p.append(m); } else p.textContent = i+1; r.append(p, el('td', 'nm', q.name), el('td', '', SV.CARS[q.car].name), el('td', 'dt', day(q.at)), el('td', 'tm', fmt(q.ms))); b.append(r); });
  $('kH').hidden = !l.length; $('kH').className = wk ? 'wk' : ''; $('kE').hidden = !!l.length; $('kE').textContent = wk ? 'На этой неделе ещё никто не ехал. Будь первым.' : only < 0 ? 'Здесь ещё никто не ездил на время. Первый круг станет рекордом.' : `На машине «${SV.CARS[only].name}» здесь ещё никто не ездил.`; $('kGo').textContent = wk ? 'Ехать на трассе недели' : 'Поставить рекорд: '+t.name; $('kC').disabled = wk; $('kC').value = wk ? WK.car : hook.opt.car;
  $('kS').textContent = !url() ? 'Здесь рекорды с этого компьютера и от всех, с кем ты был в одной комнате.' : state === 'off' ? 'Нет связи с общей таблицей, показаны сохранённые рекорды.' : state === 'ok' ? 'Таблица общая для всех игроков.' : 'Загружаем общую таблицу…';
}
// кто выиграл прошлые недели
function past(on) { const o = $('kP'); o.hidden = true; o.textContent = ''; if (!on) return; const c = SV.week.cur(); for (let w = c-1; w > c-5; w--) { const q = SV.week.winner(w); if (!q) continue; const z = SV.week.info(w), li = el('li'); li.append(el('b', '', q.name), el('span', '', `${z.track}, ${z.auto}, ${fmt(q.ms)}`), el('small', '', 'до '+z.end)); o.append(li); } if (o.children.length) { o.prepend(el('li', 'h', 'Победители прошлых недель')); o.hidden = false; } }
function show(v, tr) { open = v; if (tr != null) sel = tr === 'w' ? 'w' : SV.TRACKS[tr].arena ? 0 : tr; $('rec').hidden = !v; if (!v) return; $('kM').value = hook.opt.nick; $('kC').value = hook.opt.car; $('kG').value = SV.ghost.mode; draw(); sync(); }
function init(h) {
  hook = h; SV.CARS.forEach((c, i) => { $('kF').add(new Option('только '+c.name, i)); $('kC').add(new Option(c.name, i)); });
  $('bTA').onclick = () => show(true, S.tk.idx); $('kX').onclick = () => show(false); $('kF').onchange = e => { only = +e.target.value; draw(); }; $('kC').onchange = e => h.car(+e.target.value); for (const [v, t] of SV.ghost.MODES) $('kG').add(new Option(t, v)); $('kG').value = SV.ghost.mode; $('kG').onchange = e => SV.ghost.set(e.target.value); $('kM').oninput = e => { h.nick(e.target.value); draw(); };
  $('bWk').onclick = () => show(true, 'w'); SV.week.load(); SV.week.menu(); setInterval(() => SV.week.menu(), 6e4);
  $('kGo').onclick = () => { if (!$('kM').value.trim()) { $('kMe').hidden = false; $('kM').focus(); return; } $('kMe').hidden = true; show(false); h.start(sel === 'w' ? SV.week.track(SV.week.cur()) : sel, sel === 'w'); };
  addEventListener('keydown', e => { if (open && e.key === 'Escape') { e.preventDefault(); show(false); } }); sync();
}
SV.rec = { board, merge, mergeAll, top, clean, fmt, diff, say, hear, sync, show, init, get open() { return open; }, get state() { return state; } };
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
