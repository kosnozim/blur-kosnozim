/* Семь ветров — неоновые баннеры с именами над дорогой.
   Места случайные и новые в каждой гонке, но одинаковые у всех игроков: их задаёт код комнаты и номер заезда.
   Чтобы поменять имена, достаточно поправить список: надпись и цвет трубок, черта | переносит на вторую строку. На ход гонки баннеры не влияют */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, K = SV.kit, S = SV.game, { clamp } = SV, C = G.C, P = K.P;
const NAMES = SV.NAMES = [['Эмиль', '#ff2d7a'], ['Саидамир', '#19d3ff'], ['Акмаль', '#ffa51f'], ['Азиз', '#6dff3a'], ['Нозим', '#a45cff'], ['Азамат', '#ff4a26'], ['Амини Йеган|объект', '#3f86ff']];
const N = SV.names = { list: [] }, CW = 1024, CH = 256;
let tex, mat, geo;

/* красный канал — имя, зелёный — мягкое сияние вокруг, синий — рамка */
function draw() {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = CW; c.height = CH*NAMES.length; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = x.lineCap = 'round';
  NAMES.forEach(([n], i) => {
    const rows = n.toUpperCase().split('|'), y = i*CH, two = rows.length > 1; x.save(); x.beginPath(); x.rect(0, y, CW, CH); x.clip();
    rows.forEach((s, j) => {
      x.font = '700 100px "Unbounded",sans-serif'; const px = Math.min(two ? 104 : 196, 100*(CW-130)/x.measureText(s).width); x.font = `700 ${px}px "Unbounded",sans-serif`; const m = x.measureText('Н'), by = y+CH*(two ? .325+.36*j : .5)+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
      x.shadowColor = '#0f0'; x.shadowBlur = two ? 34 : 70; x.fillStyle = '#060'; x.fillText(s, CW/2, by); x.shadowBlur = 0;
      x.fillStyle = 'rgba(255,0,0,.42)'; x.fillText(s, CW/2, by);
      for (const [b, a, w] of [[24,.45,10],[0,.55,8],[0,.6,3.5]]) { const z = two ? .62 : 1; x.shadowColor = x.strokeStyle = '#f00'; x.shadowBlur = b*z; x.globalAlpha = a; x.lineWidth = w*z; x.strokeText(s, CW/2, by); } x.shadowBlur = 0; x.globalAlpha = 1;
    });
    for (const [b, a, w] of [[22,.5,7],[0,.8,5]]) { x.shadowColor = x.strokeStyle = '#00f'; x.shadowBlur = b; x.globalAlpha = a; x.lineWidth = w; x.beginPath(); x.roundRect(22, y+22, CW-44, CH-44, 34); x.stroke(); }
    x.restore();
  });
  tex = new T.CanvasTexture(c); tex.anisotropy = G.aniso; tex.colorSpace = T.NoColorSpace;
  mat = G.shader({ transparent: true, depthWrite: false, side: T.FrontSide, ...G.ADD, uniforms: { tN: { value: tex }, uMv: { value: SV.show.still ? 0 : 1 } },
    vertexShader: 'attribute vec4 aC; varying vec2 vQ; varying vec4 vC; void main(){ vQ=uv; vC=aC; gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }',
    fragmentShader: `varying vec2 vQ; varying vec4 vC; uniform sampler2D tN; uniform float uMv; void main(){ if(uPass>.5&&uPass<1.5&&vW.y<vH) discard; float k=floor(vC.a),x=vQ.x; vec3 t=texture2D(tN,vec2(x,1.-(k+1.-vQ.y)/${NAMES.length}.)).rgb; float L=length(vW-cameraPosition);
     float q=fract(uT*.083+k*.171),z=step(q,.045)*uMv; float fl=1.-z*.75*step(.45,svH1(vec2(floor(uT*17.),k))); float sq=(fract(uT*.21+k*.31)*1.6-.3-x)*8.; float sw=exp(-sq*sq)*uMv;
     vec3 w=vec3(1.,.96,.93),c=(vC.rgb*(t.r*3.4+t.g*.6)+mix(vC.rgb,w,.45)*pow(max(t.r,0.),7.)*1.5)*fl*(1.+.9*sw); float an=atan(vQ.y-.4999,(x-.4999)*4.)/6.2832; float run=smoothstep(.2,.95,.5+.5*cos((an*5.-uT*.5*uMv)*6.2832)); c+=(vC.brg*.55+vC.rgb*.45)*t.b*(.7+1.9*run)+w*pow(max(t.b,0.),5.)*run*.6;
     c*=exp(-L*uFog.x*.55)*(uPass>.5?1.7:1.); gl_FragColor=vec4(c,uPass>.5&&uPass<1.5?clamp(max(c.r,max(c.g,c.b)),0.,1.)*.6:0.); }` });
}

