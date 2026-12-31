/* Семь ветров — машины: модели, краска с лаком, стёкла, фары, подвеска */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, { clamp, lerp } = SV;
const M = {};   // разобранные модели
SV.loadCars = async tick => { const L = new T.GLTFLoader(); L.setMeshoptDecoder(T.MeshoptDecoder); await Promise.all(SV.CARS.map(async c => { const g = await L.loadAsync(`assets/cars/${c.key}.glb`), m = M[c.key] = { info: JSON.parse(g.scene.userData.car), p: {} }; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) { const a = o.geometry; if (a.attributes._aux) { a.setAttribute('aAux', a.attributes._aux); a.deleteAttribute('_aux'); } m.p[o.name] = { g: a, m: o.matrixWorld.clone() }; } }); tick(); })); };

const FH = `uniform vec3 uPaint,uLamp; uniform vec2 uFlake; uniform float uDmg,uMinR; varying vec4 vAux; varying vec3 vO; float svK,svP0,svLit,svSc,svSnow; vec3 svDn;
vec3 svR3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)-.5; }`;
const F = {
  color_fragment: `svK=floor(vAux.w*8.+.5); svP0=step(.5,svK)*step(svK,1.5); svAO=clamp(vAux.x*1.08,0.,1.); diffuseColor.rgb=mix(vColor.rgb,uPaint,svP0); svLit=vO.x>0.&&uDmg>.42?step(.86,svN(vec2(uT*11.,3.)))*.6:1.;
   { float a=svN(vO.zy*2.1+vO.x*1.3)*.55+svN(vO.zx*5.3+vO.y*4.)*.28+svN(vec2(vO.z*2.,(vO.y+vO.x*.6)*46.))*.17; svSc=step(.02,uDmg)*smoothstep(.80-.42*uDmg,.86-.40*uDmg,a); float so=uDmg*uDmg*smoothstep(.35,.75,svN(vO.zx*1.3+7.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.08,.078)+.07*svN(vO.zy*30.),svSc*svP0); diffuseColor.rgb*=1.-.75*so; }
   if(svK>5.5&&svK<6.5){ vec2 q=floor(vec2(vO.x+vO.y,vO.z+vO.y)*70.); diffuseColor.rgb*=.75+.6*mod(q.x+q.y,2.); }
   // решётки — чёрные соты: вдали сливаются в ровный тёмный цвет, поэтому не рябят
   if(svK>7.5){ vec3 gn=abs(cross(dFdx(vO),dFdy(vO))); vec2 q=(gn.x>max(gn.y,gn.z)?vO.zy:gn.y>gn.z?vO.xz:vO.xy)*44.,fq=fwidth(q); q.x*=1.1547; q.y+=.5*mod(floor(q.x),2.); q=abs(fract(q)-.5); float hx=abs(max(q.x*1.5+q.y,q.y*2.)-1.); diffuseColor.rgb=mix(vec3(.010),mix(vec3(.045),vec3(.0015),smoothstep(.10,.24,hx)),smoothstep(.6,.2,max(fq.x,fq.y))); }
   // металлик темнеет к краю силуэта, как настоящая краска с алюминиевой пудрой
   if(svP0>.5){ float nv=abs(dot(normalize(vNormal),normalize(vViewPosition))); diffuseColor.rgb*=mix(.56,1.07,nv); }
   // зимой на крыше, капоте и багажнике лежит снег
   svSnow=0.; if(uSnow>0.&&svK<1.5){ vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); svSnow=uSnow*svP0*smoothstep(.6,.97,wn.y)*(.10+.62*smoothstep(.30,.85,svN(vO.xz*2.6)*.45+svN(vO.xz*9.)*.30+svN(vO.xz*70.)*.25))*(1.-uDmg); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.83,.88),svSnow); }`,
  roughnessmap_fragment: 'float roughnessFactor=max(uMinR,vAux.y); if(svP0>.5) roughnessFactor=mix(uFlake.y,.62,max(svSc,uDmg*.35)); roughnessFactor=mix(roughnessFactor,.8,svSnow);',
  metalnessmap_fragment: 'float metalnessFactor=mix(vAux.z,uFlake.x,svP0);',
  // металлик: мелкие хлопья чуть качают нормаль под лаком, вблизи они искрят
  normal_fragment_maps: 'if(svP0>.5){ vec3 fw=fwidth(vO); float fd=smoothstep(.0048,.0012,max(fw.x,max(fw.y,fw.z))); if(fd>.01) normal=normalize(normal+svR3(floor(vO*420.))*.05*fd); }\nsvDn=nonPerturbedNormal; if(uWet>.01&&svP0>.5&&uDmg<.8){ vec3 fq=fwidth(vO); float fd=smoothstep(.0046,.0016,max(fq.x,max(fq.y,fq.z))); if(fd>.01){ float hh=0.; for(int k=0;k<2;k++){ vec3 p=vO*(k==0?62.:118.)+float(k)*5.3,c=floor(p),o=svR3(c+.5); vec3 d=fract(p)-.5-o*.5; float r=length(d)/(.16+.24*fract(o.x*7.3+.5)); hh+=sqrt(max(0.,1.-r*r))*step(.62,fract(o.y*5.1+.5))*(k==0?.0036:.0018); } vec3 sp=-vViewPosition,sx=dFdx(sp),sy=dFdy(sp),r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1); vec3 g=sign(dt)*(dFdx(hh)*r1+dFdy(hh)*r2); svDn=normalize(abs(dt)*svDn-g*.75*fd*uWet); normal=normalize(abs(dt)*normal-g*.5*fd*uWet); } }',
  // лак чуть волнистый («апельсиновая корка»): блики вблизи живые, а не зеркальные
  clearcoat_normal_fragment_begin: 'vec3 clearcoatNormal=svDn; if(svP0>.5){ float op=smoothstep(9.,2.,length(vViewPosition))*.45; clearcoatNormal=normalize(svDn+(vec3(svN(vO.xy*34.),svN(vO.yz*34.+3.),svN(vO.zx*34.+7.))-.5)*.03*op); }',
  emissivemap_fragment: `if(svK>1.5&&svK<5.5){ if(svK<2.5) totalEmissiveRadiance=vec3(1.,.97,.92)*(.05+uLamp.x*13.*svLit); else if(svK<3.5) totalEmissiveRadiance=vec3(.82,.92,1.)*(.05+uLamp.x*5.*svLit); else { vec3 lq=fwidth(vO)*80.; vec2 lc=fract(vO.xy*80.)-.5; float lk=mix(1.,1.45*smoothstep(.55,.12,length(lc)),smoothstep(1.2,.35,max(lq.x,lq.y))); totalEmissiveRadiance=(svK<4.5?vec3(1.,.014,.008)*(.06+uLamp.y*mix(1.,1.9,uNight)+uLamp.z*3.6):vec3(1.,.014,.008)*(.04+uLamp.y*.22+uLamp.z*10.))*lk; } diffuseColor.rgb*=.4; }`,
  lights_physical_fragment: '#include <lights_physical_fragment>\nmaterial.clearcoat*=svP0*(1.-.9*svSc)*(1.-.35*uDmg)*(1.-svSnow); material.clearcoatRoughness=.045;',
  aomap_fragment: '',
};
// самый лёгкий уровень: без блёсток, капель и волны лака, их при мелкой картинке не видно
if (G.Q.bare) { F.normal_fragment_maps = 'svDn=nonPerturbedNormal;'; F.clearcoat_normal_fragment_begin = 'vec3 clearcoatNormal=svDn;'; }
const carMat = color => { const c = new T.Color(color), h = {}; c.getHSL(h); const metal = h.s < .15 ? .62 : .5, m = new T.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: .045 }); m.defines.SV_CAR = 1;
  m.userData.uni = { uPaint: { value: c.multiplyScalar(h.l > .85 ? .78 : .92) }, uLamp: { value: new T.Vector3(1,1,0) }, uFlake: { value: new T.Vector2(metal, .34) }, uDmg: { value: 0 }, uMinR: { value: .04 } };
  return G.mat(m, { key: 'car', full: true, vh: 'attribute vec4 aAux; varying vec4 vAux; varying vec3 vO; uniform float uDmg; float dh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float dn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z); }', fh: FH, v: { begin_vertex: '#include <begin_vertex>\nvAux=aAux; vO=(modelMatrix*vec4(position,1.)).xyz; { mat3 mr=mat3(normalize(modelMatrix[0].xyz),normalize(modelMatrix[1].xyz),normalize(modelMatrix[2].xyz)); vO=(vO-modelMatrix[3].xyz)*mr; if(uDmg>.01){ vec3 dc=vO-vec3(0.,.55,clamp(vO.z,-1.1,1.1)); float da=smoothstep(.40,.80,dn(vO*1.9+3.))*.20*uDmg+(dn(vO*6.)-.35)*.05*uDmg; da*=smoothstep(1.02,.74,vO.y); svOff=vec4(mr*(-normalize(dc+1e-4)*da),0.); } }' }, f: F }); };
