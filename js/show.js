/* Семь ветров — кино: погода, неоновый финиш, салют, пьедестал и постановочная камера.
   Всё здесь только показывает: на ход гонки и сеть этот файл не влияет */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, K = SV.kit, S = SV.game, { clamp, lerp } = SV, C = G.C, P = K.P, R = Math.random, now = () => SV.now();
const X = SV.show = { still: matchMedia('(prefers-reduced-motion:reduce)').matches, final: 0, pod: null }, ease = k => k*k*(3-2*k), mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const PINK = C('#ff2d7a'), CYAN = C('#19d3ff'), METAL = X.METAL = [['#ffc53d', 'Золото'], ['#c9d6e4', 'Серебро'], ['#e08a4a', 'Бронза']].map(q => ({ c: C(q[0]), css: q[0], name: q[1] }));
let scene, fx, neonT, numT, rain, bolt;

/* ---------- запуск: рисуем неон один раз ---------- */
X.init = f => {
  fx = f; scene = G.scene;
  // слои вывески лежат в каналах: красный — сами буквы сплошной заливкой, зелёный — тонкий ободок вокруг них, синий — рамка и шашки.
  // Сияния здесь нет нарочно: из-за него буквы сливались в светлое пятно
  const W = 2048, H = 600, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; x.fillStyle = '#000'; x.fillRect(0,0,W,H); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
  { const s = 'ФИНИШ', set = px => { x.font = `700 ${px}px "Unbounded",sans-serif`; if ('letterSpacing' in x) x.letterSpacing = px*.1+'px'; return x.measureText(s).width; }, px = Math.min(400, 100*(W-230)/set(100)); set(px); const m = x.measureText('Н'), y = H/2+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2, x0 = W/2+px*.05;
    x.strokeStyle = '#0f0'; x.lineWidth = px*.07; x.strokeText(s, x0, y); x.fillStyle = '#f00'; x.fillText(s, x0, y); }
  x.fillStyle = '#00f'; for (const y0 of [34, H-34-44]) for (let r = 0; r < 2; r++) for (let i = 0; i < 90; i++) if ((i+r)%2) x.fillRect(34+i*22, y0+r*22, 22, 22);
  neonT = new T.CanvasTexture(c); neonT.anisotropy = G.aniso; neonT.colorSpace = T.NoColorSpace;
  const n = document.createElement('canvas'), y = n.getContext('2d'); n.width = 768; n.height = 256; y.fillStyle = '#000'; y.fillRect(0,0,768,256); y.textAlign = 'center'; y.textBaseline = 'middle'; y.lineJoin = 'round'; y.globalCompositeOperation = 'lighter'; y.font = '500 190px "Unbounded",sans-serif';
  for (let i = 0; i < 3; i++) for (const [b, a, l] of [[34,.5,11],[0,.7,7]]) { y.shadowColor = y.strokeStyle = '#fff'; y.shadowBlur = b; y.globalAlpha = a; y.lineWidth = l; y.strokeText(String(i+1), 128+i*256, 136); } numT = new T.CanvasTexture(n); numT.colorSpace = T.NoColorSpace;
  weather();
};

