/* Журнал входов в игру «Семь ветров» (Google Apps Script, бесплатно). Кто и когда заходил, видит только владелец.

   У скрипта два развёртывания с одним и тем же журналом:
   - открытое («У кого есть доступ»: все), OWNER = false. Сюда игра записывает входы. Наружу оно не отдаёт ничего.
     Его адрес вписан в SERVER в js/visits.js.
   - личное («У кого есть доступ»: только я), OWNER = true. Это страница журнала: Google сам не пускает на неё никого,
     кроме хозяина скрипта. Её адрес в игру и в репозиторий не вписывать.
   Поэтому перед каждым развёртыванием проверь OWNER и доступ: OWNER = true только вместе с «только я».

   Хранится имя, которое игрок вписал сам, случайный номер браузера, телефон или компьютер, время и число гонок. */
var OWNER = false;
var KEEP = 2000, PER_MINUTE = 60;

function doGet() { return OWNER ? page_() : done_(); }

function doPost(e) {
  if (OWNER) return done_();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return done_();
  try {
    var text = e.postData.contents, q = text.length < 500 ? JSON.parse(text) : null;
    if (q && q.v === 1) write_(q);
  } catch (x) { /* кривой запрос: не записываем */ } finally { lock.releaseLock(); }
  return done_();
}

function done_() { return ContentService.createTextOutput('{}').setMimeType(ContentService.MimeType.JSON); }

function count_(v) { return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(999, Math.floor(v))) : 0; }

// строка журнала: [вошёл, был в последний раз, имя, номер браузера, телефон или компьютер, гонок]; время ставит сервер
function write_(q) {
  if (!/^[a-z0-9]{12}$/.test(q.id) || !/^[a-z0-9]{8}$/.test(q.who)) return;
  var props = PropertiesService.getScriptProperties(), key = 'v/' + q.id, now = Math.floor(Date.now() / 1000), was = props.getProperty(key), old = was ? JSON.parse(was) : null;
  var name = String(q.n || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14);
  if (!old && full_(props, now)) return;
  if (old && old[3] !== q.who) return;
  props.setProperty(key, JSON.stringify([old ? old[0] : now, now, name || (old ? old[2] : ''), q.who, q.d === 'p' ? 'p' : 'c', Math.max(old ? old[5] : 0, count_(q.g))]));
}

// защита от мусора: не больше PER_MINUTE новых строк в минуту, самые старые уходят
function full_(props, now) {
  var minute = Math.floor(now / 60), m = JSON.parse(props.getProperty('minute') || '[0,0]');
  if (m[0] !== minute) m = [minute, 0];
  if (m[1] >= PER_MINUTE) return true;
  props.setProperty('minute', JSON.stringify([minute, m[1] + 1]));
  var l = list_(props);
  if (l.length >= KEEP) l.slice(KEEP - 100).forEach(function (r) { props.deleteProperty(r.key); });
  return false;
}

function list_(props) {
  var all = props.getProperties(), l = [];
  for (var k in all) if (k.indexOf('v/') === 0) try { var r = JSON.parse(all[k]); l.push({ key: k, at: r[0], last: r[1], name: r[2], who: r[3], phone: r[4] === 'p', races: r[5] }); } catch (x) { /* испорченная строка */ }
  return l.sort(function (a, b) { return b.at - a.at; });
}

/* ---------- страница владельца ---------- */
function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function word_(n, a, b, c) { var t = n % 100, o = n % 10; return n + ' ' + (t > 10 && t < 20 ? c : o === 1 ? a : o > 1 && o < 5 ? b : c); }

