/* Семь ветров — неоновые баннеры с именами над дорогой.
   Места случайные и новые в каждой гонке, но одинаковые у всех игроков: их задаёт код комнаты и номер заезда.
   Чтобы поменять имена, достаточно поправить список: надпись и цвет трубок, черта | переносит на вторую строку. На ход гонки баннеры не влияют */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, K = SV.kit, S = SV.game, { clamp } = SV, C = G.C, P = K.P;
const NAMES = SV.NAMES = [['Эмиль', '#ff2d7a'], ['Саидамир', '#19d3ff'], ['Акмаль', '#ffa51f'], ['Азиз', '#6dff3a'], ['Нозим', '#a45cff'], ['Азамат', '#ff4a26'], ['Рустам', '#25f0b0'], ['Амини Йеган|объект', '#3f86ff'],
  ['Дима', '#ffd23a'], ['Сухроб', '#ff3fb4'], ['Саидолим', '#2fe8e0'], ['Андижан', '#ff7a1f'], ['Шкет', '#b8ff2e'], ['Гоблин', '#2cff62'], ['Хобит', '#ffb070'], ['Носки', '#ff6f91'], ['Бон', '#7f86ff'], ['Корзинка', '#c86bff'], ['Ц1', '#58c4ff']];
const N = SV.names = { list: [] }, CW = 1024, CH = 256, ROWS = Math.ceil(NAMES.length/2); // надписи лежат в текстуре в два столбца
let tex, mat, geo;

/* красный канал — буквы: у края вполсилы, в середине в полную; зелёный — слабое сияние вокруг; синий — рамка.
   Буквы нарочно не ярче единицы: иначе свечение экрана заливает промежутки и имя превращается в белое пятно */
function draw() {
  const Z = G.tier > 1 && G.maxTex >= CH*ROWS*1.5 ? 1.5 : 1, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = CW*2*Z; c.height = CH*ROWS*Z; x.scale(Z, Z); x.fillStyle = '#000'; x.fillRect(0, 0, CW*2, CH*ROWS); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = x.lineCap = 'round';
  NAMES.forEach(([n], i) => {
    const rows = n.toUpperCase().split('|'), y = (i>>1)*CH, two = rows.length > 1; x.save(); x.translate((i&1)*CW, 0); x.beginPath(); x.rect(0, y, CW, CH); x.clip();
    const set = (px, s) => { x.font = `600 ${px}px "Unbounded",sans-serif`; if ('letterSpacing' in x) x.letterSpacing = px*.09+'px'; return x.measureText(s).width; };
    const L = rows.map((s, j) => { const px = Math.min(two ? 92 : 172, 100*(CW-150)/set(100, s)); set(px, s); const m = x.measureText('Н'); return { s, px, x: CW/2+px*.045, y: y+CH*(two ? .335+.35*j : .5)+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2 }; });
    x.globalCompositeOperation = 'lighter'; for (const q of L) { set(q.px, q.s); x.shadowColor = '#0f0'; x.shadowBlur = q.px*.22*Z; x.fillStyle = '#0f0'; x.fillText(q.s, q.x, q.y); } x.shadowBlur = 0;
    // сами буквы кладём поверх сияния, чтобы внутри них и на границе оно не прибавлялось
    x.globalCompositeOperation = 'source-over'; for (const q of L) { set(q.px, q.s); x.strokeStyle = '#700'; x.lineWidth = q.px*.075; x.strokeText(q.s, q.x, q.y); x.fillStyle = '#f00'; x.fillText(q.s, q.x, q.y); }
    x.globalCompositeOperation = 'lighter'; for (const [b, a, w] of [[14,.4,6],[0,.9,5]]) { x.shadowColor = x.strokeStyle = '#00f'; x.shadowBlur = b*Z; x.globalAlpha = a; x.lineWidth = w; x.beginPath(); x.roundRect(20, y+20, CW-40, CH-40, 32); x.stroke(); }
    x.restore();
  });
  tex = new T.CanvasTexture(c); tex.anisotropy = G.aniso; tex.colorSpace = T.NoColorSpace;
  mat = G.shader({ transparent: true, depthWrite: false, side: T.FrontSide, ...G.ADD, uniforms: { tN: { value: tex }, uMv: { value: SV.show.still ? 0 : 1 } },
    vertexShader: 'attribute vec4 aC; varying vec2 vQ; varying vec4 vC; void main(){ vQ=uv; vC=aC; gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }',
    fragmentShader: `varying vec2 vQ; varying vec4 vC; uniform sampler2D tN; uniform float uMv; void main(){ float k=floor(vC.a),x=vQ.x; vec3 t=texture2D(tN,vec2((x+mod(k,2.))*.5,1.-(floor(k*.5)+1.-vQ.y)/${ROWS}.)).rgb; float L=length(vW-cameraPosition);
     float q=fract(uT*.083+k*.171),z=step(q,.045)*uMv; float fl=1.-z*.45*step(.45,svH1(vec2(floor(uT*17.),k))); float rim=min(1.,t.r*2.2),core=smoothstep(.5,.95,t.r);
     vec3 w=vec3(1.,.97,.94),c=(vC.rgb*rim*(1.-core)*.85+mix(vC.rgb,w,.62)*core*.95+vC.rgb*t.g*(1.-rim)*.10)*fl*mix(1.25,1.,uNight); float an=atan(vQ.y-.4999,(x-.4999)*4.)/6.2832; float run=smoothstep(.2,.95,.5+.5*cos((an*5.-uT*.5*uMv)*6.2832)); c+=(vC.brg*.55+vC.rgb*.45)*t.b*(.45+1.1*run);
     c*=exp(-L*uFog.x*.55)*(uPass>.5?1.7:1.); gl_FragColor=vec4(c,0.); }` });
}

