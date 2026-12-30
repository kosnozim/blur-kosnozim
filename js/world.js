/* Семь ветров — трассы: рельеф, город, порт, горы, фонари, вывески, бонусы */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, K = SV.kit, { clamp, lerp, smooth } = SV, C = K.C, P = K.P;
// ambU/ambH/ambD — рассеянный свет сверху, с горизонта и снизу; fog — [плотность, спад по высоте, свет фонарей в дымке]
const LOOK = {
  salt: { nightfall: 'rain', ambU: [.030,.038,.062], ambH: [.060,.052,.060], ambD: [.022,.019,.020], fogC: [.034,.028,.040], fog: [.0016,.022,.10], moonD: [-.55,.52,.62], moonC: '#a9c2ff', moonI: .4, exp: 1.35, zen: [.006,.011,.026], hor: [.105,.070,.075], cloud: [.050,.042,.055], cover: .40, seed: 1.7, dirt: .12, wet: .565, shoulder: '#17181a', lamp: '#ffb871', lampK: 11, ground: { kind: 'city', g: [3.4,-1,4,9999], c1: '#6a6660', c2: '#777' } },
  light: { nightfall: 'rain', ambU: [.026,.042,.068], ambH: [.042,.054,.066], ambD: [.015,.018,.021], fogC: [.022,.034,.046], fog: [.0021,.020,.11], moonD: [.62,.46,-.55], moonC: '#b4cbff', moonI: 1.05, exp: 1.62, zen: [.006,.013,.028], hor: [.050,.062,.075], cloud: [.036,.044,.056], cover: .36, seed: 4.1, dirt: .5, wet: .555, shoulder: '#1d1b17', lamp: '#ffa650', lampK: 10, ground: { kind: 'grass', g: [2.6,.80,7,9999], c1: '#8f9a72', c2: '#a39b8d' } },
  pass: { nightfall: 'snow', ambU: [.050,.072,.125], ambH: [.052,.066,.098], ambD: [.017,.019,.025], fogC: [.028,.038,.062], fog: [.0023,.012,.10], moonD: [.50,.50,-.70], moonC: '#bcd0ff', moonI: 1.7, exp: 1.5, zen: [.007,.014,.036], hor: [.040,.052,.082], cloud: [.040,.049,.072], cover: .42, seed: 7.7, dirt: .75, wet: .575, shoulder: '#211e1a', lamp: '#ffbf80', lampK: 9.5, ground: { kind: 'grass', g: [2.8,.84,9,58], c1: '#7d8a6a', c2: '#9a948c' } },
};
LOOK.river = { ...LOOK.salt, moonD: [.42,.5,.66], seed: 2.9, cover: .48, lamp: '#ffc38a', hor: [.090,.066,.080] };
LOOK.taiga = { ...LOOK.pass, nightfall: '', moonD: [-.6,.45,.55], seed: 5.3, moonI: 1.3, ground: { kind: 'grass', g: [2.6,.82,8,90], c1: '#6f7d5c', c2: '#8f8a80' } };
LOOK.cliff = { ...LOOK.light, moonD: [.5,.42,.68], seed: 8.8, moonI: 1.2 };
LOOK.forest = { ...LOOK.pass, nightfall: '', ambU: [.030,.045,.060], ambH: [.036,.046,.050], fogC: [.020,.030,.034], fog: [.0030,.018,.12], moonD: [.35,.55,-.75], moonI: 1.1, exp: 1.55, seed: 3.3, cover: .5, lamp: '#ffb46a', ground: { kind: 'grass', g: [2.6,.84,8,9999], c1: '#5f7048', c2: '#8a8478' } };
LOOK.ice = { ...LOOK.pass, ambU: [.045,.065,.110], ambH: [.050,.066,.090], ambD: [.040,.050,.070], fogC: [.034,.046,.070], fog: [.0018,.012,.08], moonD: [-.4,.5,.7], moonC: '#c8dcff', moonI: 1.5, exp: 1.3, seed: 6.1, cover: .32, lamp: '#dfe9ff', lampK: 9, shoulder: '#cfd6de', dirt: .95, wet: .62, polar: 1, ground: { kind: 'salt', g: [3,.80,7,9999], c1: '#e4ecf2', c2: '#7f9fb8' } };
LOOK.gp = { ...LOOK.salt, ambU: [.032,.040,.060], ambH: [.050,.050,.058], fogC: [.030,.032,.042], fog: [.0012,.02,.10], moonD: [.3,.55,.78], moonI: .8, exp: 1.4, seed: 9.4, cover: .3, lamp: '#eef3ff', lampK: 12, shoulder: '#1c1d1f', dirt: .2, ground: { kind: 'grass', g: [2.4,.85,7,9999], c1: '#7f9a5c', c2: '#99938a' } };
const STEEL = P('#8d9296',.38,.9,0,0), DARK = P('#14161a',.5,.6), CONC = P('#ffffff',.8,0,0,1);

/* Время суток и года поверх ночного вида трассы.
   glow — сила фонарей и неона, night — для окон и фар, sun — рисовать солнце вместо луны, wet — порог луж (больше = суше) */
const tint = (h, k) => { const c = C(h); c.r = clamp(c.r*k[0], 0, 1); c.g = clamp(c.g*k[1], 0, 1); c.b = clamp(c.b*k[2], 0, 1); return '#'+c.getHexString(); };
SV.atmos = (base, tm, ss) => {
  const m = base.moonD, n = v => { const l = Math.hypot(...v); return v.map(q => q/l); }, L = { ...base, ground: { ...base.ground }, fog: base.fog.slice(), tm, ss, glow: 1, night: 1, stars: 1, sun: 0, bloom: .85, snow: 0, leafA: [1.5,1.6,1.4], leafB: [2.2,1.9,1.3], precip: '' };
  if (tm === 'day') Object.assign(L, { ambU: [.20,.27,.40], ambH: [.30,.31,.33], ambD: [.075,.068,.06], fogC: [.46,.54,.66], fog: [base.fog[0]*.55, .010, 0], moonD: n([m[0]*.6, .8, m[2]*.6]), moonC: '#fff3e2', moonI: 3.1, exp: 1.0,
    zen: [.10,.24,.60], hor: [.56,.64,.74], cloud: [.80,.82,.86], cover: base.cover+.06, glow: .1, night: .12, stars: 0, sun: 1, bloom: 1.7, wet: 1.4 });
  if (tm === 'dusk') Object.assign(L, { ambU: [.05,.055,.10], ambH: [.20,.12,.10], ambD: [.03,.022,.02], fogC: [.24,.15,.13], fog: [base.fog[0], .016, base.fog[2]*.7], moonD: n([m[0], .11, m[2]]), moonC: '#ffa45e', moonI: 1.9, exp: 1.25,
    zen: [.035,.06,.16], hor: [.95,.42,.20], cloud: [.50,.28,.24], glow: .75, night: .75, stars: .15, sun: 1, bloom: 1.1, wet: .62 });
  if (tm === 'dawn') Object.assign(L, { ambU: [.08,.10,.17], ambH: [.20,.17,.20], ambD: [.04,.035,.04], fogC: [.30,.26,.30], fog: [base.fog[0]*1.8, .03, base.fog[2]*.5], moonD: n([-m[0], .14, -m[2]]), moonC: '#ffcfa8', moonI: 1.5, exp: 1.25,
    zen: [.05,.10,.24], hor: [.80,.55,.50], cloud: [.46,.38,.42], glow: .5, night: .5, stars: .25, sun: 1, bloom: 1.1, wet: .58 });
  const day = tm === 'day';
  if (ss === 'autumn') { Object.assign(L, { leafA: [2.4,1.15,.35], leafB: [1.9,.55,.22], precip: 'rain', wet: Math.min(L.wet, .5), cover: Math.min(.9, L.cover+.16) }); L.fog[0] *= 1.4; L.ground.c1 = tint(L.ground.c1, [1.25,.95,.6]); if (day) { L.zen = [.20,.24,.30]; L.hor = [.48,.50,.52]; L.moonI = 2.0; L.cloud = [.55,.56,.60]; } }
  if (ss === 'winter') { Object.assign(L, { leafA: [2.6,2.7,2.9], leafB: [2.2,2.3,2.5], snow: 1, precip: 'snow', shoulder: '#cfd4da', dirt: .95, wet: Math.max(L.wet, .6) }); L.fog[0] *= 1.3; L.ambD = L.ambD.map(v => v*3); if (day) L.exp = .82; }
  if (ss === 'spring') { Object.assign(L, { leafA: [1.6,1.95,1.2], leafB: [2.4,1.75,1.95] }); L.ground.c1 = tint(L.ground.c1, [.95,1.12,.9]); }
  // летней и весенней ночью в городе и у моря моросит, на перевале идёт снег: мокрая дорога держит отражения
  if (tm === 'night' && !L.precip && base.nightfall) { L.precip = base.nightfall; L.fall = .8; }
  if (base.polar) { L.snow = 1; L.shoulder = '#cfd6de'; L.wet = Math.max(L.wet, .62); L.leafA = [2.6,2.7,2.9]; L.precip = tm === 'day' && ss !== 'winter' ? '' : 'snow'; L.aurora = tm === 'night' ? 1 : tm === 'day' ? 0 : .35; }
  L.fog[2] *= L.glow; return L;
};
// стрелки на поворотах: светодиодные щиты, огонь бежит в сторону поворота
let ledM; SV.ledMat = () => ledM || (ledM = G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD,
  vertexShader: 'attribute vec2 aE; varying vec2 vQ,vE; void main(){ vQ=uv; vE=aE; gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }',
  fragmentShader: `varying vec2 vQ,vE; float chev(vec2 q){ vec2 p=(q-.5)*2.; float d=abs(p.x-.18+abs(p.y)*.9)-.24; return step(d,0.)*step(abs(p.y),.8); }
   void main(){ if(uPass>.5&&uPass<1.5&&vW.y<vH) discard; vec2 q=vQ; if(vE.y<-.5) q.x=1.-q.x; float sh=abs(vE.y)<.5?(q.x>.5?chev(vec2(q.x*2.-1.,q.y)):chev(vec2(1.-q.x*2.,q.y))):chev(q);
    vec2 g=fract(vQ*vec2(16.,11.)); float lt=smoothstep(.48,.18,length(g-.5)); float ph=fract(uT*1.3-vE.x*.13); float run=.35+.65*smoothstep(.55,0.,ph);
    vec3 c=vec3(1.,.48,.06)*lt*(sh*(2.2+5.*run)+.05); float L=length(vW-cameraPosition); c*=exp(-L*uFog.x*.6-uFog.z*L*.03)*mix(.75,1.,uNight);
    float h=.25+.75*exp(-max(0.,vW.y-vH)*.3); gl_FragColor=vec4(c,uPass>.5&&uPass<1.5?h*clamp(max(c.r,max(c.g,c.b)),0.,1.):0.); }` }));
