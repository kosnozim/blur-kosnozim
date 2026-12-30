/* Семь ветров — вид развилок: острова посреди дороги, их ограждение, фонари и зелень */
(function () {
'use strict';
const SV = window.SV, K = SV.kit, P = K.P, C = K.C, { clamp, lerp } = SV;

// w — всё, что нужно от строителя мира: трасса, кусок геометрии по пути, точка дороги, табло со стрелками, свет, деревья
SV.course3d = w => {
  const { track, key, at, Q, led, spots, plant, L } = w, rnd = SV.rng(Math.round(track.L*7));
  const RED = P('#c8301e',.55,0,.006), WHT = P('#e9e6df',.55,0,.004), YEL = P('#f2b21d',.5,.1,.008), CONC = P('#cfccc4',.75,0,0,1), DARK = P('#1a1d21',.5,.6);

  /* широкие острова: земля, отбойники по краям, фонари к каждому пути и то, что растёт в этих местах */
  for (const q of track.splits) if (q.w > 2) {
    const city = key === 'salt', top = P(city ? '#7d7a72' : key === 'ice' ? '#cfdbe4' : key === 'circuit' ? '#4f7a34' : key === 'light' ? '#59583f' : '#3a4629',.95,0,0,city ? 1 : .4), CB = .22, kerb = [RED, WHT], JP = [[.30,0],[.24,.26],[.12,.72]], off = m => Math.max(0, m-.42);
    for (let s = q.s0; s < q.s1-.01; s += 2) { const e = Math.min(q.s1, s+2), a = track.isle(s), b = track.isle(e), g = at(s).prop, m = kerb[(s/2|0)%2], hump = k => CB+(city ? 0 : .5*clamp((k-2)/3, 0, 1)); if (a < .02 && b < .02) continue;
      for (const u of [-1,1]) { const A = u*a, B = u*b, f = (p0, p1, p2, p3, mt) => u > 0 ? g.quad(p0, p1, p2, p3, mt) : g.quad(p1, p0, p3, p2, mt);
        f(Q(e,B,0), Q(s,A,0), Q(s,A,CB), Q(e,B,CB), m); f(Q(e,B,CB), Q(s,A,CB), Q(s,0,hump(a)), Q(e,0,hump(b)), top);
        if (a > 1.2 && b > 1.2) { const c0 = off(a), c1 = off(b); for (let i = 0; i < 2; i++) { const [w0, y0] = JP[i], [w1, y1] = JP[i+1]; for (const v of [-1,1]) { const p = [Q(e,u*(c1+v*w0),CB+y0), Q(s,u*(c0+v*w0),CB+y0), Q(s,u*(c0+v*w1),CB+y1), Q(e,u*(c1+v*w1),CB+y1)]; (u*v > 0) ? g.quad(...p, CONC) : g.quad(p[1],p[0],p[3],p[2], CONC); } } const t = JP[2]; g.quad(Q(s,u*c0-t[0],CB+t[1]), Q(e,u*c1-t[0],CB+t[1]), Q(e,u*c1+t[0],CB+t[1]), Q(s,u*c0+t[0],CB+t[1]), (s/2|0)%4 ? CONC : YEL); } } }
    led(q.s0+14, 0, 1.0, 2.4, 1.1, 0, 0);
    const poles = []; let side = 1; for (let s = q.s0+q.tp*.7; s < q.s1-q.tp*.5; s += 21, side = -side) { const m = track.isle(s), p = track.at(s, side*(m-1.1)), h = track.at(s, side*(m+1.7)), g = at(s).prop, H = 8.4; poles.push(p); g.tube([p.x,p.y+CB,p.z],[p.x,p.y+H,p.z],.12,.08,7,DARK); g.tube([p.x,p.y+H,p.z],[h.x,h.y+H+.1,h.z],.06,.05,6,DARK); g.box(h.x,h.y+H,h.z,h.a+Math.PI/2,.34,.10,.92,DARK); g.box(h.x,h.y+H-.03,h.z,h.a+Math.PI/2,.26,.03,.78,P(C(L.lamp),.4,0,.62),{ faces: 'fblru' }); spots.push([0,h.x,h.z,22,22,C(L.lamp),L.lampK,0]); w.lampPos.push({ x: h.x, y: h.y, z: h.z, h: H, c: C(L.lamp) }); }
    // насаждения и предметы: не ближе полутора метров к краю острова и не у столбов
    for (let s = q.s0+q.tp*.55, i = 0; s < q.s1-q.tp*.45; s += city ? 9 : 4.6, i++) { const m = track.isle(s)-1.9; if (m < .4) continue; const d = city ? 0 : (rnd()*2-1)*m, p = track.at(s, d), y = p.y+CB+(city ? 0 : .3), g = at(s).prop; if (poles.some(c => Math.hypot(c.x-p.x, c.z-p.z) < 2.4)) continue; const r = rnd();
      if (city) { if (i%3 === 1) { g.box(p.x,y,p.z,p.a,1.6,2.7,5,P('#2b3138',.4,.5)); g.box(p.x,y+2.7,p.z,p.a,2.1,.16,5.4,DARK); g.box(p.x,y+.8,p.z,p.a,1.66,1.4,4.4,P('#ffd9a0',.3,0,.03),{ faces: 'lr' }); } else { g.box(p.x,y,p.z,p.a,1.8,.55,1.8,CONC); plant('leaf', p.x, p.z, .62+r*.2, y+.4); } }
      else if (key === 'ice') { const h = 1.2+r*r*4.6, W = 1+r*1.7; g.box(p.x,y-.4,p.z,rnd()*6.28,W,h,W*.9,r < .6 ? P('#a9d6ec',.12,0,0,.15) : P('#d8eef8',.35,0,0,.2),{ taper: .35+rnd()*.4 }); }
      else if (key === 'circuit') { if (i%2) plant('leaf', p.x, p.z, .4+r*.25, y); }
      else plant(key === 'forest' && r < .5 ? 'leaf' : 'pine', p.x, p.z, .42+rnd()*.38, y); }
  }
};
})();
