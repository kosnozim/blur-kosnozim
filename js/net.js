/* Семь ветров — сеть. Браузеры соединяются напрямую (WebRTC), ведущий раздаёт всем состояние.
   Для первого знакомства нужен бесплатный публичный брокер PeerJS; игровые данные через него не идут.
   Свой брокер: добавьте к адресу ?broker=host:port

   Если ведущий пропал, его роль переходит к следующему по порядку входа: порядок знают все,
   поэтому договариваться не нужно. Новый ведущий принимает соединения на свой адрес
   и заодно занимает адрес комнаты, чтобы код и ссылка продолжали работать. */
(function () {
'use strict';
const SV = window.SV, PRE = 'sem-vetrov-10-', ABC = 'abcdefghjkmnpqrstuvwxyz23456789', MAX = 8;
SV.newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join('');
SV.cleanCode = s => String(s||'').toLowerCase().replace(/^.*#/, '').replace(/[^a-z0-9]/g, '').slice(0, 8);
let lib = null;
const load = () => lib || (lib = window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = () => { lib = null; no(new Error('Не загрузился сетевой модуль. Обновите страницу.')); }; document.head.append(s); }));
/* Пути соединения. Сначала браузеры ищут друг друга напрямую; не вышло — данные идут через пересыльщиков PeerJS.
   Обычно до них идут по UDP, а строгие сети его закрывают, поэтому тот же адрес добавлен и по TCP */
const ice = () => { const d = window.peerjs && window.peerjs.util && window.peerjs.util.defaultConfig, l = d && d.iceServers; if (!l) return null; return { ...d, iceServers: l.map(s => { const u = [].concat(s.urls), t = u.filter(x => /^turn:/.test(x) && !/transport=/.test(x)); return t.length ? { ...s, urls: [...u, t[0]+'?transport=tcp'] } : s; }) }; };
const opts = () => { const b = new URLSearchParams(location.search).get('broker'), c = ice(); if (!b) return c ? { debug: 0, config: c } : { debug: 0 }; const [host, port] = b.split(':'); return { host, port: +port || 443, path: '/', secure: !port || +port === 443, debug: 0, ...(c ? { config: c } : {}) }; };
const WHY = { 'peer-unavailable': 'Заезда с таким кодом нет. Проверьте код или попросите новую ссылку.', full: 'В заезде уже восемь машин. Попроситесь в следующий.', 'unavailable-id': 'busy', 'browser-incompatible': 'Этот браузер не умеет прямые соединения. Подойдут свежие Chrome, Edge, Safari или Firefox.' };
const why = e => WHY[e && e.type] || 'Не получилось связаться с другими игроками. Проверьте интернет; рабочий VPN или файрвол может мешать.';
WHY.timeout = WHY.closed = 'Комната есть, но сеть не пропускает соединение. Выключите VPN или попробуйте другую сеть, например раздайте интернет с телефона.';
const T = () => performance.now(), sleep = ms => new Promise(r => setTimeout(r, ms)), shut = c => { try { c.close(); } catch (e) { /* уже закрыто */ } };
const okP = p => p && typeof p === 'object' && !Array.isArray(p) && JSON.stringify(p).length < 6000;
const clear = c => !c.dataChannel || c.dataChannel.bufferedAmount < 2e5;

class Room {
  constructor(code) { this.code = code; this.isHost = false; this.id = null; this.hostId = null; this.order = []; this.peers = new Map(); this.mine = {}; this.conns = new Map(); this.gone = new Map(); this.up = null; this.q = 0; this.seen = T(); this.beat = T(); this.moving = false; this.dead = false; this.onPeer = this.onLeft = this.onEnd = this.onHost = () => {}; }
  set(p) { Object.assign(this.mine, p); }
  // вызывается игрой ~20 раз в секунду
  flush() {
    if (this.dead) return; this.q++;
    if (!this.isHost) { const c = this.up; if (c && c.open && clear(c)) c.send({ p: this.mine, q: this.q }); return; }
    const all = [[this.id, this.mine], ...this.peers]; this.order = all.map(x => x[0]);
    for (const [id, c] of this.conns) if (c.open && clear(c)) c.send({ q: this.q, o: this.order, a: all.filter(x => x[0] !== id) });
  }
  close() { this.dead = true; clearInterval(this.watch); for (const p of [this.peer, this.alias]) if (p) try { p.destroy(); } catch (e) { /* уже закрыто */ } }
  leave() { if (this.dead) return; try { for (const c of this.isHost ? this.conns.values() : [this.up]) if (c && c.open) for (let i = 0; i < 3; i++) c.send({ bye: 1 }); } catch (e) { /* уже закрыто */ } this.dead = true; clearInterval(this.watch); setTimeout(() => this.close(), 150); }
  end(msg) { if (this.dead) return; this.close(); this.onEnd(msg); }

  /* --- ведущий: приём соединений --- */
  listen(p) { p.on('connection', c => { let q = 0;
    c.on('open', () => { if (this.dead) return shut(c); if (!this.isHost) { c.send({ at: this.hostId }); setTimeout(() => shut(c), 1200); return; }
      if (!this.peers.has(c.peer) && this.conns.size >= MAX-1) { c.send({ full: 1 }); setTimeout(() => shut(c), 600); return; }
      const old = this.conns.get(c.peer); this.conns.set(c.peer, c); this.gone.delete(c.peer); c.seen = T(); if (old && old !== c) shut(old); });
    c.on('data', d => { if (this.dead || this.conns.get(c.peer) !== c || !d || typeof d !== 'object') return; c.seen = T(); if (d.bye) return this.drop(c.peer); if (!(d.q > q) || !okP(d.p)) return; q = d.q; const old = this.peers.has(c.peer); this.peers.set(c.peer, { ...d.p, g: undefined, b: undefined }); this.onPeer(c.peer, d.p, !old); });
    const lost = () => { if (this.conns.get(c.peer) !== c) return; this.conns.delete(c.peer); this.gone.set(c.peer, T()+4000); }; c.on('close', lost); c.on('error', lost); }); }
  drop(id) { if (this.dead) return; const c = this.conns.get(id); this.conns.delete(id); this.gone.delete(id); if (c) shut(c); if (this.peers.delete(id)) this.onLeft(id); }
  // следующий ведущий занимает адрес комнаты, как только брокер его отпустит
  claim() { if (this.dead || !this.isHost || this.id === PRE+this.code) return; const p = new window.Peer(PRE+this.code, opts()); let ok = false; p.on('open', () => { ok = true; if (this.dead || !this.isHost) return p.destroy(); this.alias = p; this.listen(p); }); p.on('disconnected', () => { if (ok && !this.dead && !p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }, 1500); }); p.on('error', () => { if (!ok) { p.destroy(); setTimeout(() => this.claim(), 4000); } }); }

  /* --- гость: соединение с ведущим --- */
  dial(id, ms) { return new Promise((ok, no) => { if (this.dead) return no({ type: 'dead' }); const c = this.peer.connect(id, { reliable: false, serialization: 'json' }); let st = 0, q = 0; if (!c) return no({ type: 'broker' });
    const end = e => { if (st) return; st = 2; clearTimeout(tm); if (this.pend && this.pend.end === end) this.pend = null; shut(c); no(e); }, tm = setTimeout(() => end({ type: 'timeout' }), ms); this.pend = { id, end };
    c.on('open', () => c.send({ p: this.mine, q: ++this.q }));
    c.on('data', d => { if (this.dead || !d || typeof d !== 'object') return;
      if (st === 0) { if (d.full) return end({ type: 'full' }); if ('at' in d) return end({ type: 'at', at: d.at }); if (!Array.isArray(d.a)) return; st = 1; clearTimeout(tm); this.pend = null; const old = this.up; this.up = c; if (old && old !== c) shut(old); if (this.isHost) this.demote(); this.moving = false; ok(); }
      if (st !== 1 || this.up !== c) return; this.seen = T(); if (d.bye) return this.lostHost(true); if (!(d.q > q) || !Array.isArray(d.a)) return; q = d.q; this.take(d); });
    const cl = () => { if (st === 0) end({ type: 'closed' }); else if (this.up === c) this.lostHost(false); }; c.on('close', cl); c.on('error', cl); }); }
  // дозвониться до ведущего; если попали к гостю, он подскажет, кто ведёт
  async find(id, ms, bad) { let e; for (let i = 0; i < 3; i++) try { await this.dial(id, ms); return; } catch (x) { e = x; if (x.type !== 'at' || !x.at || x.at === id || x.at === bad || x.at === this.id) throw x; id = x.at; } throw e; }
  take(d) { const ids = new Set(), h0 = this.hostId; d.a.slice(0, MAX).forEach(([k, v], i) => { if (typeof k !== 'string' || !okP(v)) return; ids.add(k); const old = this.peers.has(k); this.peers.set(k, v); if (i === 0) this.hostId = k; this.onPeer(k, v, !old); });
    if (Array.isArray(d.o)) this.order = d.o.filter(x => typeof x === 'string').slice(0, MAX); if (h0 && h0 !== this.hostId) this.onHost(this.hostId, h0);
    for (const k of [...this.peers.keys()]) if (!ids.has(k)) { this.peers.delete(k); this.onLeft(k); } }

  /* --- ведущий пропал --- */
  async lostHost(bye) {
    if (this.dead || this.moving || this.isHost) return; this.moving = true; const old = this.hostId, up = this.up; this.up = null; if (up) shut(up);
    // вдруг оборвалось только у нас: пробуем вернуться к нему же
    if (!bye) try { await this.find(old, 2600); return; } catch (e) { /* и правда пропал */ }
    if (this.dead) return; if (this.peers.delete(old)) this.onLeft(old); const seq = this.order.filter(x => x !== old); if (!seq.includes(this.id)) seq.push(this.id);
    for (const id of seq) { if (this.dead) return; if (id === this.id) return this.promote(old);
      const till = T()+8000; while (T() < till && !this.dead) { try { await this.find(id, 3000, old); return; } catch (e) { if (e.type === 'full' || e.type === 'peer-unavailable') break; await sleep(500); } }
      if (this.peers.delete(id)) this.onLeft(id); }
  }
  promote(old) { this.isHost = true; this.moving = false; this.hostId = this.id; for (const id of this.peers.keys()) this.gone.set(id, T()+10000); this.claim(); this.onHost(this.id, old); }
  demote() { this.isHost = false; for (const c of this.conns.values()) shut(c); this.conns.clear(); this.gone.clear(); if (this.alias) { try { this.alias.destroy(); } catch (e) { /* уже закрыто */ } this.alias = null; } }
  // ведущий «проснулся» (телефон был заблокирован): если без него выбрали другого, возвращаемся гостем
  async wake() { if (this.waking) return; this.waking = true; for (const id of this.order.filter(x => x !== this.id)) try { await this.find(id, 3000, this.id); break; } catch (e) { /* пробуем следующего */ } this.waking = false; }
  start() { this.listen(this.peer); const p = this.peer; p.on('disconnected', () => { if (!this.dead) setTimeout(() => { if (!this.dead && p.disconnected && !p.destroyed) p.reconnect(); }, 1500); });
    this.watch = setInterval(() => { if (this.dead) return clearInterval(this.watch); const t = T(), slept = t-this.beat > 2400; this.beat = t;
      if (this.isHost) { if (slept && this.peers.size) { for (const c of this.conns.values()) c.seen = t; this.wake(); return; } for (const [id, c] of this.conns) if (t-c.seen > 6000) { this.conns.delete(id); this.gone.set(id, t+3000); shut(c); } for (const [id, x] of [...this.gone]) if (t > x) this.drop(id); }
      else if (slept) this.seen = t; else if (this.up && t-this.seen > 3300) this.lostHost(false); }, 500); }
}
const open = (room, id, ms) => new Promise((ok, no) => { const p = room.peer = id ? new window.Peer(id, opts()) : new window.Peer(opts()); let up = false; const tm = setTimeout(() => { p.destroy(); no(new Error(why())); }, ms);
  p.on('open', x => { if (up) return; up = true; clearTimeout(tm); room.id = x; ok(); });
  p.on('error', e => { if (!up) { clearTimeout(tm); p.destroy(); return no(new Error(why(e))); } if (e.type === 'peer-unavailable' && room.pend && String(e.message).includes(room.pend.id)) room.pend.end({ type: 'peer-unavailable' }); }); });