let wheelM; const wheelMat = () => wheelM || (wheelM = carMat('#888888'), wheelM.userData.uni.uMinR.value = .34, wheelM);
let glass; const glassMat = () => glass || (glass = (() => { const m = new T.MeshPhysicalMaterial({ color: '#04060a', roughness: .03, metalness: 0, transparent: true, opacity: 1, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }); return G.mat(m, { key: 'glass', f: { out: 'float svFr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.); diffuseColor.a=mix(.72,.98,svFr); vec3 gs=totalSpecular*1.5; gs/=1.+1.7*max(gs.r,max(gs.g,gs.b))*(1.-svFr); vec3 outgoingLight=totalDiffuse+gs/diffuseColor.a;' } }); })());
SV.carMat = c => carMat(c);
// лучи фар в дымке: два открытых конуса, ярче у фары, гаснут к концу и днём
let beamM; const beamMat = () => beamM || (beamM = G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD,
  vertexShader: 'varying vec2 vU; varying vec3 vN2; void main(){ vU=uv; vN2=normalize(normalMatrix*normal); gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }',
  fragmentShader: 'varying vec2 vU; varying vec3 vN2; void main(){ if(uPass>.5) discard; float t=1.-vU.y; vec3 V=normalize((viewMatrix*vec4(vW-cameraPosition,0.)).xyz); float e=.3+.7*abs(dot(normalize(vN2),V)); float k=pow(1.-t,1.7)*smoothstep(0.,.05,t)*e; float n=.7+.6*svN(vW.xz*.35+vW.y*.4+uT*.25); float L=length(vW-cameraPosition); k*=smoothstep(1.5,5.,L)*exp(-L*uFog.x*.8); gl_FragColor=vec4(vec3(1.,.93,.82)*k*n*.07*uNight*(1.+min(uFog.x*260.,1.2)),0.); }' }));