function page_() {
  var zone = Session.getScriptTimeZone(), l = list_(PropertiesService.getScriptProperties()), now = Math.floor(Date.now() / 1000);
  var fmt = function (at, f) { return Utilities.formatDate(new Date(at * 1000), zone, f); };
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'], today = fmt(now, 'yyyy-MM-dd'), before = fmt(now - 86400, 'yyyy-MM-dd');
  var day = function (at) { var d = fmt(at, 'yyyy-MM-dd'), p = d.split('-'); return d === today ? 'Сегодня' : d === before ? 'Вчера' : Number(p[2]) + ' ' + MONTHS[p[1] - 1] + (p[0] === today.slice(0, 4) ? '' : ' ' + p[0]); };
  var name = function (n) { return n ? '<b>' + esc_(n) + '</b>' : '<i>без имени</i>'; };
  var men = {}, order = [], html = '', head = '', here = 0, people = {};
  l.forEach(function (r) {
    var m = men[r.who]; if (!m) { m = men[r.who] = { names: [], n: 0, races: 0, last: 0 }; order.push(m); }
    if (r.name && m.names.indexOf(r.name) < 0) m.names.push(r.name); m.n++; m.races += r.races; m.last = Math.max(m.last, r.last);
    if (day(r.at) === 'Сегодня') { here++; people[r.who] = 1; }
  });
  l.slice(0, 500).forEach(function (r) {
    var d = day(r.at), min = Math.round((r.last - r.at) / 60), known = r.name || men[r.who].names[0] || '';
    if (d !== head) { html += (head ? '</table>' : '') + '<h3>' + d + '</h3><table>'; head = d; }
    html += '<tr><td class="t">' + fmt(r.at, 'HH:mm') + '</td><td>' + name(known) + '<small>' + (r.phone ? 'телефон' : 'компьютер') + (min > 0 ? ', был ' + (min < 60 ? min + ' мин' : Math.floor(min / 60) + ' ч ' + min % 60 + ' мин') : '') + '</small></td><td class="g">' + (r.races ? word_(r.races, 'гонка', 'гонки', 'гонок') : 'не играл') + '</td></tr>';
  });
  html = l.length ? html + '</table>' : '<p>Пока никто не заходил. Журнал заполняется с того дня, как его включили.</p>';
  var men2 = order.sort(function (a, b) { return b.last - a.last; }).slice(0, 200).map(function (m) {
    return '<tr><td>' + name(m.names[0]) + (m.names.length > 1 ? '<small>ещё писался: ' + m.names.slice(1, 6).map(esc_).join(', ') + '</small>' : '') + '</td><td class="g">' + word_(m.n, 'заход', 'захода', 'заходов') + ', ' + word_(m.races, 'гонка', 'гонки', 'гонок') + '<small>последний раз ' + day(m.last).toLowerCase() + ' в ' + fmt(m.last, 'HH:mm') + '</small></td></tr>';
  }).join('');
  var css = 'body{margin:0;background:#0e1016;color:#e9ebf1;font:16px/1.45 system-ui,sans-serif}main{max-width:720px;margin:0 auto;padding:24px 16px 60px}h1{font-size:26px;margin:0 0 4px}h2{font-size:20px;margin:36px 0 8px}h3{font-size:15px;font-weight:600;color:#9aa3b8;margin:22px 0 4px}p{color:#9aa3b8;margin:0}table{width:100%;border-collapse:collapse}td{padding:10px 8px 10px 0;border-top:1px solid #232734;vertical-align:top}b{font-weight:600}i{color:#8d95a8}small{display:block;color:#8d95a8;font-size:13px}.t{width:58px;color:#ffcf5a;font-variant-numeric:tabular-nums}.g{text-align:right;color:#c3c9d8}';
  return HtmlService.createHtmlOutput('<style>' + css + '</style><main><h1>Кто заходил в игру</h1><p>Сегодня: ' + word_(here, 'заход', 'захода', 'заходов') + ', ' + word_(Object.keys(people).length, 'игрок', 'игрока', 'игроков') + '. Эту страницу видишь только ты. Чтобы увидеть новое, обнови её.</p>' + html + (men2 ? '<h2>Игроки</h2><table>' + men2 + '</table>' : '') + '</main>')
    .setTitle('Семь ветров: кто заходил').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
