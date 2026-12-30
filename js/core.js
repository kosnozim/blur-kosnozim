/* Семь ветров — ядро: машины, ветра, трассы, физика, боты.
   Не зависит от графики, поэтому его можно гонять и в Node (для баланса). */
(function (root) {
'use strict';
const SV = root.SV = root.SV || {};
const TAU = Math.PI * 2;
const clamp = SV.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = SV.lerp = (a, b, t) => a + (b - a) * t;
const smooth = SV.smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = SV.angDiff = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
SV.rng = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ---------- Машины ----------
   max  — предел скорости, м/с        acc   — разгон
   brk  — тормоза                     turn  — острота руля
   grip — цепкость в повороте         slide — цепкость в заносе (меньше = шире занос)
   keep — сколько скорости сохраняет занос   hp    — прочность
   mass — вес в столкновениях         off   — доля скорости вне дороги
   tough — длительность чужих ударов (меньше = крепче)
   lag  — запаздывание руля, с */
SV.CARS = [
  { key: 'strizh', name: 'Стриж', type: 'Клиновидный суперкар',
    feel: 'Самый быстрый на прямой, но хрупкий. Обочины не прощает.',
    max: 66.5, acc: 25, brk: 50, turn: 0.95, grip: 9.5, slide: 3.4, keep: .45, hp: 128, mass: .9, off: .42, tough: 1.1, lag: .10 },
  { key: 'poloz', name: 'Полоз', type: 'Заднемоторное купе',
    feel: 'Лучшие тормоза и ровный характер. Быстр тот, кто точен.',
    max: 64, acc: 27.5, brk: 62, turn: 1.04, grip: 9, slide: 3, keep: .5, hp: 150, mass: 1, off: .5, tough: 1, lag: .07 },
  { key: 'buran', name: 'Буран', type: 'Масл-кар',
    feel: 'Тяга с низов, корму носит. Повороты проходит боком.',
    max: 65.2, acc: 31, brk: 42, turn: 0.98, grip: 5.4, slide: 2.3, keep: .62, hp: 177, mass: 1.3, off: .52, tough: .95, lag: .13 },
  { key: 'lis', name: 'Лис', type: 'Хот-хэтч',
    feel: 'Вёрткий и цепкий, выстреливает со старта. На прямой его догонят.',
    max: 61.6, acc: 34, brk: 54, turn: 1.24, grip: 11, slide: 4, keep: .4, hp: 135, mass: .8, off: .58, tough: 1.1, lag: .04 },
  { key: 'vepr', name: 'Вепрь', type: 'Рамный внедорожник',
    feel: 'Самый крепкий: толкает всех, едет по обочине как по асфальту. Разгоняется нехотя.',
    max: 62.2, acc: 27, brk: 46, turn: 1.05, grip: 7.6, slide: 3.4, keep: .45, hp: 225, mass: 1.9, off: .93, tough: .6, lag: .12 },
  { key: 'krechet', name: 'Кречет', type: 'Дрифт-купе',
    feel: 'В заносе почти не теряет скорость. Создан ездить боком.',
    max: 63, acc: 28, brk: 50, turn: 1.14, grip: 7, slide: 2.1, keep: .82, hp: 143, mass: .95, off: .5, tough: 1, lag: .06 },
];
SV.COLORS = [
  ['Киноварь', '#e8432e'], ['Горчица', '#f2b21d'], ['Бирюза', '#0f8f94'], ['Мел', '#f3efe6'],
  ['Слива', '#6b2f5b'], ['Графит', '#30343c'], ['Небо', '#4a90d0'], ['Хвоя', '#2f6b4a'],
];

/* ---------- Бонусы: семь ветров и штиль ----------
   fwd / back — что делает выстрел вперёд и назад, n — сколько зарядов в одном бонусе, dmg — урон */
SV.WINDS = [
  { key: 'twister', name: 'Смерч',    col: '#a07bff', n: 1, dmg: 34, hint: 'сам догоняет соперника впереди',       fwd: 'догонит того, кто впереди', back: 'уйдёт назад по прямой' },
  { key: 'hail',    name: 'Град',     col: '#ffe02e', n: 3, dmg: 12, hint: 'три прямых выстрела на всю видимую дорогу', fwd: 'летит ровно туда, куда смотрит машина', back: 'бьёт назад и сбивает смерчи' },
  { key: 'squall',  name: 'Шквал',    col: '#ff8a3c', n: 1, dmg: 14, hint: 'отталкивает всех вокруг машины',       fwd: 'раскидает всех рядом', back: 'раскидает всех рядом' },
  { key: 'storm',   name: 'Гроза',    col: '#4b7dff', n: 1, dmg: 10, hint: 'молнии на пути у лидеров',             fwd: 'молнии перед лидером', back: 'молнии сразу за тобой' },
  { key: 'flare',   name: 'Зарница',  col: '#ff4a5e', n: 1, dmg: 32, hint: 'мина на дороге',                       fwd: 'бросит мину вперёд', back: 'оставит мину позади' },
  { key: 'tail',    name: 'Попутный', col: '#35e65a', n: 1, dmg: 0,  hint: 'турбо: ускорение, назад резко тормозит', fwd: 'турбо, рывок вперёд', back: 'резко затормозит' },
  { key: 'calm',    name: 'Штиль',    col: '#5fe0ff', n: 1, dmg: 0,  hint: 'щит на шесть секунд',                  fwd: 'щит', back: 'щит' },
  { key: 'breeze',  name: 'Бриз',     col: '#ff8ad8', n: 1, dmg: 0,  hint: 'чинит машину',                         fwd: 'ремонт', back: 'ремонт' },
];
// Град летит по прямой, как пуля: скорость вперёд и назад, м/с, и сколько секунд живёт (метров триста, дальше дорогу не видно)
SV.SHOT = { fwd: sp => Math.max(120, sp+75), back: 95, life: 2.5 };
SV.SLOTS = 3;
// какой бонус лежит на месте k: у всех игроков одинаково, после каждого подбора тип меняется
const ORDER = [0,5,1,6,4,3,2,7];
SV.kiteKind = (k, seed) => k.fix != null ? k.fix : ORDER[(k.r*3 + k.c*3 + (k.gen||0)*5 + (seed||0)) % 8];

/* ---------- Трассы ---------- */
SV.TRACKS = [
  { key: 'salt', name: 'Солончак', note: 'Широкая и быстрая дорога через ночной город: шпилька у складов и эстакада, которая проходит над самой трассой.', W: 13, laps: 3,
    line: [[0,-190,45,0],[0,165,30,2],[165,165,27,5],[165,109,27,5],[62,109,27,4],[62,20,34,2],[325,20,34,2],[325,180,32,5],[225,180,28,5],[225,-115,28,2],[335,-115,28,1],[335,-205,40,0]] },
  { key: 'light', name: 'Маяк', note: 'Береговая дорога: тоннель сквозь мыс, шпилька у воды и мост над бухтой.', W: 11.5, laps: 3,
    line: [[0,-215,45,5],[0,165,32,9],[95,240,32,16],[215,235,19,22],[192,150,20,22],[285,95,30,17],[300,-20,24,12],[430,-50,30,8],[425,-240,21,7],[378,-240,21,8],[370,-150,24,12],[245,-172,20,14],[165,-235,24,15],[130,-300,40,11],[40,-300,40,6]] },
  { key: 'pass', name: 'Перевал', note: 'Серпантин из четырёх шпилек подряд, на вершине тоннель, вниз крутые повороты. Здесь решают тормоза и занос.', W: 10.5, laps: 3,
    line: [[0,-190,40,2],[0,140,20,7],[-150,140,20,14],[-150,182,20,16],[-50,182,20,21],[-50,224,20,23],[-190,224,20,30],[-190,266,20,32],[-70,266,20,37],[-70,308,20,38],[-275,308,32,38],[-290,150,20,30],[-215,90,18,26],[-235,-20,30,20],[-330,-70,20,17],[-280,-150,20,14],[-110,-145,22,8],[-100,-250,30,4],[-20,-255,40,3]] },
  { key: 'river', kind: 'salt', name: 'Затон', note: 'Ночной город у реки: тесная шпилька, эстакада над трассой и подземный проезд.', W: 12, laps: 3,
    line: [[0,-200,45,0],[0,190,24,1],[-130,190,25,3],[-130,138,25,3],[-62,138,22,3],[-62,60,24,2],[-330,60,30,4],[-330,205,28,5],[-228,205,25,4],[-228,-85,26,2],[-115,-85,25,2],[-115,-275,34,2],[0,-275,40,1]] },
  { key: 'taiga', kind: 'pass', name: 'Тайга', note: 'Лесной зигзаг: крутые повороты один за другим, мост над ущельем и поворот на высокой эстакаде.', W: 11, laps: 3,
    line: [[0,-205,45,3],[0,170,20,9],[85,225,20,13],[60,310,24,17],[185,325,24,20],[190,205,20,21],[255,85,20,23],[330,160,20,22],[415,95,24,19],[380,-30,30,16],[260,-10,20,18],[225,-105,24,19],[330,-175,19,15],[275,-260,24,13],[120,-210,30,10],[80,-290,30,6]] },
  { key: 'cliff', kind: 'light', name: 'Утёс', note: 'Скалы над морем: острый поворот над обрывом, мост через бухту и тоннель в скале.', W: 11, laps: 3,
    line: [[0,-205,45,6],[0,140,30,9],[-75,235,19,14],[45,290,20,19],[150,235,20,20],[215,300,20,20],[320,250,28,15],[330,130,20,10],[230,95,20,8],[250,5,22,7],[400,20,24,6],[425,-130,40,8],[320,-215,20,12],[225,-150,20,15],[120,-255,30,12]] },
  { key: 'forest', kind: 'forest', name: 'Чаща', note: 'Змейка сквозь густой лес: одиннадцать крутых поворотов, один из них на эстакаде между соснами.', W: 10.5, laps: 3,
    line: [[0,-200,40,2],[0,145,19,6],[100,175,19,9],[90,240,20,11],[230,235,24,11],[215,130,19,9],[110,105,19,7],[125,30,20,6],[260,50,20,7],[300,-45,19,9],[205,-90,19,9],[225,-165,19,8],[345,-160,24,8],[320,-265,28,6],[120,-255,30,4]] },
  { key: 'ice', kind: 'ice', name: 'Ледник', note: 'Антарктида: тоннель подо льдом, а сразу за ним шпилька. Лёд держит хуже асфальта.', W: 12, laps: 3, grip: .88,
    line: [[0,-205,45,4],[0,170,34,7],[105,270,34,12],[235,240,22,15],[205,130,22,15],[330,120,30,12],[430,40,28,8],[425,-190,23,9],[377,-190,23,10],[365,-60,23,12],[250,-80,24,13],[235,-190,30,12],[95,-280,40,7]] },
  { key: 'gp', kind: 'circuit', name: 'Автодром', note: 'Кольцо для больших гонок: восьмёрка с эстакадой над трассой, шпильки, шикана, боксы и трибуны.', W: 12, laps: 4,
    line: [[0,-235,45,0],[0,185,22,0],[70,245,20,0],[150,190,22,0],[150,60,34,0],[330,60,24,0],[330,160,24,0],[240,160,24,0],[240,-90,30,0],[395,-108,22,0],[385,-198,22,0],[215,-180,20,0],[165,-245,20,0],[95,-180,20,0],[75,-290,30,0]] },
];
/* Ось дороги: ломаная с углами [x, z, радиус поворота, высота], углы скруглены дугами. Старт в точке (0, 0), едем в сторону +z.
   Возвращает точки через метр: [x, z, путь] и высоты в серединах дуг: [путь, высота] */
const axis = SV.axis = P => {
  const n = P.length, seg = P.map((b, i) => { const a = P[(i+n-1)%n], c = P[(i+1)%n], lu = Math.hypot(b[0]-a[0], b[1]-a[1]), lw = Math.hypot(c[0]-b[0], c[1]-b[1]), ux = (b[0]-a[0])/lu, uz = (b[1]-a[1])/lu, wx = (c[0]-b[0])/lw, wz = (c[1]-b[1])/lw, th = Math.atan2(ux*wz-uz*wx, ux*wx+uz*wz), t = b[2]*Math.tan(Math.abs(th)/2); return { r: b[2], y: b[3], th, ux, uz, a: [b[0]-ux*t, b[1]-uz*t], b: [b[0]+wx*t, b[1]+wz*t] }; });
  let pts = [], ys = [], s = 0;
  seg.forEach((q, i) => { const p = seg[(i+n-1)%n].b, l = Math.hypot(q.a[0]-p[0], q.a[1]-p[1]), k = Math.max(1, Math.round(l)), A = q.r*Math.abs(q.th), h = Math.max(2, Math.round(A)), g = Math.sign(q.th), a0 = Math.atan2(q.uz, q.ux), cx = q.a[0]-Math.sin(a0)*q.r*g, cz = q.a[1]+Math.cos(a0)*q.r*g;
    for (let m = 0; m < k; m++) pts.push([lerp(p[0], q.a[0], m/k), lerp(p[1], q.a[1], m/k), s+l*m/k]); s += l; ys.push([s+A/2, q.y]);
    for (let m = 0; m < h; m++) { const f = a0+q.th*m/h; pts.push([cx+Math.sin(f)*q.r*g, cz-Math.cos(f)*q.r*g, s+A*m/h]); } s += A; });
  // отсчёт от линии старта
  let j = 0, b = 1e9; pts.forEach((p, i) => { const d = Math.abs(p[0])+Math.abs(p[1]); if (d < b) { b = d; j = i; } }); const s0 = pts[j][2]; pts = [...pts.slice(j), ...pts.slice(0, j)].map(p => [p[0], p[1], (p[2]-s0+s)%s]); ys = ys.map(q => [(q[0]-s0+s)%s, q[1]]).sort((p, q) => p[0]-q[0]);
  return { pts, ys, L: s };
};
/* Особые места трасс, всё в метрах от старта:
   ramps   — трамплин [где, смещение поперёк, ширина, длина, высота]
   splits  — развилка: посреди дороги остров, по сторонам два пути [начало, конец, полуширина острова].
             Широкий остров раздвигает дорогу, и пути расходятся по-настоящему
   bridges — мост над оврагом, каналом или бухтой [начало, конец, глубина]
   lifts   — подъём на эстакаду или спуск под землю [начало, конец ровной части, на сколько, длина въезда]
   tunnels — тоннель [начало, конец, высота холма над ним]
   overs   — путепровод над дорогой [где]
   crests  — гребень [где, высота, длина]
   pads    — место, где всегда лежит ускорение [где, смещение] */
const FEAT = {
  salt:  { ramps: [[600,-7,6.5,10,1.2],[1850,6,6,10,1.3]], splits: [[568,652],[1500,1636,7],[42,128]], bridges: [[1656,1736,11]], lifts: [[1135,1183,6.6,90]], overs: [240,1338], crests: [[846,1.7,52]], pads: [[60,0],[610,-7],[1160,0],[1700,0]] },
  light: { ramps: [[748,-6.2,6,9,1.1],[1690,-5.5,6,10,1.3]], splits: [[732,797],[848,982,6],[616,677]], bridges: [[300,372,15]], lifts: [[1165,1320,-4,60]], tunnels: [[1152,1334,9]], overs: [225], crests: [[75,2.4,54],[528,2.2,50]], pads: [[120,0],[758,-6.2],[1240,0],[1600,0]] },
  pass:  { ramps: [[1232,-5.6,5.5,9,1],[1960,5,5.5,9,1.2]], splits: [[1217,1282],[968,1081,5.5],[40,116]], bridges: [[1520,1604,18]], tunnels: [[776,906,14]], overs: [1700], crests: [[1445,1.7,48]], pads: [[90,0],[840,0],[1242,-5.6],[1870,0]] },
  river: { ramps: [[1790,5.5,6,10,1.3]], splits: [[226,285],[497,611,6.5],[46,160]], bridges: [[757,835,10]], lifts: [[1068,1116,7.6,88],[1385,1435,-6.5,72]], tunnels: [[1368,1452,3]], overs: [250,1284], crests: [[1605,1.8,50]], pads: [[120,0],[690,0],[1092,0],[1600,0]] },
  taiga: { ramps: [[516,-6,5.5,9,1],[1866,5.5,5.5,9,1.25]], splits: [[500,566],[1461,1576,6],[46,152]], bridges: [[590,670,16]], lifts: [[1000,1150,7,80]], overs: [402,1290], crests: [[850,1.8,50]], pads: [[120,0],[526,-6],[1080,0],[1720,0]] },
  cliff: { ramps: [[1200,-6,6,9,1.1],[1885,-5,6,10,1.3]], splits: [[1180,1260],[1014,1121,5.5],[1312,1396]], bridges: [[282,360,18]], lifts: [[1570,1628,-4,50]], tunnels: [[1550,1646,12]], overs: [434,753], crests: [[75,2.2,50]], pads: [[110,0],[850,0],[1210,-6],[1780,0]] },
  forest: { ramps: [[1709,-5,5.5,9,1.2]], splits: [[322,402],[1326,1476,5.5],[44,124]], bridges: [[722,802,12]], lifts: [[900,1010,6,70]], overs: [1250], crests: [[574,1.8,50]], pads: [[110,0],[570,0],[960,0],[1620,0]] },
  ice:   { ramps: [[215,-6.5,6,10,1.2],[1757,6,6,10,1.4]], splits: [[190,286],[1402,1521,6.5],[582,648]], bridges: [[336,414,22]], lifts: [[840,940,-5,70]], tunnels: [[816,966,6]], overs: [722,1332], crests: [[75,2.6,54],[1226,2.2,50]], pads: [[125,0],[225,-6.5],[900,0],[1600,0]] },
  gp:    { ramps: [], splits: [[45,152],[380,461],[1102,1200,6],[1322,1442,6]], bridges: [], lifts: [[900,943,7.8,85]], overs: [110], crests: [], pads: [[600,0],[920,0],[1800,0]] },
};
for (const t of SV.TRACKS) { const f = FEAT[t.key], L = t.len = axis(t.line).L, k = (l, n) => (l || []).map(q => Array.isArray(q) ? q.map((v, i) => i < n ? v/L : v) : q/L);   // дальше всё в долях круга
  Object.assign(t, { ramps: k(f.ramps, 1), splits: k(f.splits, 2), bridges: k(f.bridges, 2), lifts: k(f.lifts, 2), tunnels: k(f.tunnels, 2), overs: k(f.overs), crests: k(f.crests, 1), pads: k(f.pads, 1) }); t.kind = t.kind || t.key; }
SV.ISLE = 1.45;   // полуширина узкого острова развилки, м
SV.RESPAWN = 2;   // через сколько секунд бонус снова лежит на месте
/* Время суток и время года: выбирает ведущий, на правила не влияют */
SV.TIMES = [['night','Ночь'],['dawn','Рассвет'],['day','День'],['dusk','Закат']];
SV.SEASONS = [['summer','Лето'],['autumn','Осень'],['winter','Зима'],['spring','Весна']];

/* ---------- Преграды и бонусы ----------
   Преграда для физики — отрезок с толщиной: [полудлина, радиус, высота], выше неё можно перелететь.
   Готовая расстановка: o — преграды [вид, где вдоль дороги, где поперёк, поворот], k — бонусы [вдоль, поперёк, подъём, всегда ли ускорение].
   Её один раз считает tools/layout.js и записывает сюда числами, чтобы у всех игроков в любом браузере всё стояло в одних и тех же местах */
SV.OBS = { jersey: [1.6,.36,.95], barrels: [0,.95,1.1], van: [2,1.15,2.4], cont: [1.85,1.2,2.6], rock: [0,1.5,1.7], stone: [0,.9,1.05], floe: [0,.9,1.1], log: [2.5,.5,1], ice: [0,1.55,2.2], iceb: [1.5,.5,1.1], tyre: [0,.8,1.1], tyrew: [1.6,.45,1] };
const COURSE = SV.COURSE = {
/*COURSE*/
  salt: {o:[['barrels',45.96,0,0],['cont',156,-8.58,0],['van',402.56,-8.58,0],['barrels',571.39,0,0],['van',750.55,8.58,0],['van',830.16,4.92,-0.17],['cont',901.15,8.58,0],['van',1063.11,6.15,-0.07],['barrels',1105.92,-3.9,0],['barrels',1132.92,3.9,0],['barrels',1159.92,-3.9,0],['van',1338.59,8.58,0],['barrels',1502.4,0,0],['barrels',1542.99,8.45,0],['barrels',1589.66,16.5,0]],k:[[59.94,11.6,0,1],[63.96,-6.34],[95.39,-10.69],[159,6.2],[235.4,11.6],[276.4,-11.6],[328,11.8],[405.56,6.69],[460,-11.8],[508,11.8],[589.39,6.58],[609.35,-7,0,1],[619.33,10.69],[622.36,-7,1.9],[699.43,-6.52],[753.55,-6.66],[834.16,8.17],[904.15,-6.23],[952,-11.8],[1000,11.8],[1067.11,9.4],[1107.92,-7.05],[1158.76,11.6,0,1],[1161.92,-7.05],[1221.06,-11.5],[1276,-11.8],[1341.59,-6.45],[1396,11.8],[1444,-11.8],[1545.99,10.2],[1561.14,-15.6],[1592.66,13.8],[1648,11.8],[1696,-11.8],[1698.19,-11.6,0,1],[1744,11.8],[1792,-11.8],[1871.03,6,1.9]]},
  light: {o:[['cont',132,-4.13,0.1],['cont',191.31,-7.59,0],['cont',445.84,-7.59,0],['barrels',619.26,0,0],['barrels',735.12,0,0],['barrels',850.99,0,0],['barrels',891.48,14,0],['barrels',936.33,7.45,0],['rock',1251.77,7.59,0],['rock',1297.25,5.06,-0.2],['cont',1354.67,7.59,0]],k:[[40,10.3],[88,-10.3],[119.86,10.1,0,1],[136,-7.43],[194.31,5.72],[257.32,-5.65],[304,10.3],[352,-10.3],[400,10.3],[448.84,5.84],[496,-10.3],[544,10.3],[637.26,-5.69],[649.96,-9.49],[700,-10.3],[753.12,5.82],[757.09,-6.2,0,1],[768.82,9.49],[769.11,-6.2,1.9],[820,10.3],[894.48,11.78],[908.92,-13.31],[939.33,8.72],[988,-10.3],[1036,10.3],[1084,-10.3],[1132,10.3],[1193.89,-10],[1238.52,10.1,0,1],[1254.77,5.52],[1301.25,8.66],[1357.67,-5.69],[1408,-10.3],[1456,10.3],[1504,-10.3],[1552,10.3],[1598.09,-10.1,0,1],[1600,-10.3],[1648,10.3],[1710.98,-5.5,1.9]]},
  pass: {o:[['barrels',43.92,0,0],['log',364.4,5,1.44],['log',485.18,6.93,1.57],['rock',528.42,3.64,-0.09],['log',649.96,-6.93,1.57],['log',904.24,6.93,1.57],['barrels',970.14,0,0],['stone',1022.53,12.5,0],['barrels',1218.66,0,0],['log',1311.48,-6.93,1.57]],k:[[61.92,-5.48],[85.81,-8.69],[89.83,9.1,0,1],[136,-9.3],[201,-9],[256,9.3],[304,-9.3],[368.4,7.6],[424,9.3],[488.18,5.26],[532.42,7.24],[580,-9.3],[652.96,-5.5],[700,9.3],[748,-9.3],[811.07,-9.1],[838.38,-9.1,0,1],[852.07,9.1],[907.24,5.54],[1019.65,-11.95],[1025.53,10.6],[1072,9.48],[1152.69,5.48],[1236.66,5.08],[1239.61,-5.6,0,1],[1251.63,-5.6,1.9],[1252.31,8.69],[1314.48,-4.98],[1372,-9.3],[1420,9.3],[1468,-9.3],[1516,9.3],[1564,-9.3],[1612,9.3],[1660,-9.3],[1708,9.3],[1756,-9.3],[1804,9.3],[1852,-9.3],[1866.4,-9.1,0,1],[1900,9.3],[1978.23,5,1.9]]},
  river: {o:[['barrels',49.94,0,0],['barrels',229.71,0,0],['barrels',500.37,0,0],['barrels',553.3,7.95,0],['cont',644,-4.68,0.12],['van',689.52,-5.61,0.19],['cont',907.48,-7.92,0],['barrels',1119.17,3.6,0],['barrels',1146.17,-3.6,0],['barrels',1173.17,3.6,0],['van',1280.1,7.92,0],['cont',1524.99,7.92,0],['cont',1676.52,-0.74,-0.01]],k:[[67.94,-6.27],[119.85,10.6,0,1],[120.33,-9.89],[172,-10.8],[247.71,-5.7],[258.91,-9.89],[316,10.8],[364,-10.8],[412,10.8],[460,-10.8],[550.31,-14.24],[556.3,9.38],[648,-7.98],[689.12,-10.6,0,1],[693.52,-8.86],[748,10.8],[796,-10.8],[844,10.8],[910.48,6.12],[964,-10.8],[1018.27,-10.6],[1059.27,10.6],[1090.61,10.6,0,1],[1121.17,6.75],[1175.17,6.75],[1228,10.8],[1283.1,-6.12],[1336,-10.8],[1404.8,10.5],[1471.5,-5.99],[1527.99,-6.3],[1576,10.8],[1597.97,-10.6,0,1],[1624,-10.8],[1680.52,6],[1732,10.8],[1810.72,5.5,1.9]]},
  taiga: {o:[['barrels',49.93,0,0],['log',212,-7.26,1.57],['rock',408.99,-3.69,-0.03],['barrels',503.23,0,0],['log',753.46,7.26,1.57],['log',1011.29,-7.26,1.57],['log',1078.74,-4.14,1.58],['rock',1272.67,7.26,0],['barrels',1462.75,0,0],['stone',1516.16,7.4,0]],k:[[67.93,-5.67],[114.31,-9.09],[119.82,9.6,0,1],[215,-5.5],[268,-9.8],[316,9.8],[364,-9.8],[412.99,-7.29],[460,9.8],[521.23,5.27],[525.19,-6,0,1],[537.21,-6,1.9],[537.65,9.09],[592,-9.8],[640,9.8],[688,-9.8],[756.46,5.32],[808,9.8],[856,-9.8],[904,9.8],[962.59,6.03],[1014.29,-5.28],[1078.34,9.6,0,1],[1082.74,-6.74],[1132,-9.8],[1196.76,9.5],[1275.67,5.48],[1324,9.8],[1372,-9.8],[1420,9.8],[1513.08,-12.88],[1519.16,8.56],[1576,-9.8],[1624,9.8],[1672,-9.8],[1717.35,-9.6,0,1],[1720,9.8],[1768,-9.8],[1816,9.8],[1885.13,5.5,1.9]]},
  cliff: {o:[['rock',132,7.26,0],['rock',185.77,-3.87,0.05],['rock',421.12,-7.26,0],['rock',546.1,-0.85,0.22],['rock',735.66,-7.26,0],['rock',970.7,7.26,0],['barrels',1016.63,0,0],['barrels',1066.06,13,0],['barrels',1182.41,0,0],['barrels',1314.23,0,0],['cont',1687.24,-7.26,0]],k:[[40,-9.8],[88,9.8],[109.85,9.6,0,1],[135,5.46],[189.77,-7.47],[244,-9.8],[292,9.8],[340,-9.8],[424.12,-5.7],[472,9.8],[550.1,-5.63],[644.77,-9.5],[738.66,-5.68],[796,-9.8],[848.85,-9.6,0,1],[881.72,5.9],[973.7,5.55],[1063.77,-12.38],[1069.06,10.94],[1120,9.8],[1200.41,5.32],[1208.36,-6,0,1],[1220.38,-6,1.9],[1227.32,9.09],[1276,-9.8],[1332.23,-5.79],[1362.14,-9.09],[1420,9.8],[1468,-9.8],[1516,9.8],[1587.59,-9.6],[1628.59,9.6],[1690.24,5.42],[1744,-9.8],[1777.59,-9.6,0,1],[1792,9.8],[1840,-9.8],[1905.45,-5,1.9]]},
  forest: {o:[['barrels',47.92,0,0],['log',188,-6.93,1.57],['barrels',325.43,0,0],['log',487.3,-3.55,1.62],['log',875.82,0.27,0.09],['log',881.62,0.62,0.09],['log',887.42,0.97,0.09],['log',893.22,1.32,0.09],['log',974.18,-0.64,1.47],['log',1139.36,6.93,1.57],['barrels',1327.63,0,0],['stone',1368.92,12.5,0],['stone',1428.08,6.9,0],['stone',1530.5,-3.15,0],['stone',1557.5,3.15,0],['stone',1584.5,-3.15,0]],k:[[65.92,-5.36],[92.81,-8.69],[109.8,9.1,0,1],[191,-5.19],[244,-9.3],[292,9.3],[343.43,-5.26],[370.32,-8.69],[424,-9.3],[491.3,-6.15],[544,9.3],[568.98,-9.1,0,1],[592,-9.3],[640,9.3],[688,-9.3],[736,9.3],[784,-9.3],[832,9.3],[895.22,5.32],[958.29,9.1,0,1],[978.18,5.36],[1036,-9.3],[1084,9.3],[1142.36,5.17],[1192,-9.3],[1240,9.3],[1288,-9.3],[1371.92,10.6],[1391.93,-11.95],[1431.08,7.9],[1480,9.3],[1532.5,-6.25],[1586.5,-6.25],[1617.11,-9.1,0,1],[1636,-9.3],[1727.95,-5,1.9]]},
  ice: {o:[['ice',132,4.77,-0.14],['barrels',193.8,0,0],['ice',314.22,-7.92,0],['iceb',496.29,-2.23,0.09],['iceb',500.09,-1.88,0.09],['iceb',503.89,-1.53,0.09],['iceb',507.69,-1.18,0.09],['barrels',585.39,0,0],['ice',682.73,-7.92,0],['iceb',732.79,9.72,1.51],['iceb',732.89,6.22,1.56],['iceb',732.96,2.72,1.53],['iceb',732.98,-8.58,1.51],['iceb',732.98,-12.08,1.62],['ice',827.5,-7.92,0],['floe',871.8,3.6,0],['floe',898.8,-3.6,0],['floe',925.8,3.6,0],['ice',981.57,-7.92,0],['ice',1100.92,-0.54,0.01],['ice',1326.18,7.92,0],['barrels',1404.53,0,0],['floe',1459.96,15,0]],k:[[40,10.8],[88,-10.8],[124.87,10.6,0,1],[136,8.42],[211.8,6.23],[224.76,-6.5,0,1],[237.77,-6.5,1.9],[250.72,9.89],[317.22,-6.23],[364,10.8],[412,-10.8],[460,10.8],[509.69,-5.97],[556,-10.8],[603.39,-5.93],[619.84,-9.89],[685.73,-6.13],[745.76,10.5],[830.5,-6.3],[873.8,6.7],[899.05,10.6,0,1],[927.8,6.7],[984.57,-5.99],[1036,10.8],[1104.92,-6.01],[1156,-10.8],[1204,10.8],[1252,-10.8],[1329.18,5.75],[1384,10.8],[1456.48,-14.24],[1462.96,12.62],[1516,-10.87],[1564,10.8],[1598.32,-10.6,0,1],[1612,-10.8],[1660,10.8],[1708,-10.8],[1778.15,6,1.9]]},
  gp: {o:[['barrels',48.93,0,0],['tyre',228,-7.92,0],['tyrew',329.94,2.73,0.09],['tyrew',333.94,3.08,0.09],['tyrew',337.94,3.43,0.09],['tyrew',341.94,3.78,0.09],['barrels',383.42,0,0],['tyre',488.95,7.92,0],['tyre',556.08,4.18,0.05],['tyre',602.86,-0.73,0.21],['tyre',709.51,7.92,0],['tyrew',880.98,-7.81,1.55],['tyrew',880.99,-4.11,1.64],['tyrew',881.13,7.39,1.57],['tyrew',881.16,-11.51,1.56],['tyrew',881.27,11.09,1.53],['tyrew',942.14,11.17,1.54],['tyrew',942.18,3.77,1.54],['tyrew',942.34,7.47,1.52],['tyrew',981.99,-3.77,1.61],['tyrew',982.05,-7.47,1.61],['tyrew',982.15,-11.17,1.58],['tyre',1056.72,7.92,0],['barrels',1104.32,0,0],['tyre',1149.25,-7.3,0],['barrels',1323.98,0,0],['tyre',1379.89,14.5,0]],k:[[66.93,-5.89],[114.06,-9.89],[172,-10.8],[231,-5.81],[280,10.8],[343.94,6.03],[401.42,6.18],[429.08,9.89],[491.95,6.02],[560.08,7.08],[599.09,10.6,0,1],[606.86,-5.86],[664,-10.8],[712.51,5.72],[760,10.8],[808,-10.8],[894.13,-10.5],[918.6,-10.6,0,1],[954.21,10.6],[995.21,-10.6],[1059.72,5.87],[1147.86,13.74],[1152.25,-8.88],[1204,10.8],[1252,-10.8],[1300,10.8],[1376.31,-13.74],[1382.89,12.12],[1432,-11.08],[1480,10.8],[1528,-10.8],[1576,10.8],[1624,-10.8],[1672,10.8],[1720,-10.8],[1768,10.8],[1797.26,10.6,0,1],[1816,-10.8],[1864,10.8],[1912,-10.8]]},
/*END*/
};
const CAR = SV.CARGAP = 1.5;  // запас от преграды до середины машины, м
// ближайший к d проезд в ряду преград
const pass = SV.pass = (row, d, m) => { let b = d, c = 1e9; for (const [lo, hi] of row.free) { const k = Math.min(m, (hi-lo)/2), q = clamp(d, lo+k, hi-k), v = Math.abs(q-d)+(hi-lo < 3 ? 1.5 : 0); if (v < c) { c = v; b = q; } } return b; };
function course(tk, c) {
  const W = tk.W; tk.obs = []; tk.kites = []; tk.rows = [];
  for (const [kind, s, d, turn] of c.o) { const [l, r, h] = SV.OBS[kind], p = tk.at(s, d), a = p.a+turn; tk.obs.push({ kind, s, d, x: p.x, y: p.y, z: p.z, a, ux: Math.sin(a), uz: Math.cos(a), l, r, h, ds: l*Math.abs(Math.cos(turn))+r, dd: l*Math.abs(Math.sin(turn))+r }); }
  c.k.forEach(([s, d, up, fix], i) => { const p = tk.at(s, d); tk.kites.push({ s, d, r: i, c: 0, up: up||0, off: 0, gen: 0, kind: fix ? 5 : 0, ...(fix ? { fix: 5 } : 0), ...p, y: p.y+(up||0) }); });
  // ряды для ботов: что перекрыто на этом отрезке и где свободно
  for (const o of tk.obs) { const a = o.s-o.ds-CAR, b = o.s+o.ds+CAR, r = tk.rows[tk.rows.length-1]; if (r && a < r.s1) { r.s1 = Math.max(r.s1, b); r.l.push(o); } else tk.rows.push({ s0: a, s1: b, l: [o] }); }
  for (const r of tk.rows) { const m = (r.s0+r.s1)/2, e = W+tk.wide(m)+.3, isl = tk.isle(m); let f = isl > .1 ? [[-e,-isl-1.4],[isl+1.4,e]] : [[-e,e]]; for (const o of r.l) { const lo = o.d-o.dd-CAR, hi = o.d+o.dd+CAR; f = f.flatMap(([a, b]) => hi <= a || lo >= b ? [[a, b]] : [[a, lo], [hi, b]].filter(([x, y]) => y-x > .5)); } r.free = f; }
  // какие преграды рядом с каждым отсчётом: физике незачем перебирать все
  tk.obN = Array.from({ length: tk.N }, () => null); for (const o of tk.obs) { const m = Math.ceil((o.ds+5)/tk.ds), i = Math.round(o.s/tk.ds); for (let j = -m; j <= m; j++) { const q = ((i+j)%tk.N+tk.N)%tk.N; (tk.obN[q] || (tk.obN[q] = [])).push(o); } }
}

class Track {
  constructor(def) {
    this.def = def; this.W = def.W; this.key = def.key;
    const A = axis(def.line); let P = A.pts; const M = P.length;
    // дуга не начинается рывком: ось сглажена, руль успевает повернуться
    for (let p = 0; p < 14; p++) P = P.map((b, i) => { const a = P[(i+M-1)%M], c = P[(i+1)%M]; return [(a[0]+2*b[0]+c[0])/4, (a[1]+2*b[1]+c[1])/4, b[2]]; });
    const cum = [0]; for (let i = 0; i < M; i++) { const a = P[i], b = P[(i+1)%M]; cum.push(cum[i]+Math.hypot(b[0]-a[0], b[1]-a[1])); }
    this.L = cum[M]; const N = this.N = Math.round(this.L / 4); this.ds = this.L / N;
    this.x = new Float32Array(N); this.z = new Float32Array(N); this.y = new Float32Array(N); this.yb = new Float32Array(N);
    const H = A.ys, base = f => { const s = f*A.L; let j = H.findIndex(q => q[0] > s); if (j < 0) j = 0; const b = H[j], a = H[(j+H.length-1)%H.length], l = (b[0]-a[0]+A.L)%A.L, q = ((s-a[0]+A.L)%A.L)/l; return lerp(a[1], b[1], q*q*(3-2*q)); };
    for (let i = 0, j = 0; i < N; i++) { const s = i*this.ds; while (cum[j+1] <= s) j++; const t = (s-cum[j])/(cum[j+1]-cum[j]), a = P[j], b = P[(j+1)%M]; this.x[i] = lerp(a[0], b[0], t); this.z[i] = lerp(a[1], b[1], t); this.y[i] = base(s/this.L); }
    for (const [f, H, len] of def.crests || []) for (let i = 0; i < N; i++) {
      const q = Math.abs(i*this.ds - f*this.L); if (q < len/2) this.y[i] += H * Math.pow(Math.cos(Math.PI*q/len), 2);
    }
    for (let p = 0; p < 3; p++) { const y = this.y.slice(); for (let i = 0; i < N; i++) this.y[i] = (y[(i+N-1)%N] + 2*y[i] + y[(i+1)%N]) / 4; }
    // эстакады и спуски под землю: yb — земля вокруг, y — сама дорога
    this.yb.set(this.y); for (const [a, b, h, r] of def.lifts || []) for (let i = 0; i < N; i++) { const s = i*this.ds; this.y[i] += h*smooth(a*this.L-r, a*this.L, s)*smooth(b*this.L+r, b*this.L, s); }
    // на опорах: дорога заметно выше земли. Тоннели: [начало, конец, высота холма]
    this.up = new Uint8Array(N); for (let i = 0; i < N; i++) this.up[i] = this.y[i]-this.yb[i] > 1.9 ? 1 : 0;
    this.tun = (def.tunnels || []).map(([a, b, h]) => ({ s0: a*this.L, s1: b*this.L, h }));
    this.tx = new Float32Array(N); this.tz = new Float32Array(N); this.a = new Float32Array(N); this.k = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const p = (i+N-1)%N, q = (i+1)%N, dx = this.x[q]-this.x[p], dz = this.z[q]-this.z[p], l = Math.hypot(dx, dz);
      this.tx[i] = dx/l; this.tz[i] = dz/l; this.a[i] = Math.atan2(dx, dz);
    }
    for (let i = 0; i < N; i++) this.k[i] = angDiff(this.a[(i+2)%N] - this.a[(i+N-2)%N]) / (4*this.ds);
    // острова развилок: полуширина по отсчётам, концы острые; wx — насколько дорога раздвинута в каждую сторону
    this.isl = new Float32Array(N); this.wx = new Float32Array(N);
    this.splits = (def.splits || []).map(([a, b, w]) => ({ s0: a*this.L, s1: b*this.L, w: w || SV.ISLE, tp: w ? 42 : 22 }));
    for (const q of this.splits) for (let i = 0; i < N; i++) { const s = i*this.ds; if (s < q.s0 || s > q.s1) continue; const k = smooth(q.s0, q.s0+q.tp, s)*smooth(q.s1, q.s1-q.tp, s); this.isl[i] = q.w*k; this.wx[i] = Math.max(0, q.w-3)*k; }
    // крутые повороты: [начало, конец, сторона (1 — влево)]; шпилька из двух дуг считается одним
    this.sharp = []; { const K = Array.from({ length: N }, (_, i) => (this.k[(i+N-1)%N]+this.k[i]+this.k[(i+1)%N])/3); let r = null; for (let i = 0; i <= N; i++) { const v = i < N ? K[i] : 0, on = Math.abs(v) > .0235; if (r && (!on || v*r.dir < 0)) { this.sharp.push(r); r = null; } if (on) { r = r || { s0: i*this.ds, dir: Math.sign(v), sum: 0 }; r.s1 = i*this.ds; r.sum += Math.abs(v)*this.ds; } }
      this.sharp = this.sharp.filter(r => r.sum > .6).reduce((l, r) => { const p = l[l.length-1]; if (p && p.dir === r.dir && r.s0-p.s1 < 14) { p.s1 = r.s1; p.sum += r.sum; } else l.push(r); return l; }, []); }
    this.ramps = (def.ramps || []).map(([f, d, w, len, h]) => ({ s0: f*this.L, d, w: w/2, len, h }));
    course(this, COURSE[def.key] || { o: [], k: [] });
  }
  arr(q, s) { s = this.wrap(s); const f = s/this.ds, i = Math.floor(f) % this.N; return lerp(q[i], q[(i+1)%this.N], f-Math.floor(f)); }
  // насколько дорога шире обычного с каждой стороны
  wide(s) { return this.splits.length ? this.arr(this.wx, s) : 0; }
  // полуширина острова развилки в точке s (0 — острова нет)
  isle(s) { return this.splits.length ? this.arr(this.isl, s) : 0; }
  // ближайшее к d место на дороге вне острова, с запасом m
  clearD(s, d, m) { const h = this.isle(s); if (h <= 0) return d; const lim = h+(m == null ? 1.2 : m); return Math.abs(d) >= lim ? d : (d < 0 ? -lim : lim); }
  // то же, но ещё и не перед преградой: сюда возвращают машину
  freeD(s, d, m) { d = this.clearD(s, d, m); for (const r of this.rows) { const g = this.gap(s, r.s0); if (g < 16 && this.gap(s, r.s1) > -4) return pass(r, d, .4); } return d; }
  // в тоннеле ли точка s, с запасом m с обеих сторон
  under(s, m) { return this.tun.some(q => { const g = this.gap(q.s0-(m||0), s); return g >= 0 && g <= q.s1-q.s0+2*(m||0); }); }
  // идёт ли дорога в точке s по эстакаде
  high(s) { return this.up[Math.round(this.wrap(s)/this.ds)%this.N] > 0; }
  // высота трамплина и его уклон вдоль дороги
  ramp(s, d) { for (const r of this.ramps) { const q = this.gap(r.s0, s); if (q < 0 || q > r.len) continue; const l = smooth(r.w+.7, r.w-.2, Math.abs(d-r.d)); if (l <= 0) continue; return [r.h*q/r.len*l, r.h/r.len*l]; } return null; }
  // насколько b впереди a по кольцу, со знаком
  gap(a, b) { return this.wrap(b-a+this.L/2)-this.L/2; }
  wrap(s) { return ((s % this.L) + this.L) % this.L; }
  at(s, d) {
    s = this.wrap(s); const i = Math.floor(s/this.ds) % this.N, q = (i+1)%this.N, t = s/this.ds - Math.floor(s/this.ds);
    const a = this.a[i] + angDiff(this.a[q]-this.a[i])*t, nx = Math.cos(a), nz = -Math.sin(a);
    return { x: lerp(this.x[i],this.x[q],t) + nx*d, z: lerp(this.z[i],this.z[q],t) + nz*d, y: lerp(this.y[i],this.y[q],t), a, i };
  }
  // положение машины в координатах трассы: s — вдоль, d — поперёк (плюс = левее)
  locate(e) {
    const N = this.N; let b = 0, bd = 1e18, i0, i1;
    if (e.idx == null) { i0 = 0; i1 = N-1; } else { i0 = e.idx-7; i1 = e.idx+7; }
    for (let i = i0; i <= i1; i++) { const k = ((i%N)+N)%N, dx = e.x-this.x[k], dz = e.z-this.z[k], q = dx*dx+dz*dz; if (q < bd) { bd = q; b = k; } }
    let al = (e.x-this.x[b])*this.tx[b] + (e.z-this.z[b])*this.tz[b];
    e.idx = b;
    if (al < 0) { b = (b+N-1)%N; al += this.ds; }
    const q = (b+1)%N, t = clamp(al/this.ds, 0, 1), a = this.a[b] + angDiff(this.a[q]-this.a[b])*t;
    const cx = lerp(this.x[b],this.x[q],t), cz = lerp(this.z[b],this.z[q],t);
    e.s = (b + t) * this.ds; e.ta = a; e.d = (e.x-cx)*Math.cos(a) - (e.z-cz)*Math.sin(a);
    e.gy = lerp(this.y[b], this.y[q], t); e.slope = (this.y[q]-this.y[b])/this.ds;
    if (this.ramps.length) { const r = this.ramp(e.s, e.d); if (r) { e.gy += r[0]; e.slope += r[1]; } }
    return e;
  }
}
SV.Track = Track;

/* ---------- Участник гонки ---------- */
SV.CP = 8; // контрольных отрезков на круге
SV.makeEnt = (id, kind, name, car, col) => ({
  id, kind, name, car, col, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, yaw: 0, st: 0,
  idx: null, s: 0, d: 0, ta: 0, gy: 0, slope: 0, lap: -1, cp: SV.CP-1, total: 0, fin: 0, best: 0, wind: [], sel: 0, hp: SV.CARS[car].hp,
  spin: 0, spin0: 1, zap: 0, calm: 0, tail: 0, stop: 0, wreck: 0, drift: false, dir: 0, air: false, draft: 0, wrong: 0, stuck: 0,
  ctl: { thr: 0, brk: 0, st: 0, drift: false, use: 0 },
});
SV.place = (e, track, s, d, lap) => {
  const p = track.at(s, d);
  Object.assign(e, { x: p.x, y: p.y, z: p.z, h: p.a, vx: 0, vz: 0, vy: 0, yaw: 0, st: 0, idx: p.i, lap, spin: 0, zap: 0, tail: 0, stop: 0, wreck: 0, drift: false, wrong: 0, stuck: 0 });
  if (lap < 0) e.cp = SV.CP-1;
  track.locate(e); SV.progress(e, track);
};
/* Пройденный путь. Отрезок засчитан, только если предыдущие пройдены по порядку;
   кто проехал старт задом наперёд, оказывается позади черты, а не на круг впереди */
SV.progress = (e, track) => { const sec = Math.min(SV.CP-1, Math.floor(e.s/track.L*SV.CP)); e.total = e.lap*track.L + (sec > e.cp ? e.s-track.L : e.s); };
SV.gridSlot = (track, i) => ({ s: track.L - 9 - i*5.5, d: (i%2 ? -1 : 1) * track.W * .36 });

/* ---------- Физика ---------- */
SV.step = (e, dt, track, ev) => {
  const c = SV.CARS[e.car], u = e.ctl;
  for (const k of ['spin','zap','calm','tail','stop','wreck']) if (e[k] > 0) e[k] = Math.max(0, e[k]-dt);
  const fx = Math.sin(e.h), fz = Math.cos(e.h), lx = fz, lz = -fx;   // вперёд и влево
  let vf = e.vx*fx + e.vz*fz, vl = e.vx*lx + e.vz*lz;
  const sp = Math.hypot(e.vx, e.vz), stun = e.spin > 0 || e.wreck > 0, W = track.W+track.wide(e.s);
  const offroad = Math.abs(e.d) > W + .6 && !e.air;
  // пределы скорости
  let max = c.max * (e.mul || 1), acc = c.acc;
  if (e.tail > 0) { max *= 1.32; acc *= 2.3; }
  if (e.zap > 0) max *= .52;
  if (offroad) max *= c.off;
  if (e.draft > 0) max *= 1 + .045*e.draft;
  // тяга и тормоз
  if (!e.air && !stun) {
    if (u.thr > 0) vf += (vf < max ? acc * u.thr * (1 - Math.pow(Math.max(0, vf)/max, 2.2)) : -Math.min(e.zap > 0 ? 42 : 16, (vf-max)*1.6)) * dt;
    else vf -= clamp(vf, -1, 1) * 6 * dt;
    if (u.brk > 0) { if (vf > .5) vf -= c.brk*u.brk*dt; else vf = Math.max(-13, vf - 16*u.brk*dt); }
    if (e.stop > 0) vf *= Math.exp(-3.6*dt);
    vf -= e.slope * Math.sign(Math.cos(e.h - e.ta)) * 9 * dt;
  }
  if (stun) { const q = Math.exp(-(e.wreck > 0 ? 1.9 : 1.25)*dt); vf *= q; vl *= q; }
  // руль
  e.st += (clamp(u.st, -1, 1) - e.st) * (1 - Math.exp(-dt / c.lag));
  if (u.drift && !e.drift && sp > 17 && Math.abs(e.st) > .25 && !e.air && !stun) { e.drift = true; e.dir = Math.sign(e.st); }
  if (e.drift && (!u.drift || sp < 11 || stun)) e.drift = false;
  let rate = 2.0 * c.turn / (1 + Math.pow(sp/46, 2)*.62) * clamp(vf/9, -1, 1);
  let steer = e.st;
  if (e.drift) { steer = e.dir*.42 + e.st*.86; rate *= 1.32; }
  if (e.zap > 0) steer += Math.sin(e.zap*19)*.4;
  // торможение в повороте догружает перед: машина входит острее
  if (u.brk > 0 && vf > 10 && !stun) rate *= 1.16;
  if (stun || e.air) rate *= .12;
  e.yaw = -steer*rate; e.h += e.yaw*dt;
  // боковое сцепление
  let g = (e.drift ? c.slide : c.grip)*(track.def.grip || 1);
  // шина насыщается: чем сильнее машину несёт боком, тем хуже она держит; сброс газа в дуге разгружает зад
  g /= 1 + Math.pow(Math.abs(vl)/9, 2)*.3; if (!e.drift && u.thr < .1 && sp > 25) g *= .9;
  if (offroad) g *= lerp(.55, 1, (c.off-.4)/.55);
  if (e.zap > 0) g *= .6;
  if (e.air) g = 0; if (stun) g = 1.2;
  const nl = vl*Math.exp(-g*dt), cap = Math.sqrt(Math.max(0, vf*vf + vl*vl - nl*nl));
  if (vf > 0 && !stun) vf = Math.min(Math.max(cap, vf), vf + (Math.abs(vl)-Math.abs(nl)) * (e.drift ? c.keep : .2));
  vl = nl;
  // поворот корпуса не поворачивает импульс сам по себе — это делает сцепление
  const wvx = vf*fx + vl*lx, wvz = vf*fz + vl*lz;
  e.vx = wvx; e.vz = wvz;
  // движение
  const s0 = e.s; e.x += e.vx*dt; e.z += e.vz*dt; track.locate(e);
  // боковая граница (стена или остров): d — где она, k — насколько она сама уходит вбок, out — с какой стороны машина
  const side = (lim, k, out) => {
    const sg = e.d < 0 ? -1 : 1, q = out/Math.hypot(1, k), sa = Math.sin(e.ta), ca = Math.cos(e.ta), nx = (ca*sg-sa*k)*q, nz = (-sa*sg-ca*k)*q, vn = e.vx*nx + e.vz*nz, mv = lim*sg-e.d;
    e.x += ca*mv; e.z -= sa*mv; e.d = lim*sg;
    if (vn < 0) { e.vx -= nx*vn*1.25; e.vz -= nz*vn*1.25; const f = 1 - Math.min(.3, -vn*.012); e.vx *= f; e.vz *= f; if (vn < -5 && ev && ev.wall) ev.wall(e, -vn, -out*sg); }
    const t = e.ta+Math.atan(k*sg), fwd = Math.cos(e.h-t) >= 0 ? t : t+Math.PI; e.h += angDiff(fwd-e.h)*Math.min(1, dt*3.5);
  };
  const wd = track.wide(e.s), lim = track.W+wd+3.7;
  if (Math.abs(e.d) > lim) side(lim, wd > 0 ? (track.wide(e.s+2)-track.wide(e.s-2))/4 : 0, -1);
  // остров развилки: отбойник посередине, отталкивает как стена
  const isl = track.isle(e.s);
  if (isl > 0 && e.y-e.gy < 1.1) { const m = isl+1.05*Math.min(1, isl/.5); if (Math.abs(e.d) < m) side(m, (track.isle(e.s+2)-track.isle(e.s-2))/4, 1); }
  // преграды на дороге: машина — два круга, нос и корма
  const near = track.obN[e.idx];
  if (near) for (const o of near) { if (e.y-o.y > o.h-.1) continue;
    for (const q of [1.15,-1.15]) { const px = e.x+Math.sin(e.h)*q-o.x, pz = e.z+Math.cos(e.h)*q-o.z, t = clamp(px*o.ux+pz*o.uz, -o.l, o.l); let nx = px-o.ux*t, nz = pz-o.uz*t, D = Math.hypot(nx, nz); const m = o.r+1.05; if (D >= m) continue;
      if (D < .01) { nx = Math.cos(e.ta); nz = -Math.sin(e.ta); D = 1; } nx /= D; nz /= D; const vn = e.vx*nx+e.vz*nz; e.x += nx*(m-Math.min(D, m)); e.z += nz*(m-Math.min(D, m));
      if (vn < 0) { const f = 1-Math.min(.28, -vn*.009), g = Math.sign(-nz*(e.x-o.x)+nx*(e.z-o.z)) || 1, slip = Math.min(7, -vn*.16); e.vx = (e.vx-nx*vn*1.22)*f-nz*g*slip; e.vz = (e.vz-nz*vn*1.22)*f+nx*g*slip;   // удар в лоб сталкивает вбок, чтобы не упираться
        if (vn < -5 && ev && ev.wall) ev.wall(e, -vn, o.d > e.d ? 1 : -1, o); }
      const w = Math.hypot(e.vx, e.vz); if (w > 5) { const h = Math.atan2(e.vx, e.vz), c2 = Math.cos(h-e.h); if (c2 > 0) e.h += angDiff(h-e.h)*Math.min(1, dt*6); } track.locate(e); } }
  // высота: на резком перегибе колёса отрываются
  e.vy -= 26*dt; const ny = e.y + e.vy*dt;
  if (ny <= e.gy + .01) {
    if (e.air && e.vy < -7 && ev && ev.land) ev.land(e, -e.vy);
    const vt = e.vx*Math.sin(e.ta) + e.vz*Math.cos(e.ta); e.vy = clamp(e.slope*vt, -20, 20); e.y = e.gy; e.air = false;
  } else { e.y = ny; e.air = e.y - e.gy > .22; }
  // круги и контрольные точки
  const L = track.L, sec = Math.min(SV.CP-1, Math.floor(e.s/L*SV.CP)), dS = e.s - s0;
  if (dS < -L/2) { if (e.cp === SV.CP-1) { e.lap++; e.cp = 0; if (ev && ev.lap) ev.lap(e); } }   // черта вперёд
  else if (dS > L/2) e.cp = 0;                                                                     // черта назад
  else if (sec === e.cp+1) e.cp = sec;
  SV.progress(e, track);
  const along = Math.cos(e.h-e.ta); e.wrong = along < -.3 && sp > 4 ? e.wrong+dt : 0;
  e.stuck = sp < 3 && u.thr > .5 && !stun ? e.stuck+dt : 0;
};

/* ---------- Столкновения корпусов: e отходит от o ---------- */
SV.bump = (e, o) => {
  if (Math.abs(e.y-o.y) > 1.8) return 0;
  const dx = e.x-o.x, dz = e.z-o.z; if (dx*dx+dz*dz > 30) return 0;
  let best = 1e9, bx = 0, bz = 0;
  for (const a of [-1.1,1.1]) for (const b of [-1.1,1.1]) {
    const ax = dx+Math.sin(e.h)*a-Math.sin(o.h)*b, az = dz+Math.cos(e.h)*a-Math.cos(o.h)*b, q = Math.hypot(ax, az);
    if (q < best) { best = q; bx = ax; bz = az; }
  }
  const R = 2.25; if (best >= R) return 0;
  if (best < .01) { bx = 1; bz = 0; best = 1; }
  const nx = bx/best, nz = bz/best, me = SV.CARS[e.car].mass, mo = SV.CARS[o.car].mass, w = mo/(me+mo);
  const push = (R-Math.min(best, R))*w; e.x += nx*push; e.z += nz*push;
  const rv = (e.vx-o.vx)*nx + (e.vz-o.vz)*nz;
  if (rv < 0) { const j = -rv*1.35*w; e.vx += nx*j; e.vz += nz*j; return -rv; }
  return .01;
};

/* ---------- Водитель-бот ----------
   ctx: ents — все машины, hazards — мины и разряды, threat(e) — сколько метров до снаряда сзади (0 = чисто), rank(e) — место с нуля */
SV.ai = (e, dt, track, ctx) => {
  const u = e.ctl, c = SV.CARS[e.car], sp = Math.hypot(e.vx, e.vz), ds = track.ds, N = track.N, skill = e.skill||1;
  const A = e.ai || (e.ai = { lane: 0, t: 0, rnd: SV.rng((e.seed || 7)*977), use: 3, bias: 0 });
  if ((A.t -= dt) <= 0) { A.t = 1.2 + A.rnd()*2.4; A.bias = (A.rnd()*2-1)*track.W*.42; }
  // внутренняя сторона ближайшего поворота
  const far = Math.round((sp*1.15 + 12)/ds); let km = 0;
  for (let i = 2; i < far; i += 2) { const k = track.k[(e.idx+i)%N]; if (Math.abs(k) > Math.abs(km)) km = k; }
  let lane = A.bias + clamp(km*34, -1, 1)*track.W*.5;
  // бонус по вкусу: побитый едет за ремонтом, остальные за тем, что ближе
  if (e.wind.length < SV.SLOTS) { let bs = 0; for (const k of track.kites) { const g = track.wrap(k.s-e.s); if (g < 8 || g > 62 || k.off > .4) continue;
    const v = 3 + (k.kind === 7 ? (e.hp < c.hp*.55 ? 6 : -2) : 0) + (((e.seed||0)+k.r+k.c*3)%4)*.8 - Math.abs(k.d-e.d)*.22; if (v > bs) { bs = v; lane = k.d; } } }
  for (const o of ctx.ents) if (o !== e) { const g = track.gap(e.s, o.s); if (g > 0 && g < 15 && Math.abs(o.d-e.d) < 2.6 && sp > Math.hypot(o.vx, o.vz)-2) lane = o.d + (o.d > 0 ? -4.6 : 4.6); }
  for (const h of ctx.hazards) { const g = track.gap(e.s, h.s); if (g > 0 && g < 44 && Math.abs(h.d-e.d) < h.r+1.8 && skill > .9) lane = h.d + (h.d > 0 ? -1 : 1)*(h.r+3); }
  // развилка впереди: выбираем сторону заранее и держимся её до конца острова
  { let isl = 0; for (let g = 0; g < 90; g += 6) isl = Math.max(isl, track.isle(e.s+g)*(g < 34 ? 1 : .5)); if (isl > 0) { if (A.side*e.d < -.6 && track.isle(e.s+10) > 0) { A.side = 0; if (A.gap) A.gap.clear(); }   // занесло на другую сторону: значит, едем там
    if (!A.side) A.side = Math.abs(e.d) > 1 ? Math.sign(e.d) : (A.rnd() < .5 ? -1 : 1); const m = isl+2.6; if (lane*A.side < m) lane = A.side*Math.max(m, Math.abs(lane)); } else A.side = 0; }
  const la = 11+sp*.42; let look = la, tight = 0, sh = 0; { const w = track.W+Math.min(track.wide(e.s), track.wide(e.s+la))-2.2; lane = clamp(lane, -w, w); }
  // преграды впереди: от дальнего ряда к ближнему ищем проезд, последнее слово за ближним
  { const R = [], hz = 20+sp*1.45, mem = A.gap || (A.gap = new Map()); for (const r of track.rows) { const g = track.gap(e.s, r.s0); if (g < hz && track.gap(e.s, r.s1) > -1) R.push([g, r]); else if (mem.size) mem.delete(r); }
    if (R.length) { R.sort((a, b) => a[0]-b[0]); let d = e.d, q0 = 0;
      R.forEach(([g, r], i) => { let f = mem.get(r); if (!f) { let c = 1e9; for (const w of r.free) { if (A.side && (w[0]+w[1])*A.side < 0) continue; const k = Math.min(1.3, (w[1]-w[0])/2), q = clamp(lane, w[0]+k, w[1]-k), v = Math.abs(clamp(d, w[0]+k, w[1]-k)-d)+Math.abs(q-lane)*.3+(w[1]-w[0] < 3 ? 2.5 : 0); if (v < c) { c = v; f = w; } } f = f || r.free[0]; mem.set(r, f); }
        const k = Math.min(1.3, (f[1]-f[0])/2), q = clamp(i ? d : lane, f[0]+k, f[1]-k); if (!i) q0 = q; else if (i === 1) q0 = clamp(q, ...((w, k) => [w[0]+k, w[1]-k])(mem.get(R[0][1]), Math.min(.9, (mem.get(R[0][1])[1]-mem.get(R[0][1])[0])/2))); d = q; });
      const g = R[0][0]; lane = q0; look = clamp(g+4, 10+sp*.14, la); tight = Math.abs(lane-e.d)/Math.max(3, g+2); sh = 5*Math.max(0, Math.abs(lane-e.d)-.6)/Math.pow(Math.max(14, g+3), 2); } else if (mem.size) mem.clear(); }
  A.lane += clamp(lane-A.lane, -(tight ? 26 : 11)*dt, (tight ? 26 : 11)*dt);
  const p = track.at(e.s + look, A.lane), want = angDiff(Math.atan2(p.x-e.x, p.z-e.z) - e.h);
  // цель близко — в дуге одной доводки мало, добавляем руль под сам поворот
  u.st = clamp(-want*3 - Math.max(0, 1-look/la)*track.k[e.idx]*sp*(1+Math.pow(sp/46, 2)*.62)/(2*c.turn), -1, 1);
  const lat = 62*skill*c.turn*(.75+c.grip*.028), vmax = Math.sqrt(lat/Math.max(Math.abs(km)+sh, .0008));   // sh — запас на объезд: уйти вбок в повороте можно только медленнее
  u.thr = sp < vmax ? 1 : .25; u.brk = sp > vmax+5 ? 1 : 0;
  u.drift = !tight && (e.drift ? Math.abs(want) > .1 : Math.abs(want) > .3) && sp > 24 && Math.abs(km) > .013;
  // упёрся: сдаёт назад, поворачивая нос к проезду
  if (A.back > 0) { A.back -= dt; u.thr = 0; u.brk = 1; u.drift = false; u.st = Math.sign(want)||1; } else if (e.stuck > .3) { A.back = .8; A.nb = (A.nb||0)+1; } else if (sp > 25) A.nb = 0;
  e.lost = A.nb > 2;   // трижды не выбрался сам: гонка вернёт на дорогу
  u.use = 0; if (!e.wind.length || (A.use -= dt) > 0) return;
  // выбор бонуса и стороны выстрела
  let ag = 1e9, bg = 1e9, al = 99, bl = 99, side = 1e9;
  for (const o of ctx.ents) if (o !== e && !o.fin && !(o.wreck > 0)) { const g = o.total-e.total, l = Math.abs(o.d-e.d); if (g > 0 && g < ag) { ag = g; al = l; } if (g <= 0 && -g < bg) { bg = -g; bl = l; } side = Math.min(side, Math.hypot(o.x-e.x, o.z-e.z, (o.y-e.y)*3)); }
  const th = ctx.threat(e), even = Math.abs(km) < .010, first = ctx.rank(e) === 0, hurt = e.hp/c.hp; let pick = -1, dir = 1;
  // Град не наводится: стреляем, только когда соперник окажется на линии огня
  const line = dir => ctx.ents.some(o => { if (o === e || o.fin || o.wreck > 0) return false; const hx = Math.sin(e.h)*dir, hz = Math.cos(e.h)*dir, dx = o.x-e.x, dz = o.z-e.z, g = dx*hx+dz*hz; if (g < 5 || g > (dir > 0 ? 110 : 55)) return false; if (Math.abs(o.y-e.y) > 5) return false; const T = g/Math.max(30, (dir > 0 ? SV.SHOT.fwd(sp) : SV.SHOT.back)-(o.vx*hx+o.vz*hz)); return Math.abs((dx+o.vx*T)*hz-(dz+o.vz*T)*hx) < 1.2; });
  const TRY = [
    () => ag > 9 && ag < 170 ? 1 : bg > 6 && bg < 34 && bl < 1.8 ? -1 : 0,
    () => th > 5 && th < 55 ? -1 : line(1) ? 1 : line(-1) ? -1 : 0,
    () => side < 12 || (th > 0 && th < 16) ? 1 : 0,
    () => !first ? 1 : bg < 60 ? -1 : 0,
    () => bg > 5 && bg < 55 ? -1 : ag > 20 && ag < 48 && al < 4 ? 1 : 0,
    () => even && sp > 20 && !(e.tail > 0) ? 1 : 0,
    () => (th > 0 && th < 60) || (hurt < .35 && side < 25) ? 1 : 0,
    () => hurt < .6 ? 1 : 0,
  ];
  // защита важнее нападения
  for (const k of [7,6,1,2,0,4,3,5]) { const i = e.wind.findIndex(b => b.k === k); if (i < 0) continue; const q = TRY[k](); if (q) { pick = i; dir = q; break; } }
  if (pick < 0) { A.use = .3; return; }
  const b = e.wind[pick]; e.sel = pick; u.use = dir; A.use = b.k === 1 && b.n > 1 ? .22 : (1.6 + A.rnd()*3.4)/clamp(skill, .6, 1.4);
};
if (typeof module !== 'undefined') module.exports = SV;
})(typeof window !== 'undefined' ? window : globalThis);