SV.beamMat = beamMat;
const beam = (front, half) => { const parts = [-1,1].map(u => { const g = new T.CylinderGeometry(.11, 3.3, 17, 14, 1, true).rotateX(-Math.PI/2).translate(0, 0, 8.5).rotateX(.05).translate(u*(half-.32), .64, front-.2); return g; }), g = T.mergeGeometries(parts); parts.forEach(q => q.dispose()); const m = new T.Mesh(g, beamMat()); m.renderOrder = 8; m.layers.set(0); m.visible = false; return m; };
const mesh = (q, mat, cast) => { const m = new T.Mesh(q.g, mat); m.matrixAutoUpdate = false; m.matrix.copy(q.m); m.castShadow = !!cast; m.receiveShadow = true; m.layers.set(2); return m; };

SV.makeCar = (car, color) => {
  const key = SV.CARS[car].key, d = M[key], P = d.p, I = d.info, root = new T.Group(), body = new T.Group(), mat = carMat(color); root.add(body);
  const hi = mesh(P.body, mat), lo = mesh(P.body_1, mat, true), sh = mesh(P.body_1, shadowOnly(), true), gl = mesh(P.glass, glassMat()); gl.renderOrder = 3; gl.receiveShadow = false; hi.layers.set(0); sh.layers.set(0); sh.receiveShadow = false; body.add(hi, lo, sh, gl);
  const wheels = []; I.ax.forEach((z, i) => [1,-1].forEach(s => { const p = new T.Group(), q = new T.Group(), n = i ? 'rear' : 'front', side = new T.Group(); p.position.set(s*I.tr[i], I.r[i], z); if (s < 0) side.rotation.y = Math.PI;
    const wm = wheelMat(), a = mesh(P[n]||P.front, wm), b = mesh(P[n+'_1']||P.front_1, wm, true), c = mesh(P[n+'_cal']||P.front_cal, wm); a.layers.set(0); q.add(a, b); side.add(q, c); p.add(side); root.add(p); wheels.push({ p, q, a, b, s, front: !i, r: I.r[i], y: I.r[i], z, sus: 0 }); }));
  const bb = P.body.g.boundingBox || (P.body.g.computeBoundingBox(), P.body.g.boundingBox), b2 = bb.clone().applyMatrix4(P.body.m);
  root.userData = { body, wheels, hi, lo, sh, mat, lamp: mat.userData.uni.uLamp.value, spinA: 0, roll: 0, pitch: 0, sy: 0, sv: 0, lod: -1, info: I, half: [(b2.max.x-b2.min.x)/2-.12, (b2.max.z-b2.min.z)/2-.1], front: b2.max.z, rear: b2.min.z };
  // выхлопные трубы нужны огню турбо; у машины без труб берём два места под бампером
  if (!I.ex) I.ex = [1,-1].map(s => [s*.5, .36, b2.min.z+.05, .045]);
  if (G.tier) { const b = beam(b2.max.z, (b2.max.x-b2.min.x)/2-.12); body.add(b); root.userData.beam = b; }
  SV.carLod(root, 0); return root;
};
/* Слои: 0 — только основной кадр, 1 — мир (кадр, отражение, окружение), 2 — кадр и отражение, 3 — кадр и окружение, 4 — только отражение.
   Вблизи рисуем подробную модель, а в тени и в отражении всегда лёгкую */
