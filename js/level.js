/* Семь ветров — дорога выше и ниже земли: эстакады на опорах, тоннели; неоновые стрелки на крутых поворотах */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, K = SV.kit, { clamp, lerp, smooth } = SV, C = K.C, P = K.P;
// цвет неона у каждой трассы: стрелки, дуги тоннеля, кромка эстакады
const NEON = { salt: '#ff2e88', light: '#ff8a1e', pass: '#ff3b2e', river: '#19d8ff', taiga: '#ffb31a', cliff: '#ff2e88', forest: '#ff7a1e', ice: '#ff3158', gp: '#ffcc1a' };
const CONC = P('#ffffff',.8,0,0,1), DARK = P('#14161a',.5,.6), STEEL = P('#8d9296',.38,.9,0,0);

/* стрелка: трубка-уголок. Цвет накаляется в середине, вспышка бежит от стрелки к стрелке в сторону поворота.
   aE: номер по порядку, сторона (1 — вправо, -1 — влево, если смотреть на щит), стрелок на щите; лежит ли на дороге */
let mat; const arrowMat = () => mat || (mat = G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  vertexShader: 'attribute vec2 uv2x; attribute vec4 aE; attribute vec3 aC; varying vec2 vQ; varying vec4 vE; varying vec3 vC; void main(){ vQ=uv2x; vE=aE; vC=aC; gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }',
  fragmentShader: `varying vec2 vQ; varying vec4 vE; varying vec3 vC;
   float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
   void main(){ if(uPass>.5&&uPass<1.5&&vW.y<vH-.1) discard; float L=length(vW-cameraPosition),aa=clamp(L*.0016,0.,.05);
    float n=vE.z,x=vE.y>0.?vQ.x:n-vQ.x,i=clamp(floor(x),0.,n-1.); vec2 p=vec2(x-i,vQ.y); float d=min(seg(p,vec2(.30,.16),vec2(.70,.5)),seg(p,vec2(.70,.5),vec2(.30,.84)));
    float ph=fract(uT*1.5-(vE.x+i/n)*.17); float run=.42+.95*smoothstep(.5,0.,ph);
    float core=smoothstep(.055+aa,.022,d),tube=smoothstep(.10+aa,.055,d),halo=exp(-d*d*58.)*.20; vec3 c=vC*(tube*2.6+halo)+mix(vC,vec3(1.),.55)*core*1.9; c*=run;
    vec2 e=min(vec2(vQ.x,vQ.y),vec2(n-vQ.x,1.-vQ.y)); if(vE.w<.5){ float f=min(e.x,e.y); c+=vC*(smoothstep(.055,.035,f)*smoothstep(.012,.024,f)*1.1); } else c*=.62;
    c*=exp(-L*uFog.x*.45)*mix(1.15,1.,uNight); float h=.25+.75*exp(-max(0.,vW.y-vH)*.3); gl_FragColor=vec4(c,uPass>.5&&uPass<1.5?h*clamp(max(c.r,max(c.g,c.b)),0.,1.):0.); }` }));

