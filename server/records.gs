/* Общая таблица рекордов для игры «Семь ветров» (Google Apps Script, бесплатно).

   Как включить, один раз:
   1. Открой https://script.new, сотри всё в окне и вставь этот файл целиком.
   2. «Начать развёртывание» → «Новое развёртывание» → шестерёнка → «Веб-приложение».
   3. «Запуск от имени»: я. «У кого есть доступ»: все. Нажми «Начать развёртывание».
   4. Скопируй адрес, который кончается на /exec, и впиши его в SERVER в js/records.js.

   Знак перед именем ставит игра: это номер машины (js/records.js, MARK).
   Скрипт хранит только имя, машину, время круга и дату. Почта и другие файлы Google ему не нужны.
   Стереть чужую или ошибочную строку: «Настройки проекта» → «Свойства скрипта». */
var VER = 1, KEEP = 20;
var MIN = { salt: 26.5, light: 25.2, pass: 22.4, river: 22.8, taiga: 24.5, cliff: 24.5, forest: 22.2, ice: 25, gp: 24.4 };

function doGet() { return reply(read()); }

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply(read());
  try {
    var text = e.postData.contents, q = text.length < 300000 ? JSON.parse(text) : null;
    if (q && q.v === VER && q.b) for (var k in q.b) add(k, q.b[k]);
  } catch (x) { /* кривой запрос: просто отдаём таблицу */ } finally { lock.releaseLock(); }
  return reply(read());
}

function read() {
  var all = PropertiesService.getScriptProperties().getProperties(), b = {}, pre = 'r' + VER + '/';
  for (var k in all) if (k.indexOf(pre) === 0) try { b[k.slice(pre.length)] = JSON.parse(all[k]); } catch (x) { /* испорченная строка */ }
  return b;
}

function reply(b) { return ContentService.createTextOutput(JSON.stringify({ v: VER, b: b })).setMimeType(ContentService.MimeType.JSON); }

function whole(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }

// та же проверка, что в игре: имя, возможное время, дата, семь отсечек по возрастанию
function clean(tr, r) {
  if (!Array.isArray(r) || typeof r[0] !== 'string') return null;
  var n = r[0].replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14), ms = r[1], at = r[2], sp = r[3];
  if (!n || !whole(ms) || ms < MIN[tr] * 1000 || ms > 600000 || !whole(at) || at < 1700000000 || at > Date.now() / 1000 + 172800) return null;
  var ok = Array.isArray(sp) && sp.length === 7 && sp.every(function (v, i) { return whole(v) && v > (i ? sp[i - 1] : 0) && v < ms; });
  return [n, ms, at, ok ? sp : []];
}

function add(key, rows) {
  var m = /^([a-z]+)\/([0-5])$/.exec(key);
  if (!m || !MIN.hasOwnProperty(m[1]) || !Array.isArray(rows)) return;
  var props = PropertiesService.getScriptProperties(), id = 'r' + VER + '/' + key, best = {}, was = props.getProperty(id), list = was ? JSON.parse(was) : [];
  list.concat(rows.slice(0, 60)).forEach(function (q) {
    var r = clean(m[1], q); if (!r) return; var n = '=' + r[0].toLowerCase(), o = best[n];
    if (!o || r[1] < o[1] || (r[1] === o[1] && r[2] < o[2])) best[n] = r;
  });
  var out = Object.keys(best).map(function (n) { return best[n]; }).sort(function (a, b) { return a[1] - b[1] || a[2] - b[2] || (a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1); }).slice(0, KEEP), now = JSON.stringify(out);
  if (out.length && now !== was) props.setProperty(id, now);
}