// вода: море у маяка и речки под мостами
SV.waterMat = () => G.shader({ uniforms: { tN: { value: SV.tex.water } }, vertexShader: 'void main(){ gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }', fragmentShader: `uniform sampler2D tN; void main(){ vec3 V=vW-cameraPosition; float L=length(V); V/=L; vec2 p=vW.xz; vec3 a=texture2D(tN,p*.045+uT*vec2(.012,.018)).rgb+texture2D(tN,p*.013-uT*vec2(.006,.004)).rgb+texture2D(tN,p*.15+uT*vec2(-.03,.02)).rgb*.6-1.3; float k=mix(.55,.10,smoothstep(20.,500.,L)); vec3 n=normalize(vec3(a.x*k,1.,a.y*k)); vec3 r=reflect(V,n); r.y=abs(r.y); float f=.02+.98*pow(1.-max(0.,dot(-V,n)),5.); vec3 c=vec3(.0015,.006,.008)+vec3(.006,.03,.04)*(1.-uNight)+svRad(r,.18)*f; float s=max(0.,dot(r,uMoonD)); c+=vec3(.75,.85,1.)*(pow(s,420.)*5.+pow(s,60.)*.28)*f*2.; c+=svStat(p)*.02; gl_FragColor=vec4(svFog(c,vW),1.); }` });

