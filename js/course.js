/* Семь ветров — вид развилок и преград. Где что стоит, решает SV.COURSE в js/core.js, здесь только картинка */
(function () {
'use strict';
const SV = window.SV, K = SV.kit, P = K.P, C = K.C, { clamp, lerp } = SV;

// w — всё, что нужно от строителя мира: трасса, кусок геометрии по пути, точка дороги, табло со стрелками, свет, деревья
SV.course3d = w => {
  const { track, key, at, Q, led, spots, plant, L } = w, rnd = SV.rng(Math.round(track.L*7)), AMB = C('#ff9a30');
  const RED = P('#c8301e',.55,0,.006), WHT = P('#e9e6df',.55,0,.004), YEL = P('#f2b21d',.5,.1,.008), BLK = P('#16181b',.6), CONC = P('#cfccc4',.75,0,0,1), STEEL = P('#8d949a',.4,.8), DARK = P('#1a1d21',.5,.6), RUB = P('#1b1b1d',.9), LAMP = P('#ff9a20',.4,0,.12), TAIL = P('#ff2a18',.4,0,.08);

  // валун: неровный купол из двух с половиной ярусов
  const stone = (q, x, y, z, r, m, sq) => { const h = SV.rng(Math.round(x*13+z*7+r*100)), B = Array.from({ length: 40 }, () => .8+h()*.42), pt = (a, b) => { const k = r*B[(b+1)*8+(a%8)]*(b === 3 ? .9 : 1), u = (a%8)/8*6.283, v = b*.5; return [x+Math.cos(u)*Math.cos(v)*k, y+Math.sin(v)*k*(sq||1), z+Math.sin(u)*Math.cos(v)*k]; }; for (let a = 0; a < 8; a++) for (let b = -1; b < 3; b++) q.quad(pt(a+1,b), pt(a,b), pt(a,b+1), pt(a+1,b+1), m); };
  const drum = (q, x, y, z) => { const c = (a, b, m) => q.tube([x,y+a,z],[x,y+b,z],.33,.33,10,m,b > .99); c(0,.3,YEL); c(.3,.52,BLK); c(.52,.78,YEL); c(.78,1.02,BLK); };
  const tyres = (q, x, y, z, m) => { for (let i = 0; i < 4; i++) q.tube([x,y+i*.27,z],[x,y+i*.27+.24,z],.38,.38,10,i === 3 || i === 1 ? m : RUB,true); };
  const DRAW = {
    // бетонный блок: широкая подошва, узкий верх, красно-белые метры
    jersey(o, q) { const len = (o.l+o.r)*2, n = 4; for (let i = 0; i < n; i++) { const e = (i+.5)/n*len-len/2, x = o.x+o.ux*e, z = o.z+o.uz*e, m = i%2 ? RED : WHT; q.box(x,o.y,z,o.a,.78,.22,len/n,CONC,{ faces: 'lrt' }); q.box(x,o.y+.22,z,o.a,.62,.3,len/n,m,{ taper: 1, faces: 'lrt' }); q.box(x,o.y+.52,z,o.a,.34,.42,len/n,m,{ faces: 'lrt' }); } for (const s of [-1,1]) { const x = o.x+o.ux*s*(len/2-.01), z = o.z+o.uz*s*(len/2-.01); q.box(x,o.y,z,o.a,.6,.5,.03,CONC,{ faces: 'fb' }); q.box(x,o.y+.5,z,o.a,.34,.44,.03,CONC,{ faces: 'fb' }); } },
    barrels(o, q) { for (const [a, b] of [[0,-.52],[.5,.28],[-.5,.28]]) drum(q, o.x+a, o.y, o.z+b); q.box(o.x,o.y+1.02,o.z,o.a,.2,.18,.2,LAMP); },
    // аварийный фургон, кормой к тем, кто едет
    van(o, q) { const F = (u, v) => [o.x+o.uz*u+o.ux*v, o.z-o.ux*u+o.uz*v], bx = (u, v, y, a, h, d, m, k) => { const p = F(u, v); q.box(p[0],o.y+y,p[1],o.a,a,h,d,m,k); }, body = P('#d9dde0',.42,.25), cab = P('#d8761f',.38,.3);
      bx(0,-.75,.55,2.2,1.85,4.4,body); bx(0,2.35,.5,2.1,1.0,1.7,cab); bx(0,2.2,1.5,1.98,.7,1.3,P('#10151b',.12,.6),{ taper: .86 }); bx(0,2.2,2.2,1.7,.05,1.1,cab); bx(0,0,.35,1.9,.22,6,DARK);
      for (let i = 0; i < 5; i++) bx(-.88+i*.44,-2.965,.75,.44,.75,.03,i%2 ? RED : WHT,{ faces: 'b' }); for (const u of [-1,1]) { bx(u*.92,-2.97,.6,.26,.12,.04,TAIL,{ faces: 'b' }); for (const v of [-1.9,2.3]) { const a = F(u*1.08,v), b = F(u*.8,v); q.tube([b[0],o.y+.4,b[1]],[a[0],o.y+.4,a[1]],.4,.4,12,RUB,true); } } bx(0,-.2,2.42,.9,.16,.24,LAMP); },
    cont(o, q) { K.house(at(o.s).fac, o.x, o.y-.02, o.z, o.a, 2.44, 2.59, 6.06, 3, (o.s*.37)%1, 0, 0); const e = -3.05, x = o.x+o.ux*e, z = o.z+o.uz*e; for (let i = 0; i < 6; i++) q.box(x+o.uz*(-1+i*.4),o.y+.3,z-o.ux*(-1+i*.4),o.a,.4,.34,.03,i%2 ? RED : WHT,{ faces: 'b' }); },
    rock(o, q) { const m = P(key === 'light' ? '#8f8677' : '#837f77',.88,0,0,.9); stone(q, o.x, o.y-.15, o.z, 1.5, m, 1.05); stone(q, o.x+1.25, o.y-.1, o.z-.7, .55, m, .9); stone(q, o.x-1.1, o.y-.1, o.z+.95, .45, m, .9); },
    stone(o, q) { const m = P('#8b867c',.88,0,0,.9); stone(q, o.x, o.y-.1, o.z, .98, m, 1); stone(q, o.x+.8, o.y-.08, o.z+.35, .34, m, .9); },
    log(o, q) { const e = o.l+o.r-.05, bark = P('#4b3626',.95,0,0,.8), cut = P('#c99a63',.8,0,.002), R = (u, y, k, r) => { const dx = o.uz*u, dz = -o.ux*u, A = [o.x+dx-o.ux*e*k,o.y+y,o.z+dz-o.uz*e*k], B = [o.x+dx+o.ux*e*k,o.y+y,o.z+dz+o.uz*e*k]; q.tube(A,B,r,r*.9,9,bark); q.tube(A,[A[0]-o.ux*.03,A[1],A[2]-o.uz*.03],r*.92,r*.92,9,cut,true); q.tube(B,[B[0]+o.ux*.03,B[1],B[2]+o.uz*.03],r*.84,r*.84,9,cut,true); }; R(0,.46,1,.47); R(.5,.24,.72,.24); },
    ice(o, q) { const a = P('#9fd0e8',.1,0,.002,.15), b = P('#d6edf7',.3,0,.001,.2); for (const [u, v, s, h, m, k] of [[0,0,2.0,2.1,a,.55],[.95,.5,1.0,1.2,b,.5],[-.85,-.6,1.1,1.45,a,.5],[-.6,.9,.8,.8,b,.6]]) q.box(o.x+u,o.y-.1,o.z+v,o.a+u*2,s,h,s*.9,m,{ taper: k }); },
    floe(o, q) { const a = P('#a9d6ec',.12,0,.002,.15); q.box(o.x,o.y-.1,o.z,o.a+.4,1.5,1.15,1.3,a,{ taper: .55 }); q.box(o.x+.6,o.y-.1,o.z+.4,o.a+1.3,.8,.65,.8,P('#d6edf7',.3,0,.001,.2),{ taper: .6 }); },
    iceb(o, q) { const len = (o.l+o.r)*2, h = SV.rng(Math.round(o.s*9+o.d*31)); for (let i = 0; i < 3; i++) { const e = (i+.5)/3*len-len/2; q.box(o.x+o.ux*e,o.y-.05,o.z+o.uz*e,o.a+(h()-.5)*.12,.95,.95+h()*.3,len/3+.04,i%2 ? P('#cfe6f2',.3,0,.001,.25) : P('#a4cfe6',.14,0,.002,.15),{ taper: .9 }); } },
    tyre(o, q) { for (const [a, b] of [[.4,.4],[-.4,.4],[.4,-.4],[-.4,-.4]]) tyres(q, o.x+a, o.y, o.z+b, a*b > 0 ? RED : WHT); },
    tyrew(o, q) { const e = o.l+o.r-.4, n = 5; for (let i = 0; i < n; i++) { const k = lerp(-e, e, i/(n-1)); tyres(q, o.x+o.ux*k, o.y, o.z+o.uz*k, i%2 ? RED : WHT); } },
  };
  for (const o of track.obs) DRAW[o.kind](o, at(o.s).prop);

  /* табло перед преградой: стрелка смотрит туда, где проезд; двойная — можно с любой стороны */
  for (const r of track.rows) { let lit = 0; for (const o of r.l) { if (o.kind === 'barrels' && track.isle(o.s) > 0 && Math.abs(o.d) < .5) continue;
      const lf = r.free.some(f => Math.abs(f[0]-(o.d+o.dd+SV.CARGAP)) < .3), rt = r.free.some(f => Math.abs(f[1]-(o.d-o.dd-SV.CARGAP)) < .3); if (!lf && !rt) continue; if (r.l.some(q => q !== o && q.s < o.s-2 && Math.abs(q.d-o.d) < 2)) continue;
      const wide = Math.min(2.3, Math.max(1.5, o.dd*1.6)), low = o.h < 1.3; led(o.s-(low && o.ds < 1.2 ? 0 : o.ds+.25), o.d, low ? o.h+.12 : .8, wide, .72, 0, lf && rt ? 0 : lf ? -1 : 1, false, 1); if (!lit++) spots.push([3,o.x,o.z,8,8,AMB,.8,0]); } }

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
      else if (key === 'circuit') { if (i%2) plant('leaf', p.x, p.z, .4+r*.25, y); else if (r < .5) tyres(g, p.x, y-.2, p.z, RED); }
      else if (r < .22) stone(g, p.x, y-.2, p.z, .6+rnd()*.9, P('#837f77',.88,0,0,.9), .9); else plant(key === 'forest' && r < .5 ? 'leaf' : 'pine', p.x, p.z, .42+rnd()*.38, y); }
  }
};
})();
