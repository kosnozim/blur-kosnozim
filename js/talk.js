/* Семь ветров — быстрые фразы: одна кнопка, и над машиной появляется «Ха-ха» или «Догоняй!».
   Работают в гонке, на итогах и в лобби. На телефоне остаётся один маленький смайлик без слов, чтобы не закрывать дорогу. */
(function () {
'use strict';
const SV = window.SV, S = SV.game, R = SV.rules, $ = id => document.getElementById(id), now = () => SV.now(), el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
const P = SV.PHRASES = [['😂', 'Ха-ха'], ['😎', 'Догоняй!'], ['😤', 'Реванш!'], ['😱', 'Ой-ой'], ['👏', 'Красиво!'], ['🙏', 'Прости'], ['👀', 'Я за тобой'], ['🏆', 'Победа моя!']];
const REPLY = [2, 6, 1, 0, 5, 1, 1, 2]; // чем бот отвечает на фразу
const LONG = 2.6, said = new Map(), later = []; let sentAt = -9, openAt = -9, botAt = -9;
const K = SV.talk = {
  open: false,
  // кто и что говорит прямо сейчас
  of(id) { const q = said.get(id); return q && now()-q.t < LONG ? q : null; },
  toggle(v) { K.open = v == null ? !K.open : v; openAt = now(); $('say').hidden = !K.open; },
  send(i) { K.toggle(false); if (!P[i] || now()-sentAt < 1) return; sentAt = now(); R.emit('s', S.id, i); SV.audio.sfx('ui'); },
  // за себя говорит сам игрок, за ботов ведущий
  hear(from, id, i) { const q = said.get(id); if (!P[i] || (id !== from && !/^b\d$/.test(id)) || (q && now()-q.t < .6)) return; said.set(id, { i, t: now() }); show(id, i); if (R.isHost() && S.phase === 'race' && !/^b\d$/.test(id) && now() > botAt && Math.random() < .4) { const l = S.ents.filter(e => e.kind === 'bot' && !e.fin); if (l.length) { later.push([now()+1.1, l[Math.floor(Math.random()*l.length)].id, REPLY[i]]); botAt = now()+8; } } },
  // боты тоже отвечают, но изредка
  react(e, by) { if (!R.isHost() || now() < botAt) return; const human = q => q && q.kind !== 'bot', r = Math.random(); if (e.kind === 'bot' && human(by) && r < .3) later.push([now()+.7, e.id, r < .15 ? 3 : 2]); else if (by && by.kind === 'bot' && human(e) && r < .25) later.push([now()+.9, by.id, r < .12 ? 0 : 5]); else return; botAt = now()+11; },
  reset() { said.clear(); later.length = 0; K.toggle(false); botAt = now()+12; },
  update(dt, pt) {
    const t = now(); if (K.open && t-openAt > 5) K.toggle(false);
    for (let i = later.length-1; i >= 0; i--) if (t > later[i][0]) { const [, id, k] = later.splice(i, 1)[0], e = R.byId(id); if (e && S.phase === 'race' && R.owned(e)) R.emit('s', id, k); }
    const q = K.of(S.id), m = $('mySay'), on = q && S.phase === 'race' && S.me && !S.me.fin; m.hidden = !on; if (on) { const p = pt(S.me, 1.75); m.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; }
    for (const e of S.ents) if (e.say && !K.of(e.id)) { e.say.remove(); e.say = null; }
  },
};
const chip = (i, c) => { const d = el('div', c); d.append(el('i', '', P[i][0]), el('span', '', P[i][1])); return d; };
function show(id, i) {
  if (S.phase === 'race') { const e = R.byId(id); if (id === S.id) { $('mySay').replaceChildren(...chip(i).childNodes); return; } if (!e) return; SV.audio.sfx('ui'); if (e.tag) { if (e.say) e.say.remove(); e.say = chip(i, 'say'); e.tag.append(e.say); } if (!(e.tv && +e.tag.style.opacity > .3)) SV.view.note(e.name+': '+P[i][0]+' '+P[i][1]); return; }
  // в лобби и на итогах фраза появляется рядом с именем
  const row = [...document.querySelectorAll('[data-who]')].find(q => q.dataset.who === id && q.offsetParent); if (!row) return; const was = row.querySelector('.say'); if (was) was.remove(); const c = chip(i, 'say'); row.append(c); SV.audio.sfx('ui'); setTimeout(() => c.remove(), LONG*1000);
}
/* ряд кнопок: в гонке открывается клавишей T или значком на телефоне, на итогах виден всегда */
const fill = box => { P.forEach((p, i) => { const b = el('button'); b.type = 'button'; b.append(el('kbd', '', i+1), el('i', '', p[0]), el('span', '', p[1])); b.setAttribute('aria-label', p[1]); b.addEventListener('click', e => { e.preventDefault(); K.send(i); }); box.append(b); }); };
K.init = () => { fill($('say')); fill($('sayR')); fill($('sayL')); };
})();