let so; const shadowOnly = () => so || (so = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
SV.carLod = (o, l) => { const u = o.userData; if (u.lod === l) return; u.lod = l; const near = l === 0, L = near ? 4 : 2; u.hi.visible = u.sh.visible = near; u.lo.layers.set(L); for (const w of u.wheels) { w.a.visible = near; w.b.layers.set(L); } };

/* поза: кузов качается на подвеске, колёса остаются на дороге */
SV.poseCar = (o, e, dt, t) => {
  const u = o.userData, sp = Math.hypot(e.vx, e.vz), vf = e.vx*Math.sin(e.h)+e.vz*Math.cos(e.h), h = Math.min(dt, .05);
  o.position.set(e.x, e.y, e.z); u.spinA = e.spin > 0 ? (1-e.spin/(e.spin0||1))*Math.PI*4 : 0;
  const pitch = e.air ? -Math.atan2(e.vy, Math.max(20, sp))*.7 : -Math.atan(e.slope||0)*Math.cos(e.h-(e.ta||0));
  u.gp = lerp(u.gp||0, pitch, 1-Math.exp(-dt*9)); o.rotation.order = 'YXZ'; o.rotation.set(u.gp, e.h+u.spinA, 0);
  const acc = (vf-(u.vf||0))/Math.max(dt, .004); u.vf = vf;
  u.roll = lerp(u.roll, clamp((e.yaw||0)*vf*.0014, -.085, .085), 1-Math.exp(-dt*7)); u.pitch = lerp(u.pitch, clamp(-acc*.0014, -.048, .04), 1-Math.exp(-dt*6));
  // пружина кузова: приземление и перегибы дороги
  const vy = e.air ? e.vy : 0; if (u.air && !e.air) u.sv -= clamp(-(u.vy||0)*.16, .2, 2.4); u.air = e.air; u.vy = vy; u.sv += (-(u.sy-(e.air ? .05 : 0))*210-u.sv*17)*h; u.sy = clamp(u.sy+u.sv*h, -.085, .07);
  const off = !e.show && SV.game && SV.game.tk && Math.abs(e.d||0) > SV.game.tk.W+SV.game.tk.wide(e.s||0), buzz = Math.sin(t*47+e.x)*Math.min(off ? .012 : .0035, sp*.0003);
  u.body.rotation.set(u.pitch, 0, u.roll); u.body.position.y = u.sy+buzz;
  for (const w of u.wheels) { w.q.rotation.x += vf*dt/w.r*w.s; if (w.front) w.p.rotation.y = lerp(w.p.rotation.y, -(e.st||0)*.44, 1-Math.exp(-dt*12)); w.p.position.y = w.y-(e.air ? .055 : 0)+(off ? Math.sin(t*31+w.z*3+w.s)*.012*Math.min(1, sp/20) : 0); }
  { const D = u.mat.userData.uni.uDmg, w = e.wreck > 0 ? 1 : e.hp == null ? 0 : clamp((1-e.hp/SV.CARS[e.car].hp)*1.05, 0, 1)*.9; D.value = w < D.value-.05 ? w : lerp(D.value, w, 1-Math.exp(-dt*8)); u.lamp.x = e.wreck > 0 ? 0 : 1; if (e.wreck > 0) { o.rotation.z = Math.sin(Math.min(1, e.wreck/2.6)*Math.PI*2)*.9*Math.min(1, (e.y-e.gy)*1.4); } }
  u.lamp.z = lerp(u.lamp.z, e.braking ? 1 : 0, 1-Math.exp(-dt*22));
};
/* призрак рекорда: та же машина из одного света. Сначала пишем только глубину, чтобы сквозь борт не просвечивали дальние стенки */
let gd; SV.makeGhost = (car, col) => {
  const o = SV.makeCar(car, '#ffffff'), u = o.userData, c = new T.Color(col), fade = { value: 1 }; if (u.beam) { u.body.remove(u.beam); u.beam.geometry.dispose(); u.beam = null; } u.body.remove(u.sh); u.body.remove(u.body.children.find(m => m.renderOrder === 3)); u.sh = { visible: true };
  gd = gd || G.shader({ colorWrite: false, vertexShader: 'void main(){ gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }', fragmentShader: 'void main(){ if(uPass>.5) discard; gl_FragColor=vec4(0.); }' });
  const m = G.shader({ transparent: true, depthWrite: false, depthFunc: T.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...G.ADD, uniforms: { uC: { value: c }, uK: fade }, vertexShader: 'varying vec3 vN2; void main(){ vN2=normalize(normalMatrix*normal); gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); }',
    fragmentShader: 'varying vec3 vN2; uniform vec3 uC; uniform float uK; void main(){ if(uPass>.5) discard; vec3 V=normalize((viewMatrix*vec4(vW-cameraPosition,0.)).xyz); float f=1.-abs(dot(normalize(vN2),V)); float s=smoothstep(.2,.8,.5+.5*sin(vW.y*34.-uT*5.)); vec3 c=mix(uC,vec3(1.),.35*f*f)*(.05+.055*s+.85*pow(f,2.4)); gl_FragColor=vec4(c*uK*exp(-length(vW-cameraPosition)*uFog.x*.5),0.); }' });
  const L = []; o.traverse(q => { if (q.isMesh) L.push(q); }); for (const q of L) { const d = new T.Mesh(q.geometry, gd); d.matrixAutoUpdate = false; d.matrix.copy(q.matrix); d.renderOrder = 4; d.layers.mask = q.layers.mask; q.add(d); d.matrix.identity(); q.material = m; q.renderOrder = 4.5; q.castShadow = q.receiveShadow = false; }
  // подробная модель не нужна: призрака почти не видно вблизи
  u.hi.visible = false; u.lo.layers.set(0); for (const q of u.lo.children) q.layers.set(0); for (const w of u.wheels) { w.a.visible = false; w.b.layers.set(0); for (const q of w.b.children) q.layers.set(0); } u.lod = 9; u.fade = fade; return o;
};
SV.freeCar = o => { o.userData.mat.dispose(); if (o.userData.beam) o.userData.beam.geometry.dispose(); };
})();