/* свободные места: не у финиша, не под эстакадой, не на мосту, развилке или трамплине, не у столба и не за крутым поворотом */
function spots(tk, rnd) {
  const d = tk.def, L = tk.L, W = tk.W, far = (s, f, m) => Math.abs(tk.gap(f, s)) > m, out = (s, a, b, m) => { const q = tk.gap(a-m, s); return q < 0 || q > b-a+2*m; };
  const clear = s => { if (!far(s, 0, 85) || [.17,.44,.70].some(f => !far(s, f*L, 30)) || (d.overs||[]).some(f => !far(s, f*L, 36))) return false;
    if ([...(d.bridges||[]), ...(d.splits||[])].some(q => !out(s, q[0]*L, q[1]*L, 14)) || tk.ramps.some(r => !out(s, r.s0, r.s0+r.len+34, 8))) return false;
    const p = tk.at(s, 0), fx = Math.sin(p.a), fz = Math.cos(p.a); if ((tk.lamps||[]).some(l => { const x = l.x-p.x, z = l.z-p.z; return Math.abs(x*fx+z*fz) < 3.2 && Math.abs(x*fz-z*fx) < W+9; })) return false;
    for (const u of [-1,1]) { const q = tk.at(s, u*(W+5.6)); for (let i = 0; i < tk.N; i += 2) if (Math.abs(tk.gap(s, i*tk.ds)) > 45 && Math.hypot(tk.x[i]-q.x, tk.z[i]-q.z) < W+8) return false; } return true; };
  const bend = s => Math.abs(SV.angDiff(tk.at(s, 0).a-tk.at(s-75, 0).a)), all = []; for (let s = 6; s < L; s += 5) if (clear(s)) all.push(s);
  for (let i = all.length-1; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [all[i], all[j]] = [all[j], all[i]]; }
  // сперва ищем прямые участки подальше друг от друга, потом условия ослабляются
  const r = []; for (const [gap, b] of [[L/8,.35],[L/10,.6],[L/14,1],[34,9]]) for (const s of all) if (r.length < NAMES.length && bend(s) < b && r.every(q => far(s, q, gap))) r.push(s); return r;
}

N.place = seed => {
  const tk = S.tk, w = S.w; if (!tk || !w) return; if (!tex) draw(); if (geo) { geo.removeFromParent(); geo.traverse(m => m.geometry && m.geometry.dispose()); }
  const rnd = SV.rng(seed|0), at = spots(tk, rnd), who = NAMES.map((_, i) => i), g = geo = new T.Group(), W = tk.W, o = K.prop(), q = new K.Geo([['uv',2],['aC',4]]), D = P('#15171b',.5,.7), M = P('#6c7278',.4,.85), F = P('#07080b',.62,.2); N.list = [];
  for (let i = who.length-1; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [who[i], who[j]] = [who[j], who[i]]; }
  at.forEach((s, i) => {
    const k = who[i], c = C(NAMES[k][1]), a = tk.at(s, 0), cs = Math.cos(a.a), sn = Math.sin(a.a), w2 = Math.min(23, W*1.85), h = w2*CH/CW, y0 = 6.9, top = y0+h+.55, X = W+5.6, B = (x, y, z) => [a.x+x*cs+z*sn, a.y+y, a.z-x*sn+z*cs], uv = [[0,0],[1,0],[1,1],[0,1]], e = [c.r, c.g, c.b, k+.5];
    for (const u of [-1,1]) { const p = tk.at(s, u*X), b = B(u*X, 0, 0); o.box(b[0], p.y-.6, b[2], a.a, .62, a.y-p.y+top+.75, .62, D, { taper: .72 }); o.box(b[0], p.y-.1, b[2], a.a, 1.3, .5, 1.3, M); o.tube(B(u*(X-.1),top-2.2,0), B(u*(X-2.4),top,0), .09, .09, 6, D); }
    for (const z of [-.28,.28]) for (const y of [top-.32,top+.32]) o.tube(B(-X,y,z), B(X,y,z), .07, .07, 6, D);
    const n = Math.round(X*2/1.5); for (let j = 0; j < n; j++) { const x0 = -X+j*2*X/n, x1 = x0+2*X/n, t = j&1 ? 1 : -1; for (const z of [-.28,.28]) o.tube(B(x0,top-.32*t,z), B(x1,top+.32*t,z), .035, .035, 5, D); }
    const m = B(0, y0, 0); o.box(m[0], m[1], m[2], a.a, w2+.3, h, .34, F, { faces: 'fblrtu' });
    q.quad(B(w2/2,y0,-.2), B(-w2/2,y0,-.2), B(-w2/2,y0+h,-.2), B(w2/2,y0+h,-.2), [j => uv[j], e]); q.quad(B(-w2/2,y0,.2), B(w2/2,y0,.2), B(w2/2,y0+h,.2), B(-w2/2,y0+h,.2), [j => uv[j], e]);
    N.list.push({ name: NAMES[k][0].replace('|', ' '), s, x: a.x, y: a.y, z: a.z, a: a.a, c, w: w2 });
  });
  if (!at.length) return; const f = o.mesh(K.mats().prop, 1, 0), m = q.mesh(mat, 1, 0); f.frustumCulled = m.frustumCulled = false; f.castShadow = true; m.renderOrder = 7; g.add(f, m); w.group.add(g);
};
// номер заезда и код комнаты одинаковы у всех, поэтому и баннеры висят у всех одинаково
N.race = () => { let h = S.g.r*7919+S.g.tr*131; const k = S.net ? S.net.code : String(Math.random()); for (let i = 0; i < k.length; i++) h = Math.imul(h^k.charCodeAt(i), 16777619); N.place(h); };
// ближние баннеры красят дорогу и машины своим цветом
N.update = cam => { const n = .3+.7*G.u.uNight.value; for (const b of N.list) { const D = Math.hypot(b.x-cam.position.x, b.z-cam.position.z); if (D > 150) continue; const k = 1.5*n*clamp((150-D)/50, 0, 1), c = Math.cos(b.a), s = Math.sin(b.a); for (const u of [-.27,.27]) G.dyn.add(3, b.x+u*b.w*c-s*5, b.z-u*b.w*s-c*5, 12, 12, b.c, k, 0); } };
})();