/* свободные места: не у финиша, не в тоннеле, не под эстакадой, не на мосту, развилке или трамплине, и не у столба */
function spots(tk, rnd) {
  const d = tk.def, L = tk.L, W = tk.W, far = (s, f, m) => Math.abs(tk.gap(f, s)) > m, out = (s, a, b, m) => { const q = tk.gap(a-m, s); return q < 0 || q > b-a+2*m; };
  const roof = (s, p) => { for (let i = 0; i < tk.N; i++) if (tk.up[i] && tk.y[i] > p.y+3 && Math.hypot(tk.x[i]-p.x, tk.z[i]-p.z) < W+26) return true; return false; };   // рядом с эстакадой, под ней
  const clear = s => { if (tk.under(s, 16) || roof(s, tk.at(s, 0))) return false; if (!far(s, 0, 85) || (tk.signs||[]).some(f => !far(s, f, 30)) || (d.overs||[]).some(f => !far(s, f*L, 36))) return false;
    if ([...(d.bridges||[]), ...(d.splits||[]).filter(q => !q[2])].some(q => !out(s, q[0]*L, q[1]*L, 14)) || tk.ramps.some(r => !out(s, r.s0, r.s0+r.len+34, 8))) return false;
    const p = tk.at(s, 0), fx = Math.sin(p.a), fz = Math.cos(p.a); if ((tk.lamps||[]).some(l => { const x = l.x-p.x, z = l.z-p.z; return Math.abs(x*fx+z*fz) < 3.2 && Math.abs(x*fz-z*fx) < W+tk.wide(s)+9; })) return false;
    for (const u of [-1,1]) { const q = tk.at(s, u*(W+tk.wide(s)+5.6)); for (let i = 0; i < tk.N; i += 2) if (Math.abs(tk.gap(s, i*tk.ds)) > 45 && Math.hypot(tk.x[i]-q.x, tk.z[i]-q.z) < W+8) return false; } return true; };
  const all = [], n = NAMES.length; for (let s = 6; s < L; s += 5) if (clear(s)) all.push(s); if (!all.length) return [];
  // идём по кругу со случайного места случайными шагами; если все не поместились, шаг короче
  let r = []; for (let gap = L/n; gap > 26 && r.length < n; gap -= 2) for (let q = 0; q < 8 && r.length < n; q++) { const k = Math.floor(rnd()*all.length), l = [all[k]]; let to = gap; for (let i = 1; i < all.length; i++) { const s = all[(k+i)%all.length], d = tk.wrap(s-all[k]); if (d >= to && L-d >= gap) { l.push(s); to = d+gap+rnd()*gap*.25; } } if (l.length > r.length) r = l; }
  while (r.length > n) r.splice(Math.floor(rnd()*r.length), 1); return r;
}

N.place = seed => {
  const tk = S.tk, w = S.w; if (!tk || !w) return; if (!tex) draw(); if (geo) { geo.removeFromParent(); geo.traverse(m => m.geometry && m.geometry.dispose()); }
  const ring = tk.def.arena, rnd = SV.rng(seed|0), at = ring ? NAMES.map((_, i) => (i+.5)*tk.L/NAMES.length) : spots(tk, rnd), who = NAMES.map((_, i) => i), g = geo = new T.Group(), W = tk.W, o = K.prop(), q = new K.Geo([['uv',2],['aC',4]]), D = P('#15171b',.5,.7), M = P('#6c7278',.4,.85), F = P('#07080b',.62,.2); N.list = [];
  for (let i = who.length-1; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [who[i], who[j]] = [who[j], who[i]]; }
  at.forEach((s, i) => {
    const k = who[i], c = C(NAMES[k][1]), a = tk.at(s, ring ? -(W+9.8) : 0); if (ring) a.a -= Math.PI/2;   // на арене имена висят кольцом над трибунами, лицом к середине
    const cs = Math.cos(a.a), sn = Math.sin(a.a), w2 = Math.min(23, W*1.85), h = w2*CH/CW, y0 = ring ? 13.2 : 6.9, top = y0+h+.55, X = ring ? w2/2 : W+tk.wide(s)+5.6, B = (x, y, z) => [a.x+x*cs+z*sn, a.y+y, a.z-x*sn+z*cs], uv = [[0,0],[1,0],[1,1],[0,1]], e = [c.r, c.g, c.b, k+.5];
    for (const u of [-1,1]) { const p = ring ? a : tk.at(s, u*X), b = B(u*X, 0, 0); if (ring) { const f = B(u*X*.8, 12.4, 0); o.tube(f, [f[0], a.y+top, f[2]], .16, .14, 7, D); continue; } o.box(b[0], p.y-.6, b[2], a.a, .62, a.y-p.y+top+.75, .62, D, { taper: .72 }); o.box(b[0], p.y-.1, b[2], a.a, 1.3, .5, 1.3, M); o.tube(B(u*(X-.1),top-2.2,0), B(u*(X-2.4),top,0), .09, .09, 6, D); }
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
N.update = cam => { const n = .07+.93*G.u.uNight.value; // на солнце неон дорогу почти не красит
  for (const b of N.list) { const D = Math.hypot(b.x-cam.position.x, b.z-cam.position.z); if (D > 150 || S.tk.def.arena) continue; const k = 1.5*n*clamp((150-D)/50, 0, 1), c = Math.cos(b.a), s = Math.sin(b.a); for (const u of [-.27,.27]) G.dyn.add(3, b.x+u*b.w*c-s*5, b.z-u*b.w*s-c*5, 12, 12, b.c, k, 0); } };
})();