/* проверка связи: виден ли брокер и какие пути открывает эта сеть. Возвращает { broker, direct, relay } */
SV.netCheck = async () => {
  await load(); const o = { broker: false, direct: false, relay: false };
  const b = new Promise(ok => { const p = new window.Peer(opts()), end = v => { clearTimeout(t); try { p.destroy(); } catch (e) { /* уже закрыто */ } ok(v); }, t = setTimeout(() => end(false), 8000); p.on('open', () => end(true)); p.on('error', () => end(false)); });
  const g = new Promise(ok => { let pc; try { pc = new RTCPeerConnection(ice()||undefined); } catch (e) { return ok(); } const end = () => { clearTimeout(t); try { pc.close(); } catch (e) { /* уже закрыто */ } ok(); }, t = setTimeout(end, 9000); pc.onicecandidate = e => { if (!e.candidate) return end(); const s = e.candidate.candidate; if (/ typ (srflx|prflx) /.test(s)) o.direct = true; if (/ typ relay /.test(s)) { o.relay = true; if (o.direct) end(); } }; pc.createDataChannel('x'); pc.createOffer().then(d => pc.setLocalDescription(d)).catch(end); });
  [o.broker] = await Promise.all([b, g]); return o;
};
SV.hostGame = async code => { await load(); const r = new Room(code); await open(r, PRE+code, 15000); r.isHost = true; r.hostId = r.id; r.start(); return r; };
SV.joinGame = async code => { await load(); const r = new Room(code); await open(r, null, 15000); r.start(); try { await r.find(PRE+code, 15000); } catch (e) { r.close(); throw new Error(why(e)); } return r; };
})();
