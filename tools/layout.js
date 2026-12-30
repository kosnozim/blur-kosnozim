/* Расставляет преграды и бонусы на всех трассах и записывает их числами в js/core.js (между COURSE и END).
   Запуск: node tools/layout.js [номер варианта]. Без записи, только проверка: node tools/layout.js --check
   После изменения расстановки старые рекорды несравнимы: см. SAVE в js/records.js */
const fs = require('fs'), path = require('path'), F = path.join(__dirname, '../js/core.js'); require(F);
const SV = globalThis.SV, { clamp, lerp } = SV, CHECK = process.argv.includes('--check'), VAR = +process.argv[2]||0;
// вид дороги: крупные преграды, чем перегорожено, мелкие
const SET = { salt: ['van,cont','jersey','barrels'], light: ['cont,rock','jersey','barrels'], pass: ['rock,log','jersey','stone'], forest: ['log,rock','log','stone'], ice: ['ice','iceb','floe'], circuit: ['tyre','tyrew','tyre'] };
// эти преграды расставляются, но в игру не попадают: места остальных от этого не меняются
const GONE = ['jersey'];
const r2 = v => Math.round(v*100)/100;

function make(def, seed) {
  const was = SV.COURSE[def.key]; SV.COURSE[def.key] = { o: [], k: [] }; const tk = new SV.Track(def); SV.COURSE[def.key] = was;
  const L = tk.L, W = tk.W, rnd = SV.rng(seed), [BIG, WALL, SMALL] = SET[def.kind], big = BIG.split(','), O = [], K = [];
  const size = (kind, turn) => { const [l, r] = SV.OBS[kind]; return [l*Math.abs(Math.cos(turn))+r, l*Math.abs(Math.sin(turn))+r]; };
  const put = (kind, s, d, turn) => { const [ds, dd] = size(kind, turn); O.push({ kind, s: tk.wrap(s), d, turn, ds, dd }); };
  const bonus = (s, d, o) => K.push({ s: tk.wrap(s), d, ...o }), pick = l => l[Math.floor(rnd()*l.length)], sgn = () => rnd() < .5 ? -1 : 1, mix = l => { for (let i = l.length-1; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const inn = (s, a, b) => { const q = tk.gap(a, s); return q >= 0 && q <= b-a; };
  // стена поперёк дороги от края d0 до d1
  const wall = (s, d0, d1) => { const step = SV.OBS[WALL][0]*2+.5, n = Math.max(1, Math.round(Math.abs(d1-d0)/step)), g = Math.sign(d1-d0); for (let i = 0; i < n; i++) put(WALL, s+(rnd()-.5)*.5, d1-g*step*(i+.5), Math.PI/2+(rnd()-.5)*.14); };
  const bend = (s, a, b) => { let k = 0; for (let q = a; q <= b; q += tk.ds) { const v = tk.arr(tk.k, s+q); if (Math.abs(v) > Math.abs(k)) k = v; } return k; };
  // здесь преград не ставим: старт, приземление с трамплина, мост, гребень, развилка
  const busy = (s, len) => { for (let q = -4; q <= len+4; q += 6) { const t = s+q; if (inn(t, L-185, L+100) || tk.ramps.some(r => inn(t, r.s0-34, r.s0+r.len+46)) || tk.splits.some(r => inn(t, r.s0-34, r.s1+24)) || def.bridges.some(r => inn(t, r[0]*L-16, r[1]*L+6)) || (def.crests||[]).some(r => inn(t, r[0]*L-8, r[0]*L+r[2]/2+22))) return true; } return false; };
  const PLAN = {
    one() { const d = pick([-.4,0,.4])*W+(rnd()-.5)*2, g = d > 1 ? 1 : d < -1 ? -1 : sgn(), k = pick(big), r = SV.OBS[k][1]; put(k, this.s, d, k === 'log' ? Math.PI/2+(rnd()-.5)*.5 : (rnd()-.5)*.5); bonus(this.s+4, d+g*(r+2.1)); return 0; },
    gate() { const c = (rnd()*2-1)*W*.38, hw = 3.9; if (W-c-hw > 2) wall(this.s, W+.4, c+hw); if (W+c-hw > 2) wall(this.s, -W-.4, c-hw); const g = c > 0 ? -1 : 1; bonus(this.s+13, g*(W-1.5)); return 16; },
    snake() { const g = sgn(); wall(this.s, g*(W+.4), g*W*.16); wall(this.s+40, -g*(W+.4), -g*W*.16); bonus(this.s+12, g*(W-1.4)); bonus(this.s+53, -g*(W-1.4)); return 54; },
    posts() { let g = sgn(); for (let i = 0; i < 3; i++, g = -g) { put(SMALL, this.s+i*27, g*W*.3, 0); if (i !== 1) bonus(this.s+i*27+2, g*(W*.3+SV.OBS[SMALL][1]+2.2)); } return 54; },
    line() { const d = (rnd()-.5)*W*.5, step = SV.OBS[WALL][0]*2+.8; for (let i = 0; i < 4; i++) put(WALL, this.s+i*step, d+i*.35, .09); bonus(this.s+step*3+2, d+1+(d > 0 ? 2.3 : -2.3)); return 14; },
    // поворот: преграда у внешнего края, туда выносит того, кто вошёл слишком быстро
    edge() { const g = this.k > 0 ? -1 : 1, k = pick(big); put(k, this.s, g*W*.66, k === 'log' ? Math.PI/2 : 0); bonus(this.s+3, g*(W*.66-SV.OBS[k][1]-2.2)); return 0; },
  };
  const len = { one: 0, gate: 16, snake: 54, posts: 54, line: 14, edge: 0 }, bag = []; let s = 100, last = '';
  while (s < L-190) {
    const k = bend(s, -34, 14); let name = '';
    if (Math.abs(k) > .017) name = Math.abs(k) < .034 && last !== 'edge' ? 'edge' : ''; else { if (!bag.length) bag.push(...mix(['one','gate','snake','posts','line','one'])); const i = bag.findIndex(n => !busy(s, len[n]) && Math.abs(bend(s, 0, len[n]+8)) < .017); if (i >= 0) name = bag.splice(i, 1)[0]; }
    if (!name || busy(s, len[name])) { s += 8; continue; }
    PLAN.s = s; PLAN.k = k; last = name; s += PLAN[name]()+42+rnd()*20;
  }
  // развилки: перед носом острова буфер, на одном пути преграды и бонусы, другой почти свободен
  tk.splits.forEach((q, i) => {
    put('barrels', q.s0+4, 0, 0); const risk = i&1 ? 1 : -1, at = (f, u) => { const t = lerp(q.s0+q.tp, q.s1-q.tp, f), a = tk.isle(t), b = W+tk.wide(t); return [t, lerp(a, b, u)]; };
    if (q.w < 2) { const [t, d] = at(.75, .8), r = tk.ramps.find(r => inn(r.s0, q.s0, q.s1)), g = r ? -Math.sign(r.d) : risk; bonus(t, g*d); bonus(q.s0+q.tp, g*(tk.isle(q.s0+q.tp)+1.7)); return; }
    const u0 = rnd() < .5 ? 0 : 1, two = q.s1-q.s0-q.tp*2 > 44, e = at(.4, .86);
    // преграда вплотную к острову или к краю дороги, бонус сразу за ней
    for (const [f, u] of two ? [[.05, u0], [.95, 1-u0]] : [[.5, u0]]) { const a = at(f, u); put(SMALL, a[0], risk*(a[1]+(u ? -.5 : SV.OBS[SMALL][1]+.5)), 0); bonus(a[0]+3, risk*at(f, u ? .68 : .32)[1]); } bonus(e[0], -risk*e[1]);
  });
  // за трамплином бонус висит в воздухе: достанет только тот, кто прыгнул
  for (const r of tk.ramps) bonus(r.s0+r.len+13, r.d, { up: 1.9 });
  // пустые места: у самой стены, поочерёдно слева и справа
  let g = sgn(); for (let q = 40; q < L-60; q += 12) if (!K.some(k => Math.abs(tk.gap(k.s, q)) < 46) && !O.some(o => Math.abs(tk.gap(o.s, q)) < 12) && !tk.ramps.some(r => inn(q, r.s0-8, r.s0+r.len+12))) { bonus(q, g*(W+tk.wide(q)-1.2)); g = -g; }
  // одиночные места, где всегда лежит ускорение: на трамплинах и у края
  def.pads.forEach((p, i) => { const s = p[0]*L, r = tk.ramps.some(r => inn(s, r.s0-20, r.s0+r.len+20)); bonus(s, r ? p[1] : (i&1 ? -1 : 1)*(W+tk.wide(s)-1.4), { fix: 1 }); });
  // и нигде не лежать у середины дороги: за ним надо свернуть. У островов середина занята, там бонус жмётся к отбойнику
  const hit = (s, d) => O.some(o => Math.abs(tk.gap(o.s, s)) < o.ds+1.3 && Math.abs(o.d-d) < o.dd+1.3);
  for (const k of K) { const e = W+tk.wide(k.s); if (k.up || Math.abs(k.d) > e*.42) continue; const g0 = k.d < 0 ? -1 : 1, spot = [.5,.62,.74,.86].flatMap(u => [[k.s, g0*u*e], [k.s, -g0*u*e]]).find(([s, d]) => !hit(s, d) && Math.abs(d) > tk.isle(s)+1.6); if (spot) k.d = spot[1]+(rnd()-.5)*.6; }
  // бонус не должен лежать внутри преграды или на острове
  for (const k of K) for (let n = 0; n < 4; n++) { if (tk.isle(k.s) > 0) k.d = tk.clearD(k.s, k.d, 1.5); const o = O.find(o => Math.abs(tk.gap(o.s, k.s)) < o.ds+1.3 && Math.abs(o.d-k.d) < o.dd+1.3); if (!o) break; k.d = o.d+(k.d < o.d ? -1 : 1)*(o.dd+1.4); if (Math.abs(k.d) > W+tk.wide(k.s)+1) k.s = tk.wrap(o.s+o.ds+3); }
  O.sort((a, b) => a.s-b.s); K.sort((a, b) => a.s-b.s);
  return { o: O.map(o => [o.kind, r2(o.s), r2(o.d), r2(o.turn)]), k: K.map(k => k.fix ? [r2(k.s), r2(k.d), 0, 1] : k.up ? [r2(k.s), r2(k.d), k.up] : [r2(k.s), r2(k.d)]) };
}

// есть ли сквозной путь: шаг 1 м, машина уходит вбок не круче 1 к 5 и нигде не ближе запаса к преграде
function way(tk) {
  const n = Math.floor(tk.L), D = .25, m = Math.ceil((tk.W+4)/D), ok = (s, d) => { const isl = tk.isle(s); if (Math.abs(d) > tk.W+tk.wide(s)-1.1 || (isl > 0 && Math.abs(d) < isl+1.3)) return false; for (const o of tk.obs) { const g = Math.abs(tk.gap(o.s, s)); if (g > 6) continue; const dx = g, dy = Math.abs(d-o.d); if (dx < o.ds+1.5 && dy < o.dd+1.25) return false; } return true; };
  let cur = new Uint8Array(2*m+1).fill(1), acc = 0, thin = 99; for (let s = 0; s < n; s++) { const nx = new Uint8Array(2*m+1); acc += .2; const st = Math.floor(acc/D); acc -= st*D; let c = 0, best = 0; for (let j = -m; j <= m; j++) { let r = 0; for (let q = -st; q <= st && !r; q++) r = cur[j+q+m]||0; if (r && ok(s, j*D)) { nx[j+m] = 1; c++; best = Math.max(best, c); } else c = 0; } if (!best) return { ok: false, at: s }; thin = Math.min(thin, best*D); cur = nx; }
  return { ok: true, thin };
}
module.exports = { way };
if (require.main === module) {
  const out = []; let bad = 0;
  for (const def of SV.TRACKS) {
    let c = SV.COURSE[def.key], w, tk, n = 0; const h = [...def.key].reduce((a, x) => (a*31+x.charCodeAt(0))%1000003, 7+VAR*101);
    if (CHECK) { tk = new SV.Track(def); w = way(tk); } else do { c = make(def, h+n*977); SV.COURSE[def.key] = c; tk = new SV.Track(def); w = way(tk); } while ((!w.ok || w.thin < 2.5) && ++n < 60);
    if (!CHECK) { c.o = c.o.filter(o => !GONE.includes(o[0])); tk = new SV.Track(def); w = way(tk); }
    if (!w.ok) bad++; const cnt = {}; for (const o of c.o) cnt[o[0]] = (cnt[o[0]]||0)+1;
    console.log((w.ok ? 'ок    ' : 'ПЛОХО ')+def.name.padEnd(9), 'преград', String(c.o.length).padStart(3), 'рядов', tk.rows.length, 'развилок', tk.splits.length, 'бонусов', c.k.length, w.ok ? 'самое узкое место '+w.thin.toFixed(1)+' м' : 'перекрыто на '+w.at+' м', JSON.stringify(cnt)); out.push(`  ${def.key}: ${JSON.stringify(c).replace(/"(o|k)":/g, '$1:').replace(/"/g, "'")},`);
  }
  if (bad) process.exit(1); if (!CHECK) { const s = fs.readFileSync(F, 'utf8'), a = s.indexOf('/*COURSE*/')+10, b = s.indexOf('/*END*/'); fs.writeFileSync(F, s.slice(0, a)+'\n'+out.join('\n')+'\n'+s.slice(b)); }
}