SV.buildWorld = (tk0, tm, ss) => {
  // строим по обычной ширине: на развилках всё, что за краем дороги, само отодвигается вместе с ним
  const track = Object.create(tk0); track.at = (s, d) => { if (Math.abs(d) < tk0.W-.01) return tk0.at(s, d); const k = tk0.arr(tk0.k, s)*Math.sign(d); d += Math.sign(d)*tk0.wide(s); return tk0.at(s, k > .02 && Math.abs(d) > 1/k-1.2 ? Math.sign(d)*Math.max(tk0.W+4.8, 1/k-1.2) : d); };   // внутри крутой дуги полосы не выворачиваются за её центр
  const L = SV.atmos(LOOK[track.key], tm || 'night', ss || 'summer'), key = track.def.kind || track.key, tkey = track.key, g = new T.Group(), rnd = SV.rng(track.L|0), W = track.W, N = track.N, M = K.mats(), S = K.signs, anim = [], spots = [], lampPos = L.lampPos = [], hi = G.tier >= 2, trash = [];
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0,track.x[i]); x1 = Math.max(x1,track.x[i]); z0 = Math.min(z0,track.z[i]); z1 = Math.max(z1,track.z[i]); }
  const cx = (x0+x1)/2, cz = (z0+z1)/2, hz = (z1-z0)/2, near = (x, z) => { let b = 1e18, k = 0; for (let i = 0; i < N; i += 2) { const dx = x-track.x[i], dz = z-track.z[i], q = dx*dx+dz*dz; if (q < b) { b = q; k = i; } } return [Math.sqrt(b)-tk0.wx[k], k]; };
  const idw = (x, z) => { let a = 0, w = 0; for (let i = 0; i < N; i += 4) { const dx = x-track.x[i], dz = z-track.z[i], q = 1/(dx*dx+dz*dz+60); const k = q*q; a += track.yb[i]*k; w += k; } return a/w; };
  // ближайшая дорога на земле и ближайшая на эстакаде: [расстояние, отсчёт, расстояние, отсчёт]
  const scan = (x, z) => { let b = 1e18, k = 0, b2 = 1e18, k2 = -1; for (let i = 0; i < N; i += 2) { const dx = x-track.x[i], dz = z-track.z[i], q = dx*dx+dz*dz; if (track.up[i]) { if (q < b2) { b2 = q; k2 = i; } } else if (q < b) { b = q; k = i; } } return [Math.sqrt(b)-tk0.wx[k], k, k2 < 0 ? 1e9 : Math.sqrt(b2)-tk0.wx[k2], k2]; };
  const decks = []; { let a = -1; for (let i = 0; i <= N; i++) { const u = i < N && track.up[i]; if (u && a < 0) a = i; if (!u && a >= 0) { decks.push([a*track.ds, i*track.ds]); a = -1; } } }
  const tunAt = i => { const s = i*track.ds; return tk0.tun.find(q => s > q.s0-2.5 && s < q.s1+2.5); }, lit = [], city = key === 'salt';

  /* --- высота земли --- */
  const hsh = SV.rng(track.key.length*77+3), PR = Array.from({ length: 1024 }, () => hsh()), vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x-i, h = z-j, u = f*f*(3-2*f), v = h*h*(3-2*h), q = (a, b) => PR[(a*37+b*101)&1023]; return lerp(lerp(q(i,j),q(i+1,j),u), lerp(q(i,j+1),q(i+1,j+1),u), v); };
  const fbm = (x, z, o) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a*vn(x,z); const t = x*.8-z*.6; z = (x*.6+z*.8)*2.03+5.1; x = t*2.03+1.7; a *= .5; } return s; }, ridge = (x, z, o) => { let a = .55, s = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1-Math.abs(vn(x,z)*2-1); n = n*n*w; s += a*n; w = clamp(n*1.8,0,1); const t = x*.8-z*.6; z = (x*.6+z*.8)*2.1+3.3; x = t*2.1+8.1; a *= .5; } return s; };
  const wild = (x, z, d) => { const b = idw(x, z); if (key === 'salt') return b-.2+(fbm(x*.02,z*.02,3)-.5)*1.2*smooth(60,160,d);
    if (key === 'light') { const s = Math.max(smooth(x1-126,x1+24,x+Math.sin(z*.012)*36), smooth(x0-15,x0-150,x+Math.cos(z*.014)*30), smooth(hz+25,hz+155,Math.abs(z-cz+Math.sin(x*.01)*30))); return lerp(b+(fbm(x*.012,z*.012,5)-.42)*34*smooth(W+8,120,d), -16, s)+(ridge(x*.02,z*.02,4)-.4)*12*s*(1-s)*3; }
    if (key === 'forest') return b+(fbm(x*.011,z*.011,5)-.45)*24*smooth(W+8,140,d)+(fbm(x*.05,z*.05,3)-.5)*4*smooth(W+6,40,d);
    if (key === 'circuit') return b-.15+(fbm(x*.01,z*.01,3)-.5)*1.4*smooth(80,200,d)+Math.pow(fbm(x*.004,z*.004,4),2)*60*smooth(300,600,Math.hypot(x-cx,z-cz));
    if (key === 'ice') { const R = Math.hypot(x-cx, z-cz); return b+(fbm(x*.008,z*.008,5)-.42)*28*smooth(W+10,170,d)+(ridge(x*.03,z*.03,3)-.5)*5*smooth(W+8,60,d)+Math.pow(ridge(x*.0028,z*.0028,6),1.2)*240*smooth(260,720,R); }
    const R = Math.hypot(x-cx, z-cz); return b+(ridge(x*.0085+3,z*.0085,6)*62-15)*smooth(W+9,115,d)+(fbm(x*.05,z*.05,3)-.5)*7*smooth(W+7,40,d)+Math.pow(ridge(x*.0026,z*.0026,6),1.15)*285*smooth(210,760,R); };
  // мосты: под настилом земля уходит вниз оврагом поперёк дороги, но не там, где рядом проходит другой участок трассы
  const BR = (track.def.bridges || []).map(([a, b, dep]) => { const s0 = a*track.L, s1 = b*track.L, p = track.at((s0+s1)/2, 0); return { s0, s1, half: (s1-s0)/2, dep, x: p.x, z: p.z, y: p.y, a: p.a, sn: Math.sin(p.a), cs: Math.cos(p.a), wl: 0, wr: 0 }; });
  const inBr = (s, pad) => BR.some(b => { const q = track.gap(b.s0-(pad||0), s); return q >= 0 && q <= b.s1-b.s0+2*(pad||0); });
  for (const b of BR) for (const sg of [1,-1]) { let k = 0; for (; k < 300; k += 6) { const px = b.x+b.cs*k*sg, pz = b.z-b.sn*k*sg, [dd, ii] = near(px, pz); if (dd < W+45 && !inBr(ii*track.ds, 10)) break; } if (sg > 0) b.wl = Math.max(30, k-40); else b.wr = Math.max(30, k-40); }
  const carve = (x, z, d, i) => { let c = 0; for (const b of BR) { const dx = x-b.x, dz = z-b.z, al = dx*b.sn+dz*b.cs, la = dx*b.cs-dz*b.sn; if (Math.abs(al) > b.half+2) continue; const e = la > 0 ? smooth(b.wl, b.wl-50, la) : smooth(b.wr, b.wr-50, -la); if (e <= 0) continue; c = Math.max(c, b.dep*smooth(b.half+2, b.half*.4, Math.abs(al))*e*(inBr(i*track.ds, 8) ? 1 : smooth(W+12, W+55, d))); } return c; };
  const roof = (x, z, d, i, t) => { const u = clamp((i*track.ds-t.s0)/(t.s1-t.s0), 0, 1), n = city ? .4 : 3; return Math.max(lerp(track.yb[i]+t.h*(city ? 1 : .45+.55*Math.sin(Math.PI*u))+(fbm(x*.04,z*.04,3)-.5)*n, wild(x, z, d), smooth(W+26, W+85, d)), track.y[i]+8-Math.max(0, d-W-9)*.5); };   // склон над тоннелем
  const groundAt = (x, z, cut) => { const [d0, i, e, j] = scan(x, z), d = Math.max(0, d0), n = Math.min(d, e), t = tunAt(i); if (t && d < W+70) return cut && d < W+15.5 ? track.y[i]-.55 : roof(x, z, d, i, t);
    const dip = track.yb[i]-track.y[i] > .4, flat = city || key === 'circuit', a = dip ? 13 : flat ? 26 : key === 'ice' ? 12 : 9, b = dip ? 34 : flat ? 90 : key === 'pass' || key === 'forest' ? 46 : 60;
    let h = lerp(track.y[i]-.55, wild(x, z, n), smooth(W+a, W+b, d)); if (e < W+12) h = Math.min(h, track.y[j]-2.4); return h-(BR.length ? carve(x, z, n, e < d ? j : i) : 0); };
  L.moonDv = new T.Vector3(...L.moonD).normalize();
  // сетка: возле трассы частая, дальше редеет
  { const ax = (a, b) => { const st = city && !tk0.tun.length ? 9 : 6.5, o = [], c = (a+b)/2, h = (b-a)/2+110; for (let q = 0; q < h; q += st) o.push(q); let q = h, s = st; while (q < 1500) { o.push(q); s *= 1.22; q += s; } o.push(1700); return [...o.slice(1).reverse().map(v => c-v), ...o.map(v => c+v)]; }, X = ax(x0,x1), Z = ax(z0,z1), nx = X.length, nz = Z.length, pos = new Float32Array(nx*nz*3), idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = (j*nx+i)*3; pos[o] = X[i]; pos[o+2] = Z[j]; pos[o+1] = groundAt(X[i], Z[j], true); if (i < nx-1 && j < nz-1) { const a = j*nx+i; idx.push(a,a+nx,a+1,a+1,a+nx,a+nx+1); } }
    // крыша тоннеля: полоса земли поверх выемки, в которой лежит дорога
    const P3 = Array.from(pos); for (const t of tk0.tun) { const E = W+(city ? 27 : 26), D = [-E,-W-17,-W-8,-W*.5,W*.5,W+8,W+17,E], n = Math.max(2, Math.ceil((t.s1-t.s0)/4)), v0 = P3.length/3; for (let k = 0; k <= n; k++) { const s = lerp(t.s0, t.s1, k/n), i = Math.round(track.wrap(s)/track.ds)%N; D.forEach((d, c) => { const p = track.at(s, d); P3.push(p.x, roof(p.x, p.z, Math.abs(d), i, t)+(c === 0 || c === D.length-1 ? -.7 : .3), p.z); if (k < n && c < D.length-1) { const q = v0+k*D.length+c, m = q+D.length; idx.push(q,q+1,m,q+1,m+1,m); } }); } }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(P3),3)); geo.setIndex(idx); geo.computeVertexNormals(); const mat = K.groundMat(L.ground.kind, L.ground), m = new T.Mesh(geo, mat); trash.push(mat); m.receiveShadow = true; m.castShadow = key === 'pass'; m.frustumCulled = false; m.layers.set(3); g.add(m); }

  /* --- куски вдоль трассы: по ним видеокарта отбрасывает невидимое --- */
  const CH = Math.ceil(track.L/130), ch = Array.from({ length: CH }, () => ({ prop: K.prop(), fac: K.fac(), board: K.board() })), at = s => ch[Math.floor(track.wrap(s)/track.L*CH)%CH], Q = (s, d, y) => { const p = track.at(s, d); return [p.x, p.y+(y||0), p.z]; };
  // профиль, протянутый вдоль дороги: точки [d, y] для левой стороны
  const ext = (prof, mat, side, s0, s1, st) => { for (let s = s0; s < s1-.01; s += st) { const e = Math.min(s1, s+st), G0 = at(s).prop; for (let i = 0; i < prof.length-1; i++) { const a = prof[i], b = prof[i+1], A = Q(s,side*a[0],a[1]), B = Q(e,side*a[0],a[1]), D = Q(s,side*b[0],b[1]), E = Q(e,side*b[0],b[1]), m = typeof mat === 'function' ? mat(s, i) : mat; side > 0 ? G0.quad(A,B,E,D,m) : G0.quad(B,A,D,E,m); } } };
  // ext, но с пропуском эстакад и тоннелей: там нет ни земли у дороги, ни тротуара
  const bare = [...BR.map(b => [b.s0-2, b.s1+2, 1]), ...decks, ...tk0.tun.map(q => [q.s0, q.s1])].sort((p, q) => p[0]-q[0]), land = (s, m) => !tk0.high(s-(m||0)) && !tk0.high(s+(m||0)) && !tk0.under(s, m||0);
  const extL = (prof, mat, side, st, br) => { let a = 0; for (const [p, q, b] of [...bare, [track.L, track.L]]) { if (b && !br) continue; if (p > a) ext(prof, mat, side, a, p, st); a = Math.max(a, q); } };
  // нависает ли над точкой эстакада
  const roofed = (x, z, y) => { for (let i = 0; i < N; i++) if (track.up[i] && track.y[i] > y+3 && Math.hypot(track.x[i]-x, track.z[i]-z) < W+8) return true; return false; };
  const bxAt = (s, d, y, w, h, l, m, o) => { const p = track.at(s, d); at(s).prop.box(p.x, p.y+y, p.z, p.a+((o&&o.r)||0), w, h, l, m, o); return p; };

  /* --- обочина, бордюр, отбойник --- */
  for (const sd of [1,-1]) {
    if (key === 'salt') { extL([[W+4.75,.02],[W+4.78,.16],[W+5,.18],[W+11.6,.18]], (s, i) => i === 2 ? P('#8a857c',.62,0,0,1) : P('#c9c4b8',.6,0,0,1), sd, 2.2); extL([[W+11.6,.18],[W+11.7,-.9]], CONC, sd, 4.4);
      ext([[W+4.42,.02],[W+4.42,.10],[W+4.56,.30],[W+4.62,.84],[W+4.76,.84],[W+4.82,.30],[W+4.96,.10],[W+4.96,.02]], (s, i) => i === 2 && (s/2.2|0)%6 < 1 ? P('#e8b21a',.5,0,0,1) : P('#d6d2c8',.72,0,0,1), sd, 0, track.L, 2.2);
      ext([[W+4.66,1.16],[W+4.62,1.12],[W+4.66,1.08],[W+4.72,1.08],[W+4.76,1.12],[W+4.72,1.16],[W+4.66,1.16]], STEEL, sd, 0, track.L, 2.2); for (let s = 1; s < track.L; s += 2.2*2) bxAt(s, sd*(W+4.69), .84, .06, .28, .06, STEEL, { faces: 'fblr' }); }
    else { const soil = key === 'pass' || key === 'forest' ? P('#39342c',.95,0,0,1) : key === 'circuit' ? P('#4f6a36',.95,0,0,.3) : key === 'ice' ? P('#c8d4de',.7,0,0,.5) : P('#4a463c',.95,0,0,1); extL([[W+4.7,-.005],[W+7,-.10],[W+13,-1.15]], soil, sd, 2.6, 1);
      const w = [[W+4.50,.44],[W+4.42,.47],[W+4.42,.53],[W+4.50,.58],[W+4.50,.63],[W+4.42,.68],[W+4.42,.74],[W+4.50,.77]]; ext(w, STEEL, sd, 0, track.L, 2.6); ext(w.map(p => [p[0]+.012,p[1]]).reverse(), P('#6d7276',.5,.85), sd, 0, track.L, 2.6);
      for (let s = 1; s < track.L; s += 4) { bxAt(s, sd*(W+4.62), -.3, .15, 1.08, .09, STEEL, { faces: 'fblr' }); if ((s/4|0)%2) bxAt(s, sd*(W+4.40), .56, .02, .09, .10, P(sd > 0 ? '#ffd9b0' : '#ff5038',.2,0,.02), { faces: 'lrfb' }); } }
  }
  /* --- фонари --- */
  const lampGap = key === 'pass' || key === 'forest' ? 64 : key === 'salt' ? 34 : key === 'circuit' ? 46 : key === 'ice' ? 56 : 42, nL = Math.round(track.L/lampGap), lc = C(L.lamp), lk = L.lampK;
  for (let i = 0; i < nL; i++) { const s = (i+.5)*track.L/nL, sd = i&1 ? 1 : -1, H = 8.6, d = W+5.5, p = track.at(s, sd*d); if (tk0.under(s, 4) || roofed(p.x, p.z, p.y)) continue; const q = track.at(s, sd*(d-2.9)), m = track.at(s, sd*(d-1.1)), o = at(s).prop; o.box(p.x,p.y-.4,p.z,p.a,.42,.9,.42,CONC,{ taper: .8 }); o.tube([p.x,p.y+.4,p.z],[p.x,p.y+H-.9,p.z],.11,.07,7,DARK); o.tube([p.x,p.y+H-.9,p.z],[m.x,p.y+H-.1,m.z],.07,.055,6,DARK); o.tube([m.x,p.y+H-.1,m.z],[q.x,p.y+H+.08,q.z],.055,.045,6,DARK);
    const cold = key === 'light' && i%3 === 0, c = cold ? C('#cfe2ff') : lc; o.box(q.x,p.y+H,q.z,p.a+Math.PI/2,.34,.10,.92,DARK); o.box(q.x,p.y+H-.03,q.z,p.a+Math.PI/2,.26,.03,.78,P(c,.4,0,.62),{ faces: 'fblru' }); spots.push([0,q.x,q.z,25,25,c,lk*(cold ? .8 : 1),0]); lampPos.push({ x: q.x, y: p.y, z: q.z, h: H, c }); tk0.lamps = lampPos; }

  /* --- знаки: шевроны в поворотах, указатели, ворота старта --- */
  const boardAt = (s, d, y, w, h, key2, em, face, o) => { const p = track.at(s, d), a = p.a+(face||0), c = Math.cos(a), n = Math.sin(a), r = S.board[key2].r, B = (u, v) => [p.x+u*c, p.y+y+v, p.z-u*n], uv = [[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]]; at(s).board.quad(B(w/2,0),B(-w/2,0),B(-w/2,h),B(w/2,h),[i => uv[i],[em]]); if (!o || !o.noback) at(s).prop.box(p.x+Math.sin(a)*.05,p.y+y-.04,p.z+Math.cos(a)*.05,a,w+.08,h+.08,.06,DARK,{ faces: 'flrtu' }); return p; };
  const ledG = new K.Geo([['uv',2],['aE',2]]), led = (s, d, y, w, h, ph, dir, post, real) => { const p = (real ? tk0 : track).at(s, d), c = Math.cos(p.a), n = Math.sin(p.a), B = (u, v) => [p.x+u*c, p.y+y+v, p.z-u*n], uv = [[0,0],[1,0],[1,1],[0,1]]; ledG.quad(B(w/2,0),B(-w/2,0),B(-w/2,h),B(w/2,h),[i => uv[i],[ph,dir]]); at(s).prop.box(p.x+Math.sin(p.a)*.05,p.y+y-.05,p.z+Math.cos(p.a)*.05,p.a,w+.1,h+.1,.06,DARK,{ faces: 'flrtu' }); if (post !== false) bxAt(s, d, 0, .08, y, .08, STEEL, { faces: 'fblr' }); };
  { const K2 = Array.from({ length: N }, (_, j) => (track.k[(j+N-1)%N]+track.k[j]+track.k[(j+1)%N])/3), thr = .0105, runs = []; let j0 = 0; while (j0 < N && Math.abs(K2[j0]) > thr) j0++; let run = null;
    for (let q = 0; q <= N; q++) { const j = (j0+q)%N, on = q < N && Math.abs(K2[j]) > thr; if (on && !run) run = { a: j0+q, sum: 0 }; if (on) run.sum += K2[j]; if (!on && run) { run.b = j0+q; if (run.b-run.a >= 3) runs.push(run); run = null; } }
    for (const r of runs) { const left = r.sum > 0, out = left ? -1 : 1; let ph = 0; for (let s = r.a*track.ds-32; s <= r.b*track.ds+4; s += 9) { if (!inBr(s, 4) && !tk0.under(s, 2) && !tk0.sharp.some(q => tk0.gap(q.s0-26, s) >= 0 && tk0.gap(s, q.s1+8) >= 0)) led(s, out*(W+5.1), 1.15, 1.45, 1.0, ph, left ? -1 : 1); ph++; } } }
  // указатели: ближайшее открытое место, не в тоннеле и не у эстакады
  tk0.signs = [.17,.44,.70].map(f => { for (let q = 0; q < 200; q += 8) for (const s of [f*track.L+q, f*track.L-q]) { const p = track.at(s, 0); if (land(s, 14) && !inBr(s, 8) && !roofed(p.x, p.z, p.y) && Math.abs(tk0.arr(tk0.k, s)) < .012 && !track.def.overs.some(o => Math.abs(tk0.gap(o*track.L, s)) < 24) && Math.abs(tk0.gap(0, s)) > 60) return tk0.wrap(s); } return -1; }).filter(s => s >= 0);
  for (const s of tk0.signs) { for (const u of [-1,1]) { const p = track.at(s, u*(W+5.3)); at(s).prop.tube([p.x,p.y-.2,p.z],[p.x,p.y+7.4,p.z],.16,.13,8,STEEL); } for (const y of [6.2,7.3]) { const a = track.at(s,-W-5.3), b = track.at(s,W+5.3); at(s).prop.tube([a.x,a.y+y,a.z],[b.x,b.y+y,b.z],.08,.08,6,STEEL); } boardAt(s-.2, W*.42, 5.6, 6.2, 2.45, S.board['d_'+tkey] ? 'd_'+tkey : 'd_gen', .10, 0); }
  { const s = .5, o = at(s).prop; for (const u of [-1,1]) { const p = track.at(s, u*(W+5.6)); o.box(p.x,p.y-.3,p.z,p.a,1.1,8.6,1.1,DARK,{ taper: .8 }); o.box(p.x,p.y+.2,p.z,p.a,1.14,.06,1.14,P('#ff4a22',.4,0,.12)); for (let k = 0; k < 7; k++) { const e = track.at(s-.5, u*(W+5.6)); o.box(e.x,e.y+1+k*.95,e.z,e.a,.12,.6,.05,P(k%2 ? '#ff5a2a' : '#ffe2c0',.4,0,.14)); } spots.push([3,p.x,p.z,13,13,C('#ff7a40'),1.6,0]); }
    const a = track.at(s,0); o.box(a.x,a.y+7.5,a.z,a.a,(W+5.6)*2,1.5,.7,DARK); const w = Math.min(15, W*1.35), h = w*S.board.banner.a; boardAt(s-.42, 0, 7.5+(1.5-h)/2-.05, w, h, 'banner', 1.7, 0, { noback: 1 }); spots.push([3,a.x,a.z,15,9,C('#ffe6c8'),1.2,a.a]); }

  /* --- вывески --- */
  const neonG = K.board(), neon = (x, y, z, a, w, i, blink, two) => { const q = S.neon[i%S.neon.length], h = w*q.a, c = Math.cos(a), n = Math.sin(a), B = (u, v) => [x+u*c, y+v, z-u*n], r = q.r, uv = [[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]], e = 4+(blink ? .5 : 0); neonG.quad(B(-w/2,0),B(w/2,0),B(w/2,h),B(-w/2,h),[k => uv[k],[e]]); if (two) neonG.quad(B(w/2,0),B(-w/2,0),B(-w/2,h),B(w/2,h),[k => uv[k],[e]]); return [q.c, h]; };
  const placed = [], fits = (x, z, a, w, d, gap) => { const c = Math.cos(a), n = Math.sin(a); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const px = x+i*w/2*c+j*d/2*n, pz = z-i*w/2*n+j*d/2*c; if (near(px, pz)[0] < W+gap) return false; } const R = Math.hypot(w,d)/2; for (const q of placed) { const dx = q.x-x, dz = q.z-z; if (dx*dx+dz*dz > (q.R+R)**2) continue; for (const [A,B] of [[{x,z,a,w,d},q],[q,{x,z,a,w,d}]]) { const c2 = Math.cos(A.a), n2 = Math.sin(A.a), c1 = Math.cos(B.a), n1 = Math.sin(B.a); for (let i = -1; i <= 1; i += .5) for (let j = -1; j <= 1; j += .5) { const px = B.x+i*B.w/2*c1+j*B.d/2*n1-A.x, pz = B.z-i*B.w/2*n1+j*B.d/2*c1-A.z, u = px*c2-pz*n2, v = px*n2+pz*c2; if (Math.abs(u) < A.w/2+.4 && Math.abs(v) < A.d/2+.4) return false; } } } placed.push({ x, z, a, w, d, R }); return true; };
  const roofStuff = (o, x, y, z, a, w, d, r) => { const c = Math.cos(a), n = Math.sin(a), at2 = (u, v) => [x+u*c+v*n, z-u*n+v*c]; for (let i = 0; i < 2+r()*4; i++) { const [px,pz] = at2((r()-.5)*w*.7,(r()-.5)*d*.7); o.box(px,y,pz,a,1.2+r()*2.4,.9+r()*1.6,1.2+r()*1.8,P('#5d6063',.6,.5)); } if (r() < .4) { const [px,pz] = at2((r()-.5)*w*.4,(r()-.5)*d*.4), h = 4+r()*9; o.tube([px,y,pz],[px,y+h,pz],.09,.03,5,DARK); o.box(px,y+h,pz,0,.22,.22,.22,P('#ff2a18',.4,0,.35)); } };
  // дом у дороги: корпус, цоколь, карниз, балконы, козырьки, вывески
  let signN = 0; const house = (s, sd, w, d, h, st, setback, shop) => { const D = W+setback+d/2, p = track.at(s, sd*D), a = p.a+(sd > 0 ? -Math.PI/2 : Math.PI/2)+Math.PI/2*0; const face = p.a+(sd > 0 ? -Math.PI/2 : Math.PI/2); void a; if (!fits(p.x, p.z, face, w, d, setback-1.2)) return false; const c = at(s), y = groundAt(p.x,p.z), by = Math.min(y, p.y)-.6+(key === 'salt' ? .7 : 0), sd2 = rnd(), H = h, lit = st === 0 ? .30 : .40; K.house(c.fac, p.x, by, p.z, face, w, H, d, st, sd2, lit, shop);
    const cc = Math.cos(face), sn = Math.sin(face), F = (u, v) => [p.x+u*cc+(d/2+v)*sn, p.z-u*sn+(d/2+v)*cc], o = c.prop, tr = st > 1.5 ? P('#8b8272',.7,0,0,1) : P('#54565a',.6,0,0,1); o.box(p.x,by+H,p.z,face,w+.3,.5,d+.3,tr); if (st === 2) { o.box(p.x,by+H-1,p.z,face,w+.5,.28,d+.5,tr); o.box(p.x,by+4.25,p.z,face,w+.24,.22,d+.24,tr); } if (st === 0 && rnd() < .5) { K.house(c.fac, p.x, by+H+.5, p.z, face, w*.66, H*.35, d*.66, 0, sd2+.1, lit, 0); roofStuff(o, p.x, by+H*1.35+.5, p.z, face, w*.6, d*.6, rnd); } else roofStuff(o, p.x, by+H+.5, p.z, face, w, d, rnd);
    if (st === 1 && hi) { const nb = Math.max(1, Math.floor(w/3.1+.5)), bw = w/nb; for (let b = 0; b < nb; b += 3) for (let f = 1; f < (H-5.5)/2.9; f++) { const [px,pz] = F(-w/2+bw*(b+.5), .5); o.box(px,by+4.3+f*2.9-.05,pz,face,bw*.84,.12,1.05,CONC); o.box(px,by+4.3+f*2.9+.05,pz,face,bw*.84,.95,1.05,P(['#6f7a80','#8d5a3c','#6d7d5e'][Math.floor(sd2*3)],.5,.2),{ faces: 'flr' }); } }
    if (shop) { const n = Math.max(1, Math.round(w/8)); for (let k = 0; k < n; k++) { const u = -w/2+w*(k+.5)/n, [px,pz] = F(u,.55), col = ['#7a1f1a','#1d4a4d','#6b4a16','#2a2d4f','#3c4a22'][Math.floor(rnd()*5)]; if (rnd() < .7) o.box(px,by+3.35,pz,face,w/n*.8,.10,1.3,P(col,.7),{}); const b = Q(s, sd*(W+9)); void b; } spots.push([2,...F(0,0),w*.62,12,C('#ffcf96'),1.5,face]); }
    if (S && shop !== 2) { if (rnd() < .82) { const v = signN++, u = (rnd() < .5 ? -1 : 1)*(w/2-1.1), i = v%10, sw = 1.5, hh = sw*S.neon[i].a, [px,pz] = F(u,1.0); if (H > hh+6) { const y2 = by+5.4+rnd()*Math.min(4, H-hh-6), [q] = neon(px,y2,pz,face+Math.PI/2,sw,i,rnd() < .14,true); o.box(px,y2+.05,pz,face,.12,hh-.1,sw*.8,P('#0b0c10',.4,.5)); spots.push([3,...F(u,3),15,15,q,2.3,0]); } }
      if (rnd() < .75) { const i = 10+(signN*7+Math.floor(rnd()*3))%10, sw = Math.min(w*.62, 5+rnd()*4), hh = sw*S.neon[i].a, y2 = by+4.7+(hh < 2.4 ? .3 : 0), [px,pz] = F((rnd()-.5)*w*.2,.16); if (H > hh+6) { const [q] = neon(px,y2,pz,face,sw,i,rnd() < .1); spots.push([2,...F(0,0),sw*1.1,17,q,3.2,face]); } } }
    return p; };

  /* --- трамплины: стальной клин, края в жёлто-чёрную полосу --- */
  const HAZ = [P('#f2b21d',.5,.3), P('#15171a',.5,.3)], PLATE = P('#5a5f66',.42,.75), LIP = P('#ffb030',.4,0,.3);
  for (const r of track.ramps) { const n = 5, o = at(r.s0+r.len/2).prop, dL = r.d+r.w, dR = r.d-r.w, H = q => r.h*q/r.len, e = .55, s1 = r.s0+r.len;
    for (let i = 0; i < n; i++) { const a = r.s0+r.len*i/n, b = r.s0+r.len*(i+1)/n, ha = H(a-r.s0)+.01, hb = H(b-r.s0)+.01;
      for (const [u0, u1, m] of [[dR, dR+e, HAZ[i%2]], [dR+e, dL-e, PLATE], [dL-e, dL, HAZ[(i+1)%2]]]) o.quad(Q(a,u0,ha), Q(b,u0,hb), Q(b,u1,hb), Q(a,u1,ha), m);
      o.quad(Q(a,dR,0), Q(b,dR,0), Q(b,dR,hb), Q(a,dR,ha), PLATE); o.quad(Q(b,dL,0), Q(a,dL,0), Q(a,dL,ha), Q(b,dL,hb), PLATE); }
    o.quad(Q(s1,dR,0), Q(s1,dL,0), Q(s1,dL,r.h+.01), Q(s1,dR,r.h+.01), DARK); o.quad(Q(s1-.14,dR,r.h+.02), Q(s1,dR,r.h+.02), Q(s1,dL,r.h+.02), Q(s1-.14,dL,r.h+.02), LIP);
    const p = track.at(s1, r.d); spots.push([3,p.x,p.z,r.w+2,4,C('#ffb060'),.9,p.a]); }

  /* --- развилки: остров с бордюром, отбойником, фонарями и стрелкой на носу --- */
  for (const q of track.splits) if (q.w < 2) { const o = at((q.s0+q.s1)/2).prop, top = key === 'salt' ? P('#77746c',.85,0,0,1) : P('#3d4a2c',.95,0,0,.4), RED = P('#c8301e',.6), WH = P('#e6e2da',.6), CB = .22, JP = [[.42,0],[.30,.28],[.17,.82]];
    for (let s = q.s0; s < q.s1-.01; s += 2) { const e = Math.min(q.s1, s+2), ma = track.isle(s), mb = track.isle(e); if (ma < .02 && mb < .02) continue; const cm = (s/2|0)%2 ? RED : WH;
      o.quad(Q(s,-ma,CB), Q(e,-mb,CB), Q(e,mb,CB), Q(s,ma,CB), top); o.quad(Q(s,-ma,0), Q(e,-mb,0), Q(e,-mb,CB), Q(s,-ma,CB), cm); o.quad(Q(e,mb,0), Q(s,ma,0), Q(s,ma,CB), Q(e,mb,CB), cm);
      const fa = clamp((ma-.85)/.5, 0, 1), fb = clamp((mb-.85)/.5, 0, 1); if (fa < .01 && fb < .01) continue;
      for (let i = 0; i < JP.length-1; i++) { const A = JP[i], B2 = JP[i+1]; o.quad(Q(e,A[0]*fb,CB+A[1]*fb), Q(s,A[0]*fa,CB+A[1]*fa), Q(s,B2[0]*fa,CB+B2[1]*fa), Q(e,B2[0]*fb,CB+B2[1]*fb), CONC); o.quad(Q(s,-A[0]*fa,CB+A[1]*fa), Q(e,-A[0]*fb,CB+A[1]*fb), Q(e,-B2[0]*fb,CB+B2[1]*fb), Q(s,-B2[0]*fa,CB+B2[1]*fa), CONC); }
      const t = JP[2]; o.quad(Q(s,-t[0]*fa,CB+t[1]*fa), Q(e,-t[0]*fb,CB+t[1]*fb), Q(e,t[0]*fb,CB+t[1]*fb), Q(s,t[0]*fa,CB+t[1]*fa), CONC); }
    led(q.s0+15, 0, 1.0, 1.7, .95, 0, 0);
    for (let s = q.s0+34; s < q.s1-20; s += 36) { const p = track.at(s, 0), H = 8.6; o.tube([p.x,p.y+CB,p.z],[p.x,p.y+H,p.z],.12,.08,7,DARK); for (const u of [-1,1]) { const m = track.at(s, u*2.6); o.tube([p.x,p.y+H,p.z],[m.x,p.y+H+.1,m.z],.06,.05,6,DARK); o.box(m.x,p.y+H,m.z,p.a+Math.PI/2,.34,.10,.92,DARK); o.box(m.x,p.y+H-.03,m.z,p.a+Math.PI/2,.26,.03,.78,P(lc,.4,0,.62),{ faces: 'fblru' }); spots.push([0,m.x,m.z,22,22,lc,lk,0]); lampPos.push({ x: m.x, y: m.y, z: m.z, h: H, c: lc }); } } }

  /* --- мосты: настил, опоры до дна оврага, арки с подвесами, вода в русле --- */
  for (const b of BR) { const steel = P(key === 'light' ? '#d9d6cf' : key === 'salt' ? '#2f5d7a' : '#8a3a24', .45, .65), bw = key === 'salt' ? W+11.8 : W+5.3, AH = key === 'salt' ? 8 : 10, sA = b.s0+2, sB = b.s1-2;
    for (const sd of [1,-1]) ext([[bw,.2],[bw,-1.3],[bw-1,-1.7],[0,-1.7]], CONC, sd, b.s0-6, b.s1+6, 3);
    for (let s = b.s0+9; s < b.s1-5; s += 21) for (const u of [-1,1]) { const p = track.at(s, u*W*.55), gy = groundAt(p.x, p.z); if (p.y-1.7-gy < 1.2) continue; at(s).prop.box(p.x, gy-1, p.z, p.a, 1.7, p.y-.7-gy, 2.3, CONC, { taper: .9 }); }
    for (const u of [-1,1]) { const d = u*(bw+.3); let prev = null; for (let k = 0; k <= 16; k++) { const s = lerp(sA, sB, k/16), p = track.at(s, d), y = p.y+.6+Math.sin(Math.PI*k/16)*AH, cur = [p.x, y, p.z]; if (prev) at(s).prop.tube(prev, cur, .3, .3, 6, steel); if (k > 0 && k < 16 && k%2 === 0) at(s).prop.tube([p.x, p.y+.6, p.z], cur, .05, .05, 4, steel); if (k === 5 || k === 8 || k === 11) at(s).prop.box(p.x, y-.62, p.z, p.a, .32, .18, .32, P('#fff1d6',.4,0,.8)); prev = cur; } }
    for (let k = 4; k <= 12; k += 2) { const s = lerp(sA, sB, k/16), A = track.at(s, bw+.3), Bq = track.at(s, -bw-.3), y = A.y+.6+Math.sin(Math.PI*k/16)*AH; at(s).prop.tube([A.x,y,A.z],[Bq.x,y,Bq.z], .14, .14, 5, steel); }
    spots.push([3, b.x, b.z, bw+6, b.half+6, C('#ffdcae'), 1.1, b.a]);
    const off = (b.wl-b.wr)/2, len = b.wl+b.wr+40;
    if (key !== 'light') { const wm = SV.waterMat(), m = new T.Mesh(new T.PlaneGeometry(len, (b.s1-b.s0)*.8).rotateX(-Math.PI/2), wm); m.position.set(b.x+b.cs*off, b.y-.55-b.dep*.8, b.z-b.sn*off); m.rotation.y = b.a; m.layers.set(3); m.frustumCulled = false; g.add(m); trash.push(wm); }
    placed.push({ x: b.x+b.cs*off, z: b.z-b.sn*off, a: b.a, w: len+20, d: b.s1-b.s0+40, R: Math.hypot(len+20, b.s1-b.s0+40)/2, nt: 1 }); }

  /* --- путепроводы над трассой --- */
  for (const f of track.def.overs || []) { const s = f*track.L, p = track.at(s, 0), Hc = 7.6, span = W+(key === 'salt' ? 16 : 13), o = at(s).prop, fx = Math.sin(p.a), fz = Math.cos(p.a), lx = Math.cos(p.a), lz = -Math.sin(p.a);
    o.box(p.x, p.y+Hc, p.z, p.a, span*2+2, 1.2, 9, CONC); for (const u of [-1,1]) o.box(p.x+fx*4.3*u, p.y+Hc+1.2, p.z+fz*4.3*u, p.a, span*2+2, .9, .3, CONC);
    for (const u of [-1,1]) for (const v of [W+7.6, span]) { const q = track.at(s, u*v), g0 = Math.min(groundAt(q.x, q.z), q.y); o.box(q.x, g0-1, q.z, p.a, 1.3, p.y+Hc-g0+1, 6.4, CONC, { taper: .95 }); }
    for (const u of [-.5,0,.5]) o.box(p.x+lx*u*W, p.y+Hc-.05, p.z+lz*u*W, p.a, 1.6, .05, .5, P('#fff1d6',.4,0,.7), { faces: 'u' });
    spots.push([3, p.x, p.z, W+6, 10, C('#ffd2a0'), 1.2, p.a]); boardAt(s-4.56, 0, Hc+.12, 9, 9*S.board.banner.a, 'banner', 1.2, 0, { noback: 1 });
    placed.push({ x: p.x, z: p.z, a: p.a, w: span*2+10, d: 14, R: span+8, nt: 1 }); }

  /* --- деревья --- */
  const trees = { leaf: [], pine: [] }, plant = (kind, x, z, s, y) => trees[kind].push([x, (y == null ? groundAt(x,z) : y)-.1, z, s, rnd()*6.28]);
  const scatter = (n, dmin, dmax, f) => { let c = 0; for (let k = 0; k < n*8 && c < n; k++) { const x = lerp(x0-dmax,x1+dmax,rnd()), z = lerp(z0-dmax,z1+dmax,rnd()), [d, ni] = near(x,z); if (d < W+dmin || d > dmax) continue; if (placed.some(q => !q.nt && (q.x-x)**2+(q.z-z)**2 < (q.R+1.5)**2)) continue; if (BR.length && carve(x, z, d, ni) > 1.5) continue; const y = groundAt(x,z); if (f(x,y,z,d) !== false) c++; } };
  const far = K.fac(), farB = (x, z, w, h, d, st, lit) => K.house(far, x, groundAt(x,z)-2, z, rnd()*6.28, w, h, d, st, rnd(), lit, 0), decor = K.prop();
  const lights = [], lightP = (x, y, z, c, k) => lights.push([x,y,z,c,k]);
  // место для крупной постройки у доли f: в D метрах от края и не ближе m к любой дороге
  const away = (f, D, m) => { for (let q = 0; q < track.L/2; q += 12) for (const u of [q, -q]) for (const sd of [-1,1]) { const p = track.at(f*track.L+u, sd*(W+D)); if (near(p.x, p.z)[0] > W+m && groundAt(p.x, p.z) > -2) return p; } return null; };
  SV.course3d({ track, key, at, Q, led, spots, plant, L, lampPos });
  SV.levels3d({ tk: tk0, track, key, at, Q, ext, spots, lit, lampPos, groundAt, placed, decks, g, L, busy: s => inBr(s, 4), near: (x, z, s) => { let b = 1e18, k = 0; for (let i = 0; i < N; i += 2) { if (s != null && Math.abs(tk0.gap(s, i*track.ds)) < 40) continue; const dx = x-track.x[i], dz = z-track.z[i], q = dx*dx+dz*dz; if (q < b) { b = q; k = i; } } return [Math.sqrt(b)-tk0.wx[k], k]; }, top: (x, z) => groundAt(x, z) });

  if (key === 'salt') {
    for (const sd of [1,-1]) { let s = 6; while (s < track.L-14) { const w = 15+rnd()*17, d = 13+rnd()*9, r = rnd(), st = r < .30 ? 0 : r < .62 ? 1 : 2, h = st === 0 ? 26+rnd()*34 : st === 1 ? 16+rnd()*20 : 12+rnd()*11; const ok = house(s+w/2, sd, w, d, h, st, 12.4+rnd()*1.5, 1); s += ok ? w+(rnd() < .22 ? 9 : 1.2+rnd()*2) : 7; } }
    for (const sd of [1,-1]) for (let s = 12; s < track.L; s += 17) if (rnd() < .82 && land(s, 4)) { const p = track.at(s, sd*(W+9.6)); if (near(p.x,p.z)[0] > W+8) { plant('leaf', p.x, p.z, .85+rnd()*.4, p.y+.2); bxAt(s, sd*(W+9.6), .17, 1.5, .10, 1.5, P('#2a241d',.95,0,0,.6)); } }
    for (let k = 0; k < 90; k++) { const s = rnd()*track.L, sd = rnd() < .5 ? 1 : -1, D = W+48+rnd()*40, p = track.at(s, sd*D), w = 20+rnd()*18, d = 18+rnd()*14, a = p.a+Math.PI/2; if (!fits(p.x,p.z,a,w,d,26)) continue; const st = rnd() < .55 ? 0 : 1, h = 26+rnd()*58; K.house(far, p.x, groundAt(p.x,p.z)-1, p.z, a, w, h, d, st, rnd(), .30, 0); if (rnd() < .3 && S) { const i = 10+Math.floor(rnd()*10), sw = 13+rnd()*8, b = Math.atan2(track.x[p.i]-p.x, track.z[p.i]-p.z); neon(p.x, groundAt(p.x,p.z)+h, p.z, b, sw, i, false, true); } }
    for (let k = 0; k < 230; k++) { const a = rnd()*6.283, R = 420+Math.pow(rnd(),.7)*620, x = cx+Math.cos(a)*R, z = cz+Math.sin(a)*R; if (near(x,z)[0] < 130) continue; farB(x, z, 22+rnd()*30, 24+Math.pow(rnd(),2.2)*150, 22+rnd()*24, rnd() < .6 ? 0 : 1, .34); }
    // рекламные щиты над крышами и вдоль улицы
    ['ad0','ad1','ad2','ad3','ad1','ad0'].forEach((q, i) => { const s = track.L*(.06+i*.158), sd = i&1 ? 1 : -1, w = 9, h = w*S.board[q].a; if (!land(s, 6)) return; boardAt(s, sd*(W+8.4), 3.6, w, h, q, 1.15, sd*.22); bxAt(s, sd*(W+8.4), -.2, .35, 4, .35, DARK); const p = track.at(s-4, sd*(W+7)); spots.push([3,p.x,p.z,13,13,C('#dfe9f2'),1.5,0]); });
    if (hi) for (let s = 20; s < track.L; s += 11) if (rnd() < .5 && land(s, 5)) { const sd = rnd() < .5 ? 1 : -1; bxAt(s, sd*(W+6.4), .18, .5, .85, .5, P('#2c3034',.5,.5)); if (rnd() < .5) { bxAt(s+2.6, sd*(W+7.4), .55, .5, .07, 1.9, P('#6b4a2c',.55)); bxAt(s+2.6, sd*(W+7.65), .62, .06, .5, 1.9, P('#6b4a2c',.55)); bxAt(s+1.9, sd*(W+7.4), .18, .4, .38, .08, DARK); bxAt(s+3.3, sd*(W+7.4), .18, .4, .38, .08, DARK); } }
  }
  if (key === 'light') {
    for (const [f, sd, n] of [[.02,1,5],[.20,1,4],[.52,-1,5],[.62,1,5],[.86,-1,4],[.93,1,4]]) { let s = f*track.L; for (let i = 0; i < n; i++) { const w = 11+rnd()*9; if (house(s+w/2, sd, w, 9+rnd()*5, 8+rnd()*8, 2, 9.5+rnd()*3, rnd() < .6 ? 1 : 0)) s += w+2+rnd()*7; else s += 6; } }
    // контейнерный двор и краны
    for (const f of [.455,.50,.57]) for (const sd of [1,-1]) for (let i = 0; i < 7; i++) { const s = f*track.L+i*13.2, p = track.at(s, sd*(W+12)), a = p.a; if (groundAt(p.x,p.z) < 1.5 || !fits(p.x,p.z,a,2.44,12.2,8)) continue; const n = 1+Math.floor(rnd()*4); for (let k = 0; k < n; k++) K.house(at(s).fac, p.x+(rnd()-.5)*.1, Math.min(p.y,groundAt(p.x,p.z))-.15+k*2.6, p.z+(rnd()-.5)*.1, a+(rnd()-.5)*.012, 2.44, 2.59, 12.19, 3, rnd(), 0, 0); }
    for (const f of [.47,.555]) { const p = away(f, 58, 24); if (!p) continue; const y = Math.max(0, groundAt(p.x,p.z)), a = p.a, o = decor, R = P('#b8442a',.5,.4), q = (u, v, w) => [p.x+u*Math.cos(a)+v*Math.sin(a), y+w, p.z-u*Math.sin(a)+v*Math.cos(a)]; for (const u of [-9,9]) for (const v of [-7,7]) o.tube(q(u,v,0),q(u*.8,v,34),.7,.6,6,R); for (const v of [-7,7]) { o.tube(q(-9,v,14),q(9,v,14),.5,.5,6,R); o.tube(q(-34,v*.4,34),q(40,v*.4,34),.6,.6,6,R); } o.tube(q(0,0,34),q(0,0,48),.6,.4,6,R); o.tube(q(0,0,48),q(38,0,35),.14,.14,5,R); o.tube(q(0,0,48),q(-32,0,35),.14,.14,5,R); o.box(...q(4,0,31),a,4,3,5,P('#d8d2c4',.5)); for (const u of [-30,-10,14,36]) { o.box(...q(u,3,33.2),a,.7,.3,.7,P('#e6f0ff',.4,0,.8)); lightP(...q(u,3,33), C('#dbe8ff'), 2.2); } o.box(...q(0,0,48),a,.5,.5,.5,P('#ff2a18',.4,0,.4)); spots.push([3,p.x,p.z,46,46,C('#cfe0ff'),1.6,0]); }
    // маяк на мысу
    { const p = away(.245, 30, 14) || track.at(.245*track.L, -(W+60)), y = groundAt(p.x,p.z)-1, o = decor; for (let i = 0; i < 6; i++) o.tube([p.x,y+i*4,p.z],[p.x,y+(i+1)*4,p.z],3.3-i*.24,3.06-i*.24,20,P(i%2 ? '#a8301c' : '#e6e1d4',.55,0,0,.35)); o.tube([p.x,y+24,p.z],[p.x,y+24.5,p.z],2.7,2.7,20,DARK,true); o.tube([p.x,y+24.5,p.z],[p.x,y+27,p.z],1.25,1.25,12,P('#fff0c8',.3,0,.9)); o.tube([p.x,y+27,p.z],[p.x,y+28.6,p.z],1.7,.1,14,P('#7a1f14',.5,.3)); for (let k = 0; k < 14; k++) { const a = k/14*6.283; o.tube([p.x+Math.cos(a)*2.55,y+24.5,p.z+Math.sin(a)*2.55],[p.x+Math.cos(a)*2.55,y+25.6,p.z+Math.sin(a)*2.55],.04,.04,4,DARK); }
      const bg = new T.CylinderGeometry(9, .7, 150, 20, 1, true); bg.translate(0,75,0); bg.rotateX(Math.PI/2); const bm = G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD, vertexShader: 'varying vec3 vO,vNv; void main(){ vO=position; vNv=normalize(normalMatrix*normal); gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }', fragmentShader: 'varying vec3 vO,vNv; void main(){ vec3 V=normalize((viewMatrix*vec4(vW-cameraPosition,0.)).xyz); float e=pow(abs(dot(normalize(vNv),V)),1.6); float k=(1.-vO.z/150.); gl_FragColor=vec4(vec3(1.,.9,.68)*k*k*e*.34*(.8+.4*svN(vW.xz*.05+uT*.2))*uNight,0.); }' }), beam = new T.Group(); for (const r of [0,Math.PI]) { const m = new T.Mesh(bg, bm); m.rotation.y = r; m.layers.set(2); m.frustumCulled = false; m.renderOrder = 6; beam.add(m); } beam.position.set(p.x,y+25.7,p.z); g.add(beam); trash.push(bm); spots.push([3,p.x,p.z,30,30,C('#ffe9bd'),1.4,0]);
      anim.push(t => { beam.rotation.y = t*.55; for (const r of [0,Math.PI]) G.dyn.add(1, p.x, p.z, 26, 170, C('#ffe6b0'), 1.1, t*.55+r); }); }
    scatter(hi ? 650 : 380, 12, 150, (x,y,z) => y > 2.5 ? plant('pine', x, z, .8+rnd()*.7, y) : false); scatter(60, 9, 60, (x,y,z) => y > 2 ? plant('leaf', x, z, .6+rnd()*.5, y) : false);
    for (let i = 0; i < 150; i++) { const a = rnd()*6.283, R = 900+rnd()*500; lightP(cx+Math.cos(a)*R, 1.5+rnd()*rnd()*26, cz+Math.sin(a)*R, C(rnd() < .7 ? '#ffb869' : '#cfe2ff'), 1.2+rnd()*2); }
    // суда на рейде
    for (let i = 0; i < 5; i++) { const a = -.6+i*1.35, R = 420+rnd()*160, x = cx+Math.cos(a)*R, z = cz+Math.sin(a)*R, r = rnd()*6.28; if (groundAt(x,z) > -3) continue; const l = 50+rnd()*50; decor.box(x,-1,z,r,11,8,l,P('#232a33',.5,.3)); decor.box(x-Math.sin(r)*l*.36,7,z-Math.cos(r)*l*.36,r,9,10,9,P('#c9c6bd',.5)); for (let k = 0; k < 7; k++) lightP(x+Math.sin(r)*l*(k/7-.45), 11+(k === 0 ? 9 : 0), z+Math.cos(r)*l*(k/7-.45), C('#ffdfae'), 2.4); }
    { const wm = SV.waterMat(), m = new T.Mesh(new T.PlaneGeometry(3400,3400).rotateX(-Math.PI/2), wm); m.position.set(cx,0,cz); m.layers.set(3); m.frustumCulled = false; g.add(m); trash.push(wm); }
  }
  const rocks = (n, col) => { for (let i = 0; i < n; i++) { const s = rnd()*track.L, sd = rnd() < .5 ? 1 : -1, d = W+7.5+rnd()*9, p = track.at(s, sd*d); if (near(p.x,p.z)[0] < W+6.5) continue; const r = .5+rnd()*1.5, q = at(s).prop, y = groundAt(p.x,p.z), RK = P(col,.85,0,0,.9), ph = rnd()*9, pt = (u, v) => { const k = 1+.35*(vn(Math.cos(u)*2+ph, Math.sin(u)*2+v*3)-.5)*2; return [p.x+Math.cos(u)*Math.cos(v)*r*k*1.2, y+Math.sin(v)*r*k*.85, p.z+Math.sin(u)*Math.cos(v)*r*k]; }, nn = (u, v) => [Math.cos(u)*Math.cos(v), Math.sin(v), Math.sin(u)*Math.cos(v)]; for (let a = 0; a < 8; a++) for (let b = -1; b < 3; b++) { const u0 = a/8*6.283, u1 = (a+1)/8*6.283, v0 = b*.5236, v1 = (b+1)*.5236; q.quad(pt(u1,v0),pt(u0,v0),pt(u0,v1),pt(u1,v1),RK,[nn(u1,v0),nn(u0,v0),nn(u0,v1),nn(u1,v1)]); } } };
  if (key === 'forest') {
    // густой смешанный лес вплотную к дороге, избушки, валуны и светлячки
    for (const [f, sd, n] of [[.04,-1,2],[.41,1,2],[.70,-1,3]]) { let s = f*track.L; for (let i = 0; i < n; i++) { const w = 8+rnd()*5; house(s+w/2, sd, w, 7+rnd()*3, 5.5+rnd()*2.5, 2, 9+rnd()*4, i === 0 ? 1 : 0); s += w+6+rnd()*10; } }
    scatter(hi ? 2300 : 1250, 7.2, 210, (x,y,z,d) => { if (fbm(x*.03,z*.03,3) < .30-.08*(d < 30)) return false; plant(rnd() < .55 ? 'pine' : 'leaf', x, z, (d < 25 ? .85 : .95)+rnd()*1.05, y); });
    rocks(70, '#7a776e');
    for (let i = 0; i < (hi ? 260 : 140); i++) { const s = rnd()*track.L, sd = rnd() < .5 ? 1 : -1, p = track.at(s, sd*(W+8+rnd()*30)); lightP(p.x, groundAt(p.x,p.z)+.6+rnd()*2.4, p.z, C(rnd() < .8 ? '#d6ff7a' : '#ffe9a0'), .35+rnd()*.5); }
  }
  if (key === 'ice') {
    // ледяные глыбы, полярная станция с мачтой, флажки вдоль трассы
    const ICE = P('#a9d6ec',.12,0,0,.15), ICE2 = P('#d8eef8',.35,0,0,.2);
    for (let i = 0; i < (hi ? 170 : 100); i++) { const s = rnd()*track.L, sd = rnd() < .5 ? 1 : -1, D = W+10+Math.pow(rnd(),.7)*70, p = track.at(s, sd*D); if (near(p.x,p.z)[0] < W+8) continue; const y = groundAt(p.x,p.z), h = 3+Math.pow(rnd(),1.6)*16, w = 2.5+rnd()*7; decor.box(p.x, y-1.5, p.z, rnd()*6.28, w, h+1.5, 2+rnd()*6, rnd() < .6 ? ICE : ICE2, { taper: .35+rnd()*.5 }); }
    { const s = .3*track.L, sd = 1; let q = s; for (let i = 0; i < 5; i++) { const p = track.at(q, sd*(W+16+(i%2)*7)); if (fits(p.x, p.z, p.a, 2.44, 12.2, 10)) { const y = groundAt(p.x,p.z); for (let k = 0; k < 1+(i%2); k++) K.house(at(q).fac, p.x, y-.2+k*2.6, p.z, p.a, 2.44, 2.59, 12.19, 3, i*.17+.05, 0, 0); } q += 14; }
      const p = away(.31, 34, 12) || track.at(s+30, W+34), y = groundAt(p.x,p.z); decor.tube([p.x,y-1,p.z],[p.x,y+34,p.z],.45,.1,6,P('#c8341f',.5,.3)); for (const k of [12,23,34]) { decor.box(p.x,y+k,p.z,0,.6,.45,.6,P('#ff2a18',.4,0,.6)); lightP(p.x,y+k,p.z,C('#ff3a20'),3); } spots.push([3,p.x,p.z,30,30,C('#ffd9b0'),1.2,0]); }
    for (let s = 6; s < track.L; s += 23) for (const sd of [1,-1]) { const p = track.at(s, sd*(W+6.2)); at(s).prop.tube([p.x,p.y-.2,p.z],[p.x,p.y+1.9,p.z],.03,.03,4,DARK); at(s).prop.box(p.x+Math.sin(p.a)*.3,p.y+1.55,p.z+Math.cos(p.a)*.3,p.a+Math.PI/2,.02,.34,.55,P((s/23|0)%2 ? '#e8432e' : '#f2b21d',.6,0,.04)); }
  }
  if (key === 'circuit') {
    // боксы вдоль стартовой прямой, трибуны, мачты с прожекторами, шины на виражах
    { let s = .015*track.L; while (s < .125*track.L) { const w = 16; house(s+w/2, -1, w, 13, 9, 0, 9.5, 1); s += w+.6; } }
    const CROWD = ['#7a2a24','#2a3f6a','#c8b048','#e6e2da','#3a6a3c','#5a3a6a','#c86a2a'], stand = (s0, len, sd) => { for (let s = s0; s < s0+len; s += 12) { if (!land(s+6, 9)) continue; const p = track.at(s+6, sd*(W+14)); if (!fits(p.x, p.z, p.a, 12, 14, 7)) continue; for (let k = 0; k < 7; k++) { bxAt(s+6, sd*(W+8.5+k*1.5), k*.95, 1.5, .95, 12, P(CROWD[(k*3+(s/12|0))%CROWD.length],.92)); }
      bxAt(s+6, sd*(W+19.5), 0, 1, 9.5, 12, CONC); bxAt(s+6, sd*(W+13.5), 9.5, 13, .3, 12.2, P('#d8d8d8',.4,.5)); spots.push([2, ...(() => { const q = track.at(s+6, sd*(W+9)); return [q.x, q.z]; })(), 12, 14, C('#fff1d8'), 1.2, p.a+(sd > 0 ? -Math.PI/2 : Math.PI/2)]); } };
    stand(.88*track.L, .1*track.L, 1); stand(.015*track.L, .1*track.L, 1); stand(.268*track.L, .05*track.L, -1); stand(.66*track.L, .06*track.L, 1);
    for (let s = 20; s < track.L; s += 85) { const sd = (s/85|0)%2 ? 1 : -1, p = track.at(s, sd*(W+15)); if (near(p.x,p.z)[0] < W+13) continue; const y = groundAt(p.x,p.z), H = 24, o = at(s).prop; o.tube([p.x,y-1,p.z],[p.x,y+H,p.z],.35,.2,7,STEEL); o.box(p.x,y+H,p.z,p.a,4,1.6,.4,DARK); for (const u of [-1.4,0,1.4]) o.box(p.x+Math.cos(p.a)*u,y+H+.2,p.z-Math.sin(p.a)*u,p.a,.9,.9,.12,P('#f4f8ff',.3,0,.9),{ faces: 'fb' }); const q = track.at(s, -sd*4); spots.push([0,q.x,q.z,38,38,C('#eef3ff'),L.lampK*1.1,0]); }
    for (let i = 0; i < N; i += 2) if (Math.abs(track.k[i]) > .02) { const out = track.k[i] > 0 ? -1 : 1, s = i*track.ds; for (let k = 0; k < 2; k++) { const p = track.at(s, out*(W+5.4+k*.62)); at(s).prop.tube([p.x,p.y-.1,p.z],[p.x,p.y+.55,p.z],.34,.34,8,P(k ? '#e8e4dc' : '#1a1a1c',.85)); } }
    scatter(hi ? 220 : 120, 40, 260, (x,y,z) => plant('leaf', x, z, .9+rnd()*.6, y));
  }
  if (key === 'pass') {
    for (const [f, sd, n] of [[.03,1,3],[.33,-1,3],[.60,1,3],[.94,-1,4]]) { let s = f*track.L; for (let i = 0; i < n; i++) { const w = 9+rnd()*6; house(s+w/2, sd, w, 8+rnd()*4, 6.5+rnd()*4, 2, 9+rnd()*3, i === 0 ? 1 : 0); s += w+4+rnd()*8; } }
    scatter(hi ? 1500 : 800, 8.5, 230, (x,y,z,d) => { const e = groundAt(x+2,z)-groundAt(x-2,z), f = groundAt(x,z+2)-groundAt(x,z-2); if (Math.hypot(e,f)/4 > .85 || fbm(x*.02,z*.02,3) < .40-.10*(d < 40)) return false; plant('pine', x, z, .9+rnd()*1.0, y); });
    // валуны у дороги
    const o = decor; void o; for (let i = 0; i < 90; i++) { const s = rnd()*track.L, sd = rnd() < .5 ? 1 : -1, d = W+7.5+rnd()*9, p = track.at(s, sd*d); if (near(p.x,p.z)[0] < W+6.5) continue; const r = .5+rnd()*1.5, q = at(s).prop, y = groundAt(p.x,p.z), RK = P('#8a857c',.85,0,0,.9), ph = rnd()*9, pt = (u, v) => { const n = 1+.35*(vn(Math.cos(u)*2+ph, Math.sin(u)*2+v*3)-.5)*2; return [p.x+Math.cos(u)*Math.cos(v)*r*n*1.2, y+Math.sin(v)*r*n*.85, p.z+Math.sin(u)*Math.cos(v)*r*n]; }; for (let a = 0; a < 8; a++) for (let b = -1; b < 3; b++) { const u0 = a/8*6.283, u1 = (a+1)/8*6.283, v0 = b*.5236, v1 = (b+1)*.5236, nn = (u, v) => [Math.cos(u)*Math.cos(v), Math.sin(v), Math.sin(u)*Math.cos(v)]; q.quad(pt(u1,v0),pt(u0,v0),pt(u0,v1),pt(u1,v1),RK,[nn(u1,v0),nn(u0,v0),nn(u0,v1),nn(u1,v1)]); } }
    // огни долины
    for (let i = 0; i < 420; i++) { const a = -.4+rnd()*1.7, R = 520+rnd()*620, x = cx+Math.cos(a)*R, z = cz+Math.sin(a)*R; lightP(x, groundAt(x,z)+3, z, C(rnd() < .75 ? '#ffb869' : '#dbe8ff'), .9+rnd()*1.8); }
    { let bx = 0, bz = 0, by = -1; for (let i = 0; i < 400; i++) { const x = lerp(x0-60,x1+60,rnd()), z = lerp(z0-60,z1+60,rnd()), y = groundAt(x,z); if (y > by && near(x,z)[0] > W+20) { by = y; bx = x; bz = z; } } decor.tube([bx,by-1,bz],[bx,by+30,bz],.55,.12,6,P('#a8341f',.5,.3)); for (const k of [10,20,30]) { decor.box(bx,by+k,bz,0,.7,.5,.7,P('#ff2a18',.4,0,.6)); lightP(bx,by+k,bz,C('#ff3a20'),3); } }
  }

  /* --- сборка кусков --- */
  const mids = i => track.y[Math.floor((i+.5)/CH*N)%N]; ch.forEach((c, i) => { for (const k of ['prop','fac','board']) if (!c[k].empty) { const m = c[k].mesh(M[k], 1, mids(i)); m.castShadow = k !== 'board'; m.receiveShadow = true; g.add(m); } });
  if (!far.empty) { const m = far.mesh(M.fac, 1, 0); m.frustumCulled = false; m.castShadow = key === 'salt'; g.add(m); } if (!decor.empty) { const m = decor.mesh(M.prop, 1, 0); m.frustumCulled = false; m.castShadow = true; g.add(m); }
  if (!neonG.empty) { const m = neonG.mesh(M.neon, 1, 0); m.frustumCulled = false; m.renderOrder = 7; g.add(m); }
  if (!ledG.empty) { const m = ledG.mesh(SV.ledMat(), 1, 0); m.frustumCulled = false; m.renderOrder = 7; g.add(m); }
  // деревья: у дороги объёмные, дальше три скрещённых снимка того же дерева
  for (const kind of ['leaf','pine']) if (trees[kind].length) { const geos = [1,2].map(s => K.treeGeo(kind, s*13+5).mesh(M.tree, 1).geometry), im = K.impostor(geos[0]), fm = K.farTree(im.rt), fg = im.g.mesh(fm, 1).geometry; trash.push(im.rt, fm); const cells = new Map(), lim = W+(hi ? 34 : 20);
    trees[kind].forEach((t, i) => { const far2 = near(t[0],t[2])[0] > lim ? 2 : i%2, k = Math.floor(t[0]/150)+','+Math.floor(t[2]/150)+','+far2; (cells.get(k) || cells.set(k, []).get(k)).push(t); });
    const o = new T.Object3D(); for (const [k, l] of cells) { const v = +k.slice(-1), m = new T.InstancedMesh(v > 1 ? fg : geos[v], v > 1 ? fm : M.tree, l.length); l.forEach((t, i) => { o.position.set(t[0],t[1],t[2]); o.rotation.set(0,t[4],0); o.scale.set(t[3],t[3]*(.9+.25*((t[4]*7)%1)),t[3]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.computeBoundingSphere(); m.castShadow = v < 2; m.receiveShadow = true; m.layers.set(v > 1 ? 3 : 1); g.add(m); } }
  if (lights.length) { const n = lights.length, a = new T.BufferGeometry(); a.setAttribute('position', new T.Float32BufferAttribute(lights.flatMap(l => l.slice(0,3)),3)); a.setAttribute('color', new T.Float32BufferAttribute(lights.flatMap(l => [l[3].r*l[4],l[3].g*l[4],l[3].b*l[4]]),3)); void n; const m = G.shader({ transparent: true, depthWrite: false, ...G.ADD, vertexShader: 'attribute vec3 color; varying vec3 vC; uniform vec2 uRes; void main(){ vC=color; vec4 m=svPlace(modelMatrix*vec4(position,1.)); gl_Position=projectionMatrix*m; gl_PointSize=clamp(uRes.y*2.6/-m.z,1.6,uRes.y*.03); }', fragmentShader: 'varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float k=exp(-r*r*5.); float L=length(vW-cameraPosition); gl_FragColor=vec4(vC*k*exp(-L*uFog.x*.45)*(.8+.2*sin(uT*2.+vW.x))*uNight,0.); }' }), p = new T.Points(a, m); p.frustumCulled = false; p.layers.set(3); p.renderOrder = 6; g.add(p); trash.push(m); }

  /* --- бонусы: значок типа в кольце энергии --- */
  { const n = track.kites.length, m = SV.bonusMesh(n); g.add(m); trash.push(m.geometry); anim.push((t, foc) => { const ut = G.u.uT.value; track.kites.forEach((k, i) => { const v = k.off > 0 ? Math.max(0, 1-k.off*4) : 1; m.userData.set(i, k.x, k.y+1.55+Math.sin(ut*2+i)*.1, k.z, v, k.kind); if (v > .05 && Math.abs(k.x-foc.x) < 90 && Math.abs(k.z-foc.z) < 90) G.dyn.add(3, k.x, k.z, 7, 7, SV.vivid[k.kind], 2.2*v, 0); }); }); }

  const sky = K.sky(L); g.add(sky);
  // карта высот и света
  const m0 = 78, bx = { x0: x0-m0, z0: z0-m0, sx: x1-x0+m0*2, sz: z1-z0+m0*2 }, hn = 224, h = new Float32Array(hn*hn), ins = new Float32Array(hn*hn); let lo = 1e9, hiY = -1e9; for (let i = 0; i < N; i++) { lo = Math.min(lo,track.y[i]); hiY = Math.max(hiY,track.y[i]); }
  for (let j = 0; j < hn; j++) for (let i = 0; i < hn; i++) { const x = bx.x0+(i+.5)/hn*bx.sx, z = bx.z0+(j+.5)/hn*bx.sz, [d, a, e, b] = scan(x, z), q = { x, z, idx: e < W+8.5 ? b : a }; tk0.locate(q); h[j*hn+i] = q.gy; ins[j*hn+i] = d < W+6 && tk0.under(q.s) ? 1 : 0; }
  const road = SV.buildRoad(tk0, L); g.add(road.group);
  for (const q of spots) q[6] *= L.glow; for (const q of lit) { q[6] *= 1.5/L.exp; spots.push(q); } G.setTrack({ ...bx, hn, h, ins, h0: (lo+hiY)/2, spots, look: L });
  g.traverse(m => { if (m.isMesh && m.matrixAutoUpdate && m.parent === g) { m.updateMatrix(); m.matrixAutoUpdate = false; } });
  return { group: g, look: L, road, sky, groundAt, bridges: BR, setFog(f) { G.u.uFog.value.z = f; },
    update(t, dt, cam, focus) { for (const f of anim) f(t, focus); },
    dispose() { road.dispose(); g.traverse(m => { if (m.geometry && !m.userData.keep) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); sky.userData.rt.dispose(); sky.material.dispose(); trash.forEach(q => q.dispose()); } };
};
})();
