/* Семь ветров — гараж: цвета, диски, наклейки и огонь турбо, которые открываются за звёзды.
   Звёзды копятся в браузере игрока и не тратятся: победа 3, призовое место 2, просто доехать 1.
   Вид машины (кроме цвета) уложен в одно число lk и ездит по сети вместе с цветом */
(function (root) {
'use strict';
const SV = root.SV, { clamp } = SV;
const store = { get: () => { try { return Math.max(0, parseInt(localStorage.getItem('sv.star'), 10)||0); } catch (e) { return 0; } }, set: v => { try { localStorage.setItem('sv.star', v); } catch (e) { /* без памяти: звёзды только до закрытия */ } } };
const G = SV.gar = {
  // [название, цвет, металл, шероховатость, свечение, чью форму берут; без цвета — заводские]
  RIMS: [['Заводские'], ['Чёрные', '#0b0c0f', .4, .3], ['Бронза', '#8a5a2c', .95, .34], ['Белые', '#e9e7e2', .05, .34], ['Красные', '#b3140f', .5, .3], ['Золото', '#d19a2a', 1, .28, 0, 'bars'], ['Хром', '#dfe5ea', 1, .16, 0, 'krechet'], ['Неон', '#19c0ff', .2, .4, .45]],
  DECS: [['Без наклейки'], ['Две полосы'], ['Стрела'], ['Шашки'], ['Точки'], ['Камуфляж'], ['Пламя'], ['Молния']],
  // [название, цвет язычка, цвет света на дороге]
  JETS: [['Фиолетовый', [.30,.045,.92], '#7a2cff'], ['Синий', [.04,.20,1], '#2a5cff'], ['Красный', [1,.05,.03], '#ff2a18'], ['Зелёный', [.05,.80,.16], '#25e650'], ['Ледяной', [.10,.72,1], '#38d6ff'], ['Золотой', [1,.46,.04], '#ffa52a'], ['Радуга', null, '#ffffff']],
  // сколько звёзд нужно; первые восемь цветов открыты сразу
  AT: { col: [0,0,0,0,0,0,0,0, 3,9,18,30,42,58,78,103], rim: [0,7,15,27,46,63,84,110], dec: [0,1,12,24,38,50,68,90], jet: [0,5,21,34,54,73,96] },
  TABS: [['col','Цвет'], ['rim','Диски'], ['dec','Наклейка'], ['jet','Огонь турбо']],
  stars: store.get(),
  open: (k, i) => (G.AT[k][i]||0) <= G.stars,
  pack: o => (o.rim|0)|(o.dec|0)<<4|(o.jet|0)<<8,
  read: n => ({ rim: clamp(n&15, 0, G.RIMS.length-1), dec: clamp(n>>4&15, 0, G.DECS.length-1), jet: clamp(n>>8&15, 0, G.JETS.length-1) }),
  clean: n => G.pack(G.read(Number.isFinite(+n) ? n|0 : 0)),
  name: (k, i) => k === 'col' ? SV.COLORS[i][0] : (k === 'rim' ? G.RIMS : k === 'dec' ? G.DECS : G.JETS)[i][0],
  // как это называется в строке «открылось»
  full: (k, i) => ({ col: 'цвет', rim: 'диски', dec: 'наклейка', jet: 'огонь турбо' })[k]+' «'+G.name(k, i)+'»',
  // следующая вещь, до которой ближе всего
  next() { let b = null; for (const k in G.AT) G.AT[k].forEach((v, i) => { if (v > G.stars && (!b || v < b.v)) b = { k, i, v }; }); return b; },
  /* сколько звёзд за заезд: place с единицы, n — сколько было машин. Против одного соперника победа дешевле */
  earn: ({ place, n, done, team, cup }) => !done || n < 2 ? 0 : (n === 2 ? (place === 1 ? 2 : 1) : place === 1 ? 3 : place < 4 ? 2 : 1)+(team ? 1 : 0)+(cup ? 3 : 0),
  give(v) { const was = G.stars, now = was+v, got = []; G.stars = now; store.set(now); for (const k in G.AT) G.AT[k].forEach((a, i) => { if (a > was && a <= now) got.push([k, i]); }); return { v, now, got }; },
  // ботам: вид случайный, огонь обычный
  bot: rnd => G.pack({ rim: rnd() < .55 ? 0 : 1+Math.floor(rnd()*6), dec: rnd() < .5 ? 0 : 1+Math.floor(rnd()*7), jet: 0 }),
};
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
