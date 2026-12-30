/* Семь ветров — журнал входов. Игра сообщает владельцу, кто и когда зашёл: имя, которое игрок вписал сам, случайный номер браузера,
   телефон или компьютер, число гонок. Время ставит сервер (server/visits.gs). Прочитать журнал отсюда нельзя, его видит только владелец. */
(function (root) {
'use strict';
const SV = root.SV, SERVER = 'https://script.google.com/macros/s/AKfycbyzStj10UT0_AbDXFF3zrI8khoY_eqEF31h06hSJKAV0cJNiAukwSgBywGpqzlEPUzd/exec'; // открытый адрес, только запись (server/visits.gs)
const code = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(v => (v%36).toString(36)).join(''); };
// на своём компьютере разработчика журнал не трогается, как и общая таблица рекордов
const url = () => { try { return new URLSearchParams(location.search).get('visits')||(/^(localhost|127\.|\[::1\])/.test(location.hostname) ? '' : SERVER); } catch (e) { return ''; } };
let hook = null, id = '', who = '', races = 0, sent = '', at = 0, gone = 0;
try { who = localStorage.getItem('sv.who')||''; } catch (e) { /* хранилище закрыто */ }
if (!/^[a-z0-9]{8}$/.test(who)) { who = code(8); try { localStorage.setItem('sv.who', who); } catch (e) { /* хранилище закрыто */ } }
const name = () => String(hook.opt.nick||'').trim() ? SV.rules.cleanName(hook.opt.nick) : '';
function send(leave) {
  const u = url(); if (!u || !hook) return; const body = JSON.stringify({ v: 1, id, who, n: name(), d: hook.touch ? 'p' : 'c', g: races }); sent = body; at = Date.now();
  try { if (leave && navigator.sendBeacon) navigator.sendBeacon(u, new Blob([body], { type: 'text/plain;charset=utf-8' })); else fetch(u, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body }).catch(() => {}); } catch (e) { /* журнал не должен мешать игре */ }
}
const enter = () => { id = code(12); races = 0; send(); };
SV.visits = {
  init(h) {
    hook = h; enter();
    // ушёл со страницы: запомнить, сколько пробыл; вернулся через полчаса и позже: это новый вход
    document.addEventListener('visibilitychange', () => { if (document.hidden) { gone = Date.now(); if (gone-at > 5000) send(true); } else if (gone && Date.now()-gone > 18e5) enter(); });
    for (const q of ['nick', 'kM']) document.getElementById(q).addEventListener('change', () => { if (JSON.parse(sent||'{}').n !== name()) send(); });
  },
  race() { races++; send(); },
};
})(window);
