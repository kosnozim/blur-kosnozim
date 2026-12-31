/* Семь ветров — трасса недели. Каждый понедельник всем выпадает одна трасса и одна машина, в зачёт идёт лучший круг за неделю.
   Что выпало, каждый компьютер считает сам по дате, поэтому у всех одно и то же. Времена лежат в той же общей таблице, что и рекорды:
   перед именем стоит знак недели (0xE000 + номер), остальным строкам он не мешает */
(function (root) {
'use strict';
const SV = root.SV, S = SV.game, D = typeof document === 'undefined' ? null : document, $ = id => D.getElementById(id), low = n => n.toLowerCase();
const DAY = 86400, MARK = 0xE000, ROOM = 6400, PAST = 12, KEEP = 20, SAVE = 'sv.week1', PRIZE = 5, clock = () => Math.floor(Date.now()/1000);
const N = SV.TRACKS.filter(t => !t.arena).length, of = at => Math.floor((at/DAY+3)/7), cur = () => of(clock()), start = w => (w*7-3)*DAY;
const track = w => (w*4+2)%N, car = w => (w*5+1)%SV.CARS.length, key = w => SV.TRACKS[track(w)].key, slot = w => key(w)+'/'+car(w)%6;
const all = {}, paid = { w: 0, own: {} };

/* ---------- таблицы недель: на каждое имя одна лучшая строка [имя, мс, когда, отсечки] ---------- */
function merge(w, rows) {
  const c = cur(); if (!Number.isInteger(w) || w > c || w < c-PAST || !Array.isArray(rows)) return false; const m = new Map((all[w]||[]).map(r => [low(r[0]), r])), was = JSON.stringify(all[w]||[]);
  for (const q of rows.slice(0, 60)) { const r = SV.rec.clean(key(w), q); if (!r || of(r[2]) !== w) continue; const o = m.get(low(r[0])); if (!o || r[1] < o[1] || (r[1] === o[1] && r[2] < o[2])) m.set(low(r[0]), r); }
  const l = [...m.values()].sort((a, b) => a[1]-b[1] || a[2]-b[2] || (low(a[0]) < low(b[0]) ? -1 : 1)).slice(0, KEEP); if (!l.length || JSON.stringify(l) === was) return false; all[w] = l; save(); return true;
}
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({ all, paid })); } catch (e) { /* хранилище закрыто */ } };
const load = () => { try { const q = JSON.parse(localStorage.getItem(SAVE)); if (q) { Object.assign(paid, q.paid); for (const w in q.all) merge(+w, q.all[w]); } } catch (e) { /* первый запуск */ } };
// строки недель среди ответа общей таблицы
const each = (b, f) => { const c = cur(); for (const k in b) for (const r of Array.isArray(b[k]) ? b[k] : []) { if (!Array.isArray(r) || typeof r[0] !== 'string') continue; const m = r[0].charCodeAt(0)-MARK; if (m < 0 || m >= ROOM) continue; const w = c-((c-m)%ROOM+ROOM)%ROOM; if (w >= c-PAST && slot(w) === k) f(w, [r[0].slice(1), ...r.slice(1)]); } };
const take = b => { const o = {}; each(b, (w, r) => (o[w] = o[w]||[]).push(r)); let ch = false; for (const w in o) if (merge(+w, o[w])) ch = true; return ch; };
// чего там ещё нет: только эта неделя и прошлая
const missing = b => { const have = {}; each(b, (w, r) => { have[w+'|'+low(r[0])] = r[1]; }); const o = {}; for (const w of [cur(), cur()-1]) { const l = (all[w]||[]).filter(r => { const h = have[w+'|'+low(r[0])]; return h == null || r[1] < h; }); if (l.length) (o[slot(w)] = o[slot(w)]||[]).push(...l.map(r => [String.fromCharCode(MARK+w%ROOM)+r[0], ...r.slice(1)])); } return Object.keys(o).length ? o : null; };
let turn = 0; const say = () => { const w = cur()-(turn++%2), l = all[w]; return l && l.length ? [w, l.slice(0, 10)] : null; };

/* ---------- круг: годится любой заезд на время на этой трассе и машине ---------- */
function lap(tr, c, row) { const w = cur(); if (tr !== key(w) || c !== car(w)) return null; if (merge(w, [row])) { const l = all[w], i = l.findIndex(r => low(r[0]) === low(row[0])); if (l[i][1] === row[1]) { paid.own[w] = row[1]; for (const k in paid.own) if (k < w-PAST) delete paid.own[k]; save(); return { place: i+1, best: true }; } } const i = (all[w]||[]).findIndex(r => low(r[0]) === low(row[0])); return { place: i+1, best: false }; }
const winner = w => { const l = all[w]; return l && l[0] ? { name: l[0][0], ms: l[0][1] } : null; };
// победителю прошлой недели, который ехал на этом компьютере, звёзды в гараж, один раз
function prize() { const w = cur()-1, q = winner(w); if (!q || paid.w >= w || paid.own[w] !== q.ms) return null; paid.w = w; save(); return SV.gar.give(PRIZE); }

/* ---------- на экране ---------- */
const pl = (n, a) => { const t = n%100, o = n%10; return n+' '+(o === 1 && t !== 11 ? a[0] : o > 1 && o < 5 && (t < 12 || t > 14) ? a[1] : a[2]); };
const left = () => { const s = Math.max(0, start(cur()+1)-clock()), d = Math.floor(s/DAY), h = Math.floor(s%DAY/3600); return d ? pl(d, ['день','дня','дней'])+(h ? ' '+pl(h, ['час','часа','часов']) : '') : h ? pl(h, ['час','часа','часов']) : pl(Math.max(1, Math.floor(s/60)), ['минута','минуты','минут']); };
const info = w => ({ w, tr: track(w), car: car(w), track: SV.TRACKS[track(w)].name, auto: SV.CARS[car(w)].name, rows: all[w]||[], end: new Date((start(w+1)-DAY/2)*1000).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) });
let won = null;
function menu() {
  if (!D) return; const q = info(cur()), l = q.rows[0], b = $('bWk'), o = $('wkW'), p = winner(cur()-1), F = SV.rec.fmt; won = prize()||won; b.children[0].textContent = 'Трасса недели: '+q.track; b.children[1].textContent = `Все на машине ${q.auto}. `+(l ? `Лидер: ${l[0]}` : 'Лидера ещё нет');
  o.hidden = !p; if (p) { const z = info(cur()-1); o.textContent = ''; const t = D.createElement('b'), s = D.createElement('span'); t.textContent = won ? 'Неделя за тобой, +'+PRIZE+' ★' : 'Победитель недели: '+p.name; s.textContent = `«${z.track}», ${z.auto}, круг ${F(p.ms)}`; o.append(t, s); }
}
SV.week = { cur, of, start, track, car, key, slot, all, merge, take, missing, say, lap, winner, prize, info, left, menu, load, MARK, ROOM, PRIZE };
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