/* ---------- погода: дождь и снег вокруг камеры, считает видеокарта ---------- */
function weather() {
  const n = [260, 800, 1500, 2600][G.tier], g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3)); g.setIndex([0,1,2,0,2,3]);
  const a = new Float32Array(n*4); for (let i = 0; i < a.length; i++) a[i] = R(); g.setAttribute('aS', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const u = { uO: { value: new T.Vector3() }, uV: { value: new T.Vector3() }, uC2: { value: new T.Vector3() }, uSn: { value: 0 }, uK: { value: 1 } };
  const m = new T.Mesh(g, G.shader({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: u,
    vertexShader: `attribute vec4 aS; varying vec2 vQ; varying float vA; uniform vec3 uO,uV,uC2; uniform float uSn,uT; void main(){ vQ=position.xy; vec3 B=vec3(34.,18.,34.),f=vec3(-viewMatrix[0][2],0.,-viewMatrix[2][2])*11.,o=cameraPosition+f; vec3 p=mod(aS.xyz*B+uO*(.85+.3*aS.w)-o,B)-B*.5+o; if(uSn>.5) p.xz+=vec2(sin(uT*1.7+aS.w*40.),cos(uT*1.3+aS.x*40.))*.35;
     vec3 v=uV-uC2; float sp=length(v),D=distance(p,cameraPosition); vec4 m=svPlace(vec4(p,1.)); vec3 d=normalize((viewMatrix*vec4(v,0.)).xyz+vec3(0.,1e-4,0.)),s=normalize(cross(d,normalize(m.xyz))); float w=uSn>.5?.014+.014*aS.w:.0042+.0004*D; float l=uSn>.5?max(w,sp*.006):clamp(sp*.011,.12,.75);
     m.xyz+=s*position.x*w+d*position.y*l; vA=smoothstep(.7,2.6,D)*smoothstep(17.,11.,D)*step(vH,p.y)*(1.-svIn(p.xz)*step(p.y,vH+8.))*(uSn>.5?.85:.42); gl_Position=projectionMatrix*m; }`,
    fragmentShader: `varying vec2 vQ; varying float vA; uniform float uSn,uK; void main(){ if(uPass>.5||vA<.01) discard; float k=uSn>.5?smoothstep(1.,.1,length(vQ)):exp(-vQ.x*vQ.x*3.)*smoothstep(1.,.3,abs(vQ.y)); float h=max(0.,vW.y-vH); vec3 l=svStat(vW.xz)*(.10+.12*exp(-h*.2))+svDyn(vW.xz)*.16*exp(-h*.35)+uAmbU*(uSn>.5?6.:3.6); float a=k*vA*uK; gl_FragColor=vec4(l*a,a*.16); }` }));
  m.frustumCulled = false; m.layers.set(0); m.renderOrder = 12; m.userData.u = u; scene.add(m); rain = m;
  // далёкая молния: ломаная линия на широком полотне
  const q = new T.Mesh(new T.PlaneGeometry(150, 230), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { k: { value: 0 }, s: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 v; uniform float k,s; float h(float x){ return fract(sin(x*127.1+s*31.7)*43758.5); } float n(float x){ float i=floor(x),f=fract(x); return mix(h(i),h(i+1.),f); }
    float ln(float y,float o){ return .5+(n(y*7.+o)-.5)*.42+(n(y*23.+o*3.)-.5)*.13+(n(y*70.+o)-.5)*.035; } void main(){ float d=abs(v.x-ln(v.y,0.)); float b=exp(-d*900.)*5.+exp(-d*60.)*.5; float y0=.35+.3*h(9.); if(v.y<y0+.12){ float e=abs(v.x-mix(ln(y0+.12,0.),ln(v.y,5.),smoothstep(y0+.12,y0-.1,v.y))); b+=(exp(-e*1100.)*2.+exp(-e*90.)*.2)*smoothstep(.05,.3,v.y); } gl_FragColor=vec4(vec3(.62,.72,1.)*b*k*smoothstep(0.,.08,v.y)*smoothstep(1.,.9,v.y),0.); }` }));
  q.frustumCulled = false; q.visible = false; q.layers.set(3); scene.add(q); bolt = { m: q, at: 0, t: 9 };
}
const cp = new T.Vector3(), cv = new T.Vector3(), v3 = new T.Vector3();
function sky(dt, cam) {
  const look = S.w.look, u = rain.userData.u, snow = look.precip === 'snow'; rain.visible = !!look.precip; u.uSn.value = snow ? 1 : 0; u.uK.value = look.fall||1; u.uV.value.set(snow ? 3.2 : 2.6, snow ? -2.4 : -17, snow ? 1.2 : 1.4); u.uO.value.addScaledVector(u.uV.value, dt); const o = u.uO.value; if (Math.abs(o.y) > 3e3) o.set(0,0,0);
  cv.copy(cam.position).sub(cp).divideScalar(Math.max(dt, .004)); cp.copy(cam.position); if (cv.length() < 140) u.uC2.value.lerp(cv, 1-Math.exp(-dt*10));
  // на последнем круге над трассой собирается гроза
  bolt.t += dt; if (X.final > .5 && !X.still && now() > bolt.at) { if (bolt.at) { const a = Math.atan2(-cam.matrixWorld.elements[8], -cam.matrixWorld.elements[10])+(R()-.5)*1.1; bolt.m.position.set(cam.position.x+Math.sin(a)*620, cam.position.y+105, cam.position.z+Math.cos(a)*620); bolt.m.rotation.y = a+Math.PI; bolt.m.material.uniforms.s.value = R()*9; bolt.t = 0; setTimeout(() => SV.audio.sfx('thunder'), 700+R()*900); } bolt.at = now()+7+R()*7; }
  const f = bolt.t < .5 ? Math.max(Math.exp(-bolt.t*16), bolt.t > .16 ? .7*Math.exp(-(bolt.t-.16)*9) : 0) : 0; bolt.m.visible = f > .01; bolt.m.material.uniforms.k.value = f; X.sky = f;
}

/* гараж: длинные световые панели видны только в отражениях, они рисуют форму кузова */
let soft; X.studio = (e, cam) => {
  if (!soft) { soft = new T.Group(); for (const [w, h, x, y, z, k, c] of [[15,1.5,1.5,4.6,8,5.5,'#ffe9cf'],[13,.45,-1,1.5,9,3.2,'#dfeaff'],[1.6,6,-9,4,2,4,'#9fc6ff'],[1.6,6,9.5,3.6,-1,3.4,'#ffb983'],[14,2.4,0,8.5,-1,2.6,'#f4f6ff'],[12,.7,0,3.2,-9,3.2,'#ff9a5c']]) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: C(c).multiplyScalar(k), side: T.DoubleSide, fog: false })); m.position.set(x, y, z); m.lookAt(0, .6, 0); m.layers.set(6); soft.add(m); } scene.add(soft); }
  soft.visible = !!e; if (e) { soft.position.set(e.x, e.y, e.z); soft.rotation.y = Math.atan2(cam.position.x-e.x, cam.position.z-e.z); }
};

/* ---------- неоновый финиш над воротами ---------- */
X.track = (tk, w) => {
  G.u.uWet.value = w.look.precip === 'rain' ? 1 : 0;
  const g = new T.Group(), W = tk.W, a = tk.at(.1, 0), w2 = Math.min(33, W*2.55), h = w2*600/2048, y0 = a.y+9.35, cs = Math.cos(a.a), sn = Math.sin(a.a), u = X.u = { uF: { value: 0 }, tN: { value: neonT }, uB: { value: 0 } };
  const q = K.board(), B = (x, y, z) => [a.x+x*cs+z*sn, y0+y, a.z-x*sn+z*cs], uv = [[0,0],[1,0],[1,1],[0,1]]; q.quad(B(w2/2,0,-.42),B(-w2/2,0,-.42),B(-w2/2,h,-.42),B(w2/2,h,-.42),[i => uv[i],[0]]); q.quad(B(-w2/2,0,.42),B(w2/2,0,.42),B(w2/2,h,.42),B(-w2/2,h,.42),[i => uv[i],[1]]);
  const m = q.mesh(G.shader({ transparent: true, depthWrite: false, side: T.FrontSide, ...G.ADD, uniforms: u, vertexShader: 'varying vec2 vQ; void main(){ vQ=uv; gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }', fragmentShader: `varying vec2 vQ; uniform sampler2D tN; uniform float uF,uB; void main(){ vec3 t=texture2D(tN,vQ).rgb; float L=length(vW-cameraPosition);
    float i=floor(vQ.x*5.),st=step(.12+.8*fract(i*.37),uF*1.4),on=uF<.99?st*(.35+.65*step(.4,svH1(vec2(floor(uT*22.),i)))):1.;
    // буквы ровные и не ярче белого листа: выше свечение экрана размывает края
    float a=smoothstep(.35,.65,t.r); vec3 c=(vec3(1.,.95,.93)*.88*a+vec3(1.,.04,.2)*.7*smoothstep(.3,.7,t.g)*(1.-a))*on; float run=smoothstep(.2,.9,.5+.5*cos((vQ.x*3.-uT*.8)*6.2832)); c+=vec3(1.,.62,.12)*t.b*uF*(.22+.4*run);
    c=c*(.02+.98*uF)+vec3(1.,.8,.6)*t.b*uB; c*=exp(-L*uFog.x*.4)*(uPass>.5?1.5:1.); gl_FragColor=vec4(c,0.); }` }), 1, a.y); m.frustumCulled = false; m.renderOrder = 7; g.add(m);
  // каркас вывески
  const o = K.prop(), D = P('#15171b',.5,.7), mid = B(0, 0, 0); o.box(mid[0], mid[1], mid[2], a.a, w2+.5, h, .7, P('#050609',.75,.1), { faces: 'fblrtu' }); for (const y of [-.12,h+.12]) o.tube(B(-w2/2-.3,y,0),B(w2/2+.3,y,0),.14,.14,6,D); for (const i of [-3,-1,1,3]) o.tube(B(i*w2/8,-1.2,0),B(i*w2/8,0,0),.12,.12,6,D); const f = o.mesh(K.mats().prop, 1, a.y); f.castShadow = true; g.add(f);
  // бегущие стрелки на асфальте перед чертой
  const r = K.board(); for (let i = 0; i < 12; i++) { const s0 = tk.L-9-i*11, half = Math.min(4.6, W*.4), pt = (s, d) => { const p = tk.at(s, d); return [p.x,p.y+.06,p.z]; }; for (const sd of [-1,1]) r.quad(pt(s0-3.6,sd*half),pt(s0,0),pt(s0+1.5,0),pt(s0-2.1,sd*half),[() => [i, 0],[1]]); }
  const rm = r.mesh(G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: u, vertexShader: 'varying vec2 vQ; void main(){ vQ=uv; vec4 w=modelMatrix*vec4(position,1.); w.y=svHt(w.xz)+.05; gl_Position=projectionMatrix*svPlace(w); }', fragmentShader: 'varying vec2 vQ; uniform float uF; void main(){ float k=pow(max(0.,.5+.5*cos((vQ.x+uT*5.)*.7)),3.); gl_FragColor=vec4(mix(vec3(1.,.06,.26),vec3(.05,.7,1.),vQ.x/11.)*uF*(.08+.62*k),0.); }' }), 1, a.y); rm.frustumCulled = false; rm.renderOrder = 2; g.add(rm); X.arrows = rm;
  // прожекторы в небо
  X.beams = [-1,1].flatMap(sd => [0,1].map(k => { const p = tk.at(.5+k*3, sd*(W+6.6)), b = new T.Mesh(new T.CylinderGeometry(4.4, .35, 90, 20, 1, true).translate(0,45,0), G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD, uniforms: { ...u, uC: { value: k ? CYAN : PINK } }, vertexShader: 'varying float vY; varying vec3 vN2; void main(){ vY=position.y/90.; vN2=normalize(normalMatrix*normal); gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }', fragmentShader: `varying float vY; varying vec3 vN2; uniform vec3 uC; uniform float uF; void main(){ vec3 V=normalize((viewMatrix*vec4(vW-cameraPosition,0.)).xyz); float f=pow(abs(dot(normalize(vN2),V)),2.); gl_FragColor=vec4(uC*f*.15*uF*pow(max(0.,1.-vY),1.6)*(.75+.4*svN(vec2(vY*14.-uT*.5,uT*.2))),0.); }` })); b.position.set(p.x, p.y, p.z); b.userData = { sd, k }; b.frustumCulled = false; b.layers.set(3); b.renderOrder = 6; g.add(b); return b; }));
  // объёмный свет фонарей: видно, как в нём летит дождь
  const lm = tk.lamps||[]; if (lm.length && G.tier) { const q = new T.InstancedBufferGeometry(), n = lm.length, pa = new Float32Array(n*4), ca = new Float32Array(n*3); q.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]),3)); q.setIndex([0,1,2,0,2,3]); lm.forEach((l, i) => { pa.set([l.x, l.y, l.z, l.h], i*4); ca.set([l.c.r, l.c.g, l.c.b], i*3); }); q.setAttribute('aP', new T.InstancedBufferAttribute(pa, 4)); q.setAttribute('aC', new T.InstancedBufferAttribute(ca, 3)); q.instanceCount = n;
    const lc = new T.Mesh(q, G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD, uniforms: { uSn: { value: w.look.precip === 'snow' ? 1 : 0 } }, vertexShader: 'attribute vec4 aP; attribute vec3 aC; varying vec2 vQ; varying vec3 vC; varying float vA; void main(){ vQ=position.xy; vC=aC; vec3 d=vec3(aP.x-cameraPosition.x,0.,aP.z-cameraPosition.z); float D=length(d); d/=max(D,.1); vec3 r=vec3(-d.z,0.,d.x); vA=smoothstep(3.,11.,D)*exp(-D*.011); vec3 p=aP.xyz+r*position.x*5.4+vec3(0.,(position.y*1.12)*aP.w,0.); gl_Position=projectionMatrix*svPlace(vec4(p,1.)); }',
      fragmentShader: 'varying vec2 vQ; varying vec3 vC; varying float vA; uniform float uSn; void main(){ if(uPass>.5) discard; float y=vQ.y*1.12,t=1.-y,x=abs(vQ.x)*5.4; float w=.22+max(t,0.)*4.3; float c=t>0.?exp(-pow(x/w,2.)*2.4)*pow(1.-min(t,1.),1.15)*(.45+.55*exp(-t*3.)):0.; float s=svN(vec2(vQ.x*(uSn>.5?46.:120.)+vC.r*9.,y*(uSn>.5?30.:7.)+uT*(uSn>.5?2.2:11.))); c*=.8+.4*s*s; vec2 h=vec2(x,(y-1.)*7.6); float r2=dot(h,h); float g=exp(-r2*3.2)*.9+exp(-r2*.42)*.16; gl_FragColor=vec4(vC*(c*.085+g*.5)*vA*uNight,0.); }' }));
    lc.frustumCulled = false; lc.renderOrder = 5; lc.layers.set(0); g.add(lc); }
  if (tk.def.arena) m.visible = f.visible = false;   // на арене финишных ворот нет
  X.gate = { x: a.x, y: a.y, z: a.z, a: a.a, W }; w.group.add(g); g.userData.keep = 1;
};
function finish(dt, t) {
  const e = SV.view.target(), rt = S.g ? SV.rules.raceTime() : 0, on = X.pod || S.phase === 'res' || (S.phase === 'race' && e && rt > .5 && (S.g.md|0) < 2 && (e.fin || e.lap >= S.g.lp-1)); X.final = clamp(X.final+(on ? dt/1.1 : -dt/.5), 0, 1); X.u.uF.value = X.final; X.u.uB.value = .02; X.arrows.visible = X.final > 0 && !X.pod && !S.tk.def.arena;
  const g = X.gate; for (const b of X.beams) { const q = b.userData; b.visible = X.final > .02; b.rotation.set(Math.sin(t*.55+q.k*2.1+q.sd)*.3, g.a, -q.sd*(.36+.18*Math.cos(t*.43+q.k*1.7)), 'YXZ'); }
  if (X.final > 0 && Math.hypot(g.x-G.cam.position.x, g.z-G.cam.position.z) < 130) { const b = 1+.25*Math.sin(t*7.5), c = Math.cos(g.a), s = Math.sin(g.a); for (const [z, x, col, k] of [[-7,-5,PINK,1.6],[-7,5,PINK,1.6],[8,0,CYAN,1.4]]) G.dyn.add(3, g.x+x*c+z*s, g.z-x*s+z*c, 17, 17, col, k*b*X.final, 0); }
}

/* ---------- салют, конфетти, фонтаны искр ---------- */
const shells = [], later = []; const rate = G.Q.parts/1600;
X.after = (s, f) => later.push([now()+s, f]);
X.firework = (x, y, z, col, big) => shells.push({ x, y, z, vy: 34+R()*8, t: 0, l: .85+R()*.35, c: col, b: big||1 });
X.confetti = (x, y, z, n, cols, up) => { for (let i = 0; i < n*Math.max(.35, rate); i++) { const a = R()*6.283, v = R()*4.5; fx.add(4, x+(R()-.5)*1.5, y+R()*.8, z+(R()-.5)*1.5, Math.cos(a)*v, (up == null ? 7 : up)*(.5+R()*.8), Math.sin(a)*v, .055+R()*.05, 3+R()*2.2, cols[i%cols.length], 1, { drag: 1.1, grav: 3.4, floor: y-3 }); } };
const PARTY = [C('#ff2d7a'), C('#19d3ff'), C('#ffc53d'), C('#f4f6ff'), C('#8a5bff')];
X.fountain = (x, y, z, col, n) => { for (let i = 0; i < n*Math.max(.4, rate); i++) { const a = R()*6.283, v = R()*1.6; fx.add(1, x, y, z, Math.cos(a)*v, 9+R()*8, Math.sin(a)*v, .03+R()*.02, .8+R()*.7, col, 8+R()*9, { grav: 13, drag: .4 }); } fx.flash(x, y, z, col, 8, 13, .5); };
// каждый, кто пересёк черту в финале, поджигает ворота
X.cross = (e, place) => { const g = X.gate, c = Math.cos(g.a), s = Math.sin(g.a); if (Math.hypot(g.x-G.cam.position.x, g.z-G.cam.position.z) > 190) return; const m = METAL[place-1], col = m ? m.c : PINK; for (const sd of [-1,1]) for (let k = 0; k < 3; k++) X.after(k*.16, () => X.fountain(g.x+sd*(g.W+4.6)*c, g.y+.4, g.z-sd*(g.W+4.6)*s, col, 34));
  if (place <= 3) for (let k = 0; k < (place === 1 ? 7 : 3); k++) X.after(.2+k*.42, () => X.firework(g.x+(R()-.5)*50*c+30*s, g.y+6, g.z-(R()-.5)*50*s+30*c, PARTY[k%5], 1.1)); if (e === S.me) { for (const sd of [-1,0,1]) X.confetti(g.x+sd*6*c, g.y+7.5, g.z-sd*6*s, 40, m ? [m.c, C('#fff')] : PARTY, 3); X.punch(.55, col, .8); } };
function party(dt) {
  const t = now(); for (let i = later.length-1; i >= 0; i--) if (later[i][0] <= t) later.splice(i, 1)[0][1]();
  for (let i = shells.length-1; i >= 0; i--) { const q = shells[i]; q.t += dt; q.y += q.vy*dt; q.vy -= 22*dt; if (q.t < q.l) { fx.add(1, q.x, q.y, q.z, (R()-.5)*2, q.vy*.3, (R()-.5)*2, .05, .3, C('#ffd9a0'), 7, { grav: 6 }); continue; }
    shells.splice(i, 1); const n = 90*q.b*Math.max(.4, rate), in2 = R() < .5; for (let k = 0; k < n; k++) { const a = R()*6.283, z = R()*2-1, r = Math.sqrt(1-z*z), v = (in2 && k%3 === 0 ? 9 : 19)*(.92+R()*.16)*q.b; fx.add(1, q.x, q.y, q.z, Math.cos(a)*r*v, z*v, Math.sin(a)*r*v, .085, 1.1+R()*.8, in2 && k%3 === 0 ? C('#fff2d8') : q.c, 11, { drag: 1.5, grav: 5 }); } fx.flash(q.x, S.tk ? X.gate.y : 0, q.z, q.c, 5, 48, .7); SV.audio.sfx('crack'); }
}

/* ---------- удар по картинке: вспышка, расслоение цвета, покраснение ---------- */
const pu = X.pu = { f: 0, ca: 0, hurt: 0, c: C('#fff'), grey: 0 };
X.punch = (k, col, len) => { if (X.still) k *= .35; pu.f = Math.max(pu.f, k); pu.ca = Math.max(pu.ca, k*1.2); pu.d = 1/(len||.45); pu.c.copy(col&&col.isColor ? col : C(col||'#ffffff')).lerp(C('#fff'), .35); };
X.hurt = k => { pu.hurt = Math.min(1, pu.hurt+k); };
X.lens = (dt, o) => { pu.f = Math.max(0, pu.f-dt*(pu.d||2)); pu.ca = Math.max(0, pu.ca-dt*2); pu.hurt = Math.max(0, pu.hurt-dt*.9); pu.grey = lerp(pu.grey, o.wreck ? 1 : 0, 1-Math.exp(-dt*4)); return { flash: pu.f*pu.f*1.1, flashC: pu.c, sky: X.sky||0, ca: pu.ca+(o.boost ? .15 : 0), hurt: Math.max(pu.hurt, o.low||0), grey: pu.grey }; };

/* ---------- пьедестал: машины победителей падают на ступени по очереди ---------- */
const DUR = [2.9, 2.1, 2.1], HS = [1.5, 1.0, .62], DS = [0, 5.1, -5.1];
X.podium = (res, cup) => {
  X.clear(); const tk = S.tk, top = res.slice(0, 3).filter(x => x[4]); if (!top.length) return false;
  SV.rules.clearEnts(); const g = new T.Group(), s0 = tk.L-15, o = K.prop(), nb = K.board(), cars = [];
  top.forEach((x, i) => { const p = tk.at(s0+(i ? .9 : 0), DS[i]), h = HS[i], M = METAL[i], a = p.a+Math.PI, W = 3.7, D = 6, e2 = P(M.c, .3, 0, .42), body = P(M.c.clone().multiplyScalar(.5), i === 1 ? .22 : .3, 1, 0), dark = P('#0a0b0e', .16, .55); o.box(p.x,p.y-.6,p.z,a,W,h+.55,D,body); o.box(p.x,p.y+h-.06,p.z,a,W+.1,.07,D+.1,dark); const c = Math.cos(a), n = Math.sin(a), Q = (u, v) => [p.x+u*c+v*n, p.z-u*n+v*c];
    for (const [u, v, w, d] of [[0,D/2+.04,W+.12,.05],[0,-D/2-.04,W+.12,.05],[W/2+.04,0,.05,D],[-W/2-.04,0,.05,D]]) for (const y of [h-.13, .06]) { const [x2, z2] = Q(u, v); o.box(x2, p.y+y, z2, a, w, .05, d, e2); }
    const nh = Math.min(1.25, h*.82), nw = nh, F = (u, y) => { const [x2, z2] = Q(u, D/2+.07); return [x2, p.y+y, z2]; }, u0 = i/3, uv = [[u0,0],[u0+1/3,0],[u0+1/3,1],[u0,1]], yb = (h-nh)/2; nb.quad(F(-nw/2,yb),F(nw/2,yb),F(nw/2,yb+nh),F(-nw/2,yb+nh),[k => uv[k],[i]]);
    const e = SV.makeEnt('pod'+i, 'bot', x[1], clamp(x[2]|0,0,SV.CARS.length-1), clamp(x[3]|0,0,SV.COLORS.length-1)); e.lk = ((S.g.gr||[]).find(q => q[0] === x[0])||[])[6]|0; SV.place(e, tk, s0+(i ? .9 : 0), DS[i], 0); e.h = a+(i ? (i === 1 ? .32 : -.32) : .2); e.show = true; e.y0 = p.y+h; e.y = 400; e.air = true; e.st = i === 1 ? .5 : i ? -.5 : .35; SV.view.addCar(e); S.ents.push(e); cars.push({ e, i, p, y: p.y+h, M, row: x, on: false }); });
  const m = o.mesh(K.mats().prop, 1); m.castShadow = m.receiveShadow = true; const nm = nb.mesh(G.shader({ transparent: true, depthWrite: false, ...G.ADD, uniforms: { tN: { value: numT } }, vertexShader: 'attribute float aE; varying float vE; varying vec2 vQ; void main(){ vQ=uv; vE=aE; gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }', fragmentShader: `varying float vE; varying vec2 vQ; uniform sampler2D tN; void main(){ float t=texture2D(tN,vQ).r; vec3 c=vE<.5?vec3(1.,.72,.2):vE<1.5?vec3(.8,.9,1.):vec3(1.,.5,.2); c=c*t*1.3+vec3(1.)*pow(max(t,0.),4.)*.8; gl_FragColor=vec4(c,0.); }` }), 1); nm.frustumCulled = false; nm.renderOrder = 7; g.add(m, nm); scene.add(g);
  let prize = null; if (cup) { prize = trophy(); prize.position.set(cars[0].p.x, cars[0].y+2.05, cars[0].p.z); prize.visible = false; g.add(prize); }
  let t = .5; const shots = cars.slice().reverse().map(c => { const q = { c, a: t, b: t+DUR[c.i] }; t = q.b; return q; }); X.pod = { g, cars, shots, t0: now(), wide: t, s0, focus: cars[0].e, last: -1, cup: prize }; return X.pod;
};
X.skip = () => { const d = X.pod; if (d && now()-d.t0 < d.wide) { d.t0 = now()-d.wide; for (const c of d.cars) drop(c, true); } };
X.clear = () => { if (!X.pod) return; const g = X.pod.g; scene.remove(g); g.traverse(m => { if (m.geometry) m.geometry.dispose(); }); g.children[1].material.dispose(); X.pod = null; shells.length = later.length = 0; };
/* кубок чемпионата: чаша на ножке, две ручки, тёмное основание */
function trophy() {
  const o = K.prop(), g = P(C('#e0a020'), .24, 1), l = P(C('#ffd060'), .18, 1), d = P('#0b0c10', .25, .4), L = [[0,.34,.34],[.1,.34,.30],[.13,.2,.07],[.34,.06,.06],[.42,.11,.05],[.5,.09,.16],[.62,.3,.34],[.86,.38,.40],[1.12,.43,.43],[1.16,.45,.45]];
  for (let i = 0; i < L.length-1; i++) o.tube([0, L[i][0], 0], [0, L[i+1][0], 0], L[i][2], L[i+1][1], 28, i < 1 ? d : i === L.length-2 ? l : g); o.tube([0,1.15,0],[0,1.13,0],.45,.02,28,l); for (const s of [-1,1]) { let q = null; for (let i = 0; i <= 12; i++) { const a = -.5*Math.PI+i/12*Math.PI*1.15, p = [s*(.36+Math.cos(a)*.27), .84+Math.sin(a)*.24, 0]; if (q) o.tube(q, p, .032, .032, 8, g); q = p; } }
  const m = o.mesh(K.mats().prop, 1); m.castShadow = true; return m;
}
function drop(c, now2) { if (c.on) return; c.on = true; const e = c.e; e.vy2 = now2 ? 0 : -3; e.y = c.y+(now2 ? 0 : 5.2); }
function podium(dt) {
  const d = X.pod; if (!d) return; const t = now()-d.t0; for (const q of d.shots) if (t > q.a) drop(q.c, X.still);
  for (const c of d.cars) { const e = c.e; if (!c.on) continue; if (e.y > c.y || e.vy2 < 0) { e.vy2 -= 26*dt; e.y += e.vy2*dt; e.vy = e.vy2; e.air = true; if (e.y <= c.y) { const hit = !c.down; e.y = c.y; if (e.vy2 < -7) e.vy2 *= -.16; else { e.vy2 = 0; } if (hit) { c.down = true; fx.ring(e.x, c.y, e.z, c.M.c.clone().multiplyScalar(.22), 4.6, .6); fx.flash(e.x, 0, e.z, c.M.c, 3.2, 12, .6); fx.dust(e.x, c.y, e.z, .55); for (const s of [-1,1]) X.fountain(e.x+Math.cos(e.h)*s*2.3, c.y, e.z-Math.sin(e.h)*s*2.3, c.M.c, 46); X.confetti(e.x, c.y+2.4, e.z, 90, [c.M.c, C('#fff'), PINK], 6); SV.view.shake(c.i ? .5 : .85); X.punch(c.i ? .25 : .5, c.M.c, .5); SV.audio.sfx('medal', c.i); if (!c.i) for (let k = 0; k < 14; k++) X.after(.1+k*.55, () => rocket()); } } } else e.air = false; }
  if (d.cup) { const c = d.cars[0], q = d.cup; if (c.down) { q.visible = true; q.userData.t = (q.userData.t||0)+dt; const u = Math.min(1, q.userData.t/.7), k = X.still ? 1 : 1-Math.pow(1-u, 3); q.scale.setScalar(.2+.8*k); q.position.y = c.y+1.55+.5*k+(X.still ? 0 : Math.sin(q.userData.t*1.6)*.05); if (!X.still) q.rotation.y += dt*(.9+(1-u)*9); G.dyn.add(3, c.p.x-Math.sin(c.p.a)*2.4, c.p.z-Math.cos(c.p.a)*2.4, 5, 5, C('#ffe6b8'), .3, 0); if (!q.userData.b) { q.userData.b = 1; fx.flash(c.p.x, c.y+2.6, c.p.z, '#ffd98a', 7, 12, .7); } } }
  const w = d.wide+1; if (t > w && R() < dt*.55) rocket(); if (t > w && R() < dt*2.2) { const g = X.gate; X.confetti(g.x+(R()-.5)*18-Math.sin(g.a)*14, g.y+10, g.z+(R()-.5)*18-Math.cos(g.a)*14, 9, PARTY, 0); }
  for (const c of d.cars) { const p = c.p, f = Math.sin(p.a), z = Math.cos(p.a); G.dyn.add(3, p.x-f*5, p.z-z*5, 8, 8, c.M.c, .55, 0); G.dyn.add(3, p.x-f*3.4, p.z-z*3.4, 7, 7, C('#fff1dc'), c.on ? 1.15 : .3, 0); }
}
function rocket() { const g = X.gate, c = Math.cos(g.a), s = Math.sin(g.a), u = (R()-.5)*76, v = 34+R()*30; X.firework(g.x+u*c+v*s, g.y+4, g.z-u*s+v*c, PARTY[Math.floor(R()*5)], 1.25); }

/* ---------- постановочная камера: null, если нужна обычная ---------- */
const at = (s, d, y) => { const p = S.tk.at(s, d); return [p.x, p.y+y, p.z]; };
const tall = () => innerWidth < innerHeight;
X.cam = (t, me) => {
  if (SV.replay.on) return SV.replay.cam();
  if (X.pod) { const d = X.pod, k = t-d.t0, q = d.shots.find(z => k < z.b); if (q) { const u = clamp((k-q.a)/(q.b-q.a), 0, 1), e = q.c, sd = e.i === 2 ? -1 : 1, D = tall() ? 1.45 : 1; return { p: at(d.s0-(9.4-u*1.7)*D, DS[e.i]+sd*lerp(3.6, 1.2, ease(u)), HS[e.i]+lerp(.35, 1.0, u)), l: [e.p.x, e.y+.72+(k < q.a ? .4 : 0), e.p.z], fov: lerp(44, 37, ease(u))*(tall() ? 1.12 : 1), k: 1, cut: true }; }
    const u = k-d.wide, z = ease(clamp(u/2.6, 0, 1)), o = Math.sin(u*.22)*4.2; return { p: at(d.s0-lerp(10, tall() ? 23 : 17.5, z), o, lerp(1.5, 2.5, z)), l: at(d.s0+2, 0, lerp(2, tall() ? 3 : 4.2, z)), fov: lerp(40, tall() ? 58 : 50, z), k: 1, cut: true }; }
  if (S.phase !== 'race' || !me || X.still) return null; const rt = SV.rules.raceTime();
  // перед стартом: проезд вдоль решётки, потом облёт своей машины
  if (rt < -1.1) { const L = S.tk.L; if (rt < -4.2 && !S.tk.def.arena) { const u = clamp((rt+6)/1.8, 0, 1); return { p: at(L+6-u*12, lerp(-5.5, -1.2, u), .75+u*.5), l: at(L-22, lerp(1.5, 0, u), 1), fov: 46, k: 1 }; }
    const u = clamp((rt+4.2)/2.2, 0, 1), a = me.h+lerp(.55, 2.35, ease(u)), D = lerp(5, 6.2, u); return { p: [me.x+Math.sin(a)*D, me.y+lerp(.7, 1.7, u), me.z+Math.cos(a)*D], l: [me.x, me.y+.65, me.z], fov: lerp(40, 54, u), k: 1-ease(clamp((rt+2.3)/1.2, 0, 1)) }; }
  if (me.fin && X.fc && t < S.specAt) { const u = t-X.fc.t; return { p: X.fc.p, l: [me.x, me.y+.8, me.z], fov: lerp(58, 30, ease(clamp(u/2.4, 0, 1))), k: 1, cut: u < .1 }; }
  const e = SV.view.target(); if (e && e.wreck > 0) { const u = clamp((2.6-e.wreck)/2.6, 0, 1), a = e.h+2.4+u*1.5; return { p: [e.x+Math.sin(a)*12.5, Math.max(e.gy, e.y-1)+lerp(1.5, 3.4, u), e.z+Math.cos(a)*12.5], l: [e.x, e.y+.6, e.z], fov: 46, k: ease(clamp(u*7, 0, 1))*ease(clamp((1-u)*5, 0, 1)) }; }
  return null;
};
X.finishCam = me => { const sd = me.d > 0 ? -1 : 1; X.fc = { t: now(), p: at(50, sd*(S.tk.W-1.3), 1.05) }; };
X.reset = () => { SV.replay.reset(); X.fc = null; X.final = 0; bolt.at = 0; shells.length = later.length = 0; Object.assign(pu, { f: 0, ca: 0, hurt: 0, grey: 0 }); X.done = new Set(); };
X.update = (t, dt, cam) => { sky(dt, cam); finish(dt, t); if (S.phase === 'race') { X.done = X.done||new Set(); for (const e of S.ents) if (e.fin && !X.done.has(e.id)) { X.done.add(e.id); if ((S.g.md|0) < 2) X.cross(e, S.rank.indexOf(e)+1); } } podium(dt); party(dt); };
void mix; void v3;
})();