SV.levels3d = w => {
  const { tk, track, key, at, Q, ext, spots, lit, lampPos, groundAt, placed, near } = w, W = tk.W, col = C(NEON[tk.key] || '#ff2e88'), GLOW = (c, e) => P(c, .4, 0, e), NE = GLOW(col, .6), city = key === 'salt', ice = key === 'ice';

  /* --- эстакады: балка, опоры, светящаяся кромка --- */
  for (const [a, b] of w.decks) { const bw = W+6.5; let last = -99;
    for (const sd of [1,-1]) { ext([[bw,.05],[bw,-1.15],[bw-1.3,-1.75],[0,-1.75]], CONC, sd, a-7, b+7, 3); ext([[W+4.7,.05],[bw,.05]], CONC, sd, a-7, b+7, 3); ext([[bw+.03,-.42],[bw+.03,-.28]].reverse(), NE, sd, a-4, b+4, 3); ext([[bw+.03,-.42],[bw+.03,-.28]], NE, sd, a-4, b+4, 3); }
    for (let s = a+7; s < b-4; s += 3) { if (s-last < 24) continue; const l = [-1,1].map(u => tk.at(s, u*W*.52)); if (l.some(p => under(p))) continue;   // опора не встаёт на дорогу, которая проходит снизу
      last = s; const o = at(s).prop, c = tk.at(s, 0); for (const p of l) { const g = groundAt(p.x, p.z); if (p.y-1.75-g > .4) o.box(p.x, g-1, p.z, p.a, 1.7, p.y-1.7-g+1, 2.1, CONC, { taper: .92 }); } o.box(c.x, c.y-2.5, c.z, c.a, W*1.7, .85, 2.3, CONC); }
  }
  function under(p) { for (let i = 0; i < tk.N; i++) if (!tk.up[i] && tk.y[i] < p.y-3 && Math.hypot(tk.x[i]-p.x, tk.z[i]-p.z) < W+tk.wx[i]+6.4) return true; return false; }

  /* --- тоннели: свод, полоса света, дуги, порталы --- */
  const vault = [[W+5.7,-.05],[W+5.7,3.4],[W+4.5,5.2],[W*.62,6.35],[0,6.7]], floor = P(ice ? '#c8d4de' : '#6f7276',.8,0,0,.6);
  const wall = ice ? [P('#8ec9ea',.22,.05,.035,.5), P('#a9dcf4',.2,.05,.05,.5)] : city ? [P('#aeb4bb',.32,.05,.0,.12), P('#7c828a',.5,.05,0,.3)] : [P('#8d877c',.85,0,0,1), P('#6d685f',.9,0,0,1)];
  for (const q of tk.tun) {
    for (const sd of [1,-1]) { ext([[W+4.7,.01],[W+5.7,.01]], floor, sd, q.s0, q.s1, 3); ext(vault, (s, i) => wall[i === 0 && city ? 0 : (s/3|0)%5 === 0 ? 1 : i > 2 ? 1 : 0], sd, q.s0, q.s1, 3); ext([[W+5.62,1.45],[W+5.62,1.6]], NE, sd, q.s0+1, q.s1-1, 3); }
    // лампы под сводом и дуги неона
    const warm = ice ? C('#bfe6ff') : city ? C('#e9f1ff') : C('#ffd9a6'), n = Math.max(2, Math.round((q.s1-q.s0)/11)); for (let i = 0; i < n; i++) { const s = lerp(q.s0+4, q.s1-4, i/(n-1)); for (const u of [-1,1]) { const p = tk.at(s, u*W*.5), o = at(s).prop; o.box(p.x, p.y+6.32, p.z, p.a, .5, .10, 3.4, DARK); o.box(p.x, p.y+6.27, p.z, p.a, .34, .05, 3.2, GLOW(warm, .95), { faces: 'fblru' }); }
      const p = tk.at(s, 0); lit.push([3, p.x, p.z, W+9, 12, warm, 1.05, p.a]); lampPos.push({ x: p.x, y: p.y, z: p.z, h: 6.3, c: warm });
      if (i%2 === 0) { const o = at(s).prop, A = [...vault.slice(1).map(v => [v[0]-.06, v[1]-.05]), ...vault.slice(1, -1).reverse().map(v => [-v[0]+.06, v[1]-.05])].map(v => Q(s+1.5, v[0], v[1])); for (let j = 0; j < A.length-1; j++) o.tube(A[j], A[j+1], .07, .07, 5, NE); lit.push([3, p.x, p.z, W+6, 7, col, .30, p.a]); } }
    // портал: стена с проёмом, светящаяся арка и козырёк
    for (const [s, f] of [[q.s0, -1], [q.s1, 1]]) { const o = at(s).prop, X = W+25, m = city ? CONC : ice ? P('#b9d9ea',.35,.05,.02,.7) : P('#8b857a',.9,0,0,1), pt = (d, y) => { const p = tk.at(s, d); return [p.x, tk.at(s, 0).y+y, p.z]; }, p0 = tk.at(s, 0), top = d => { const p = tk.at(s-f*1.5, d), h = Math.max(8.3, w.top(p.x, p.z)-p0.y+.9), a = Math.abs(d); if (a < W+25.1) return h; const q = tk.at(s+f*5, d); return lerp(h, w.top(q.x, q.z)-p0.y+.6, (a-W-25)/15); };   // крылья портала сходят к земле
      const face = (a, b, c, d) => f < 0 ? o.quad(a, b, c, d, m) : o.quad(b, a, d, c, m);
      for (const u of [-1,1]) { const E = [0,.2,.4,.6,.8,1].map(q => lerp(vault[0][0], X, q)).concat(X+5, X+10, X+15); for (let j = 0; j < E.length-1; j++) { const d0 = E[j], d1 = E[j+1], l = u > 0 ? [d1, d0] : [d0, d1], y = u > 0 ? [top(d1), top(d0)] : [top(-d0), top(-d1)]; face(pt(u*l[0], -4), pt(u*l[1], -4), pt(u*l[1], y[1]), pt(u*l[0], y[0])); }
        for (let j = 0; j < vault.length-1; j++) { const [d0, y0] = vault[j], [d1, y1] = vault[j+1]; if (d0 === d1) continue; const a = u > 0 ? [d0, y0, d1, y1] : [d1, y1, d0, y0]; face(pt(u*a[0], a[1]), pt(u*a[2], a[3]), pt(u*a[2], top(u*a[2])), pt(u*a[0], top(u*a[0]))); }
        const v0 = vault[0][0]; face(pt(u*(u > 0 ? v0+.01 : v0-.01), 3.4), pt(u*(u > 0 ? v0-.01 : v0+.01), 3.4), pt(u*(u > 0 ? v0-.01 : v0+.01), top(u*v0)), pt(u*(u > 0 ? v0+.01 : v0-.01), top(u*v0))); }
      const out = f*.22, R = [...vault.map(v => [v[0]+.25, v[1]+.25]), ...vault.slice(0, -1).reverse().map(v => [-v[0]-.25, v[1]+.25])].map(v => { const p = pt(v[0], v[1]); return [p[0]+Math.sin(p0.a)*out, p[1], p[2]+Math.cos(p0.a)*out]; });
      for (let j = 0; j < R.length-1; j++) o.tube(R[j], R[j+1], .13, .13, 6, GLOW(col, .85)); lit.push([3, p0.x+Math.sin(p0.a)*f*5, p0.z+Math.cos(p0.a)*f*5, W+9, 11, col, ice ? .4 : .7, p0.a]); }
    for (let s = q.s0+8; s < q.s1; s += 24) { const p = tk.at(s, 0); placed.push({ x: p.x, z: p.z, a: p.a, w: (W+30)*2, d: 34, R: W+34, nt: 1 }); }
  }

  /* --- неоновые стрелки: щиты по внешнему краю крутого поворота и стрелки на асфальте перед ним --- */
  const g = new K.Geo([['uv2x',2],['aE',4],['aC',3]]), rgb = [col.r, col.g, col.b], quad = (q, n, ph, dir, flat) => { const uv = [[0,0],[n,0],[n,1],[0,1]]; g.quad(...q, [i => uv[i], [ph, dir, n, flat], rgb]); };
  for (const t of tk.sharp) { const out = -t.dir, D = W+5.7; let ph = 0;
    for (let s = t.s0-20; s <= t.s1+3; s += 5.6, ph++) { if (tk.under(s, 2) || w.busy(s)) continue; const p = track.at(s, out*D), e = tk.at(s-34, 0), n = 2, h = 2.1, wd = h*n*.92, y = city ? 1.5 : 1.25; let a = Math.atan2(p.x-e.x, p.z-e.z); a = p.a+clamp(SV.angDiff(a-p.a), -.75, .75); if (near(p.x, p.z, s)[0] < W+3.6) continue;
      const c = Math.cos(a), z = Math.sin(a), B = (u, v, k) => [p.x+u*c+(k||0)*z, p.y+y+v, p.z-u*z+(k||0)*c], o = at(s).prop;
      quad([B(wd/2,0), B(-wd/2,0), B(-wd/2,h), B(wd/2,h)], n, ph, t.dir > 0 ? -1 : 1, 0); const m = B(0, -.14, .10); o.box(m[0], m[1], m[2], a, wd+.3, h+.28, .14, DARK); for (const u of [-1,1]) { const b = B(u*wd*.33, 0, .14); o.box(b[0], p.y-.5, b[2], a, .14, y+.5, .14, STEEL, { faces: 'fblr' }); }
      if (ph%2) { const q = tk.at(s, out*(W+2)); spots.push([3, q.x, q.z, 9, 9, col, 1.15, 0]); } }
    // на дороге: три стрелки поперёк, ближе к повороту горят позже
    for (let i = 0; i < 3; i++) { const s = t.s0-47+i*11; if (tk.isle(s) > .3 || tk.isle(s+5) > .3 || tk.ramps.some(r => tk.gap(r.s0, s) > -6 && tk.gap(r.s0, s) < r.len)) continue; const hw = 4.6, l = 4.2; quad([Q(s,hw,.035), Q(s,-hw,.035), Q(s+l,-hw,.035), Q(s+l,hw,.035)], 2, i*2-6, t.dir > 0 ? -1 : 1, 1); } }
  if (!g.empty) { const m = g.mesh(arrowMat(), 1, 0); m.frustumCulled = false; m.renderOrder = 7; w.g.add(m); }
};
})();
