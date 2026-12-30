/* Семь ветров — взрывы и удары бонусов: объёмный огонь, обломки, молнии с неба, ударная волна */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, { clamp, lerp } = SV, R = Math.random, C = h => new T.Color(h), F = SV.FX.prototype, rate = Math.max(.35, G.Q.parts/1600);
const MIR = 'if(uPass>.5&&uPass<1.5&&vW.y<vH) discard;', SOOT = C('#1c1b1d'), FIRE = C('#ff7a26'), DUST = C('#8f8a82'), WHITE = C('#ffffff'), HUE = SV.FX.HUE;
const plane = new T.PlaneGeometry(2, 2); plane.userData.shared = true;

/* Огненный шар: луч идёт сквозь облако шума. Жар остывает от белого к оранжевому, потом остаётся дым, подсвеченный улицей */
const ball = () => G.shader({ transparent: true, depthWrite: false, depthTest: true, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
  uniforms: { uP: { value: new T.Vector3() }, uR: { value: 1 }, uA: { value: 0 }, uSd: { value: 0 }, uTint: { value: C('#ff7a26') } },
  vertexShader: `uniform vec3 uP; uniform float uR; varying vec3 vRo; void main(){ vec3 ro=cameraPosition; if(uPass>.5&&uPass<1.5) ro.y=2.*svHt(uP.xz)-ro.y; vRo=ro; vec3 d=normalize(uP-ro),r=normalize(cross(d,vec3(0.,1.,0.))),u=cross(r,d); vec3 w=uP-d*uR*.6+(r*position.x+u*position.y)*uR*1.42; gl_Position=projectionMatrix*svPlace(vec4(w,1.)); }`,
  fragmentShader: `varying vec3 vRo; uniform vec3 uP,uTint; uniform float uR,uA,uSd;
  float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
  float v3n(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fb(vec3 p){ return v3n(p)*.55+v3n(p*2.1+3.7)*.28+v3n(p*4.3+9.1)*.17; }
  void main(){ if(uPass>1.5) discard; ${MIR} vec3 rd=normalize(vW-vRo),oc=(vRo-uP)/uR; float b=dot(oc,rd),q=b*b-dot(oc,oc)+1.35; if(q<0.) discard; q=sqrt(q); float t0=max(-b-q,.05),t1=-b+q; if(t1<t0) discard; const int N=${[8, 15, 22, 30][G.tier]}; float dt=(t1-t0)/float(N),t=t0+dt*svH1(gl_FragCoord.xy*.013+fract(uT)); vec3 col=vec3(0.); float al=0.;
   vec3 amb=svStat(uP.xz)*.10+svDyn(uP.xz)*.04+uAmbU*2.2; amb*=.55/(1.+2.2*max(amb.r,max(amb.g,amb.b))); float cool=uA; for(int i=0;i<N;i++){ vec3 p=oc+rd*t; float r=length(p); vec3 s=p*2.1+uSd+vec3(0.,-uA*2.2,0.); float n=fb(s+fb(s*1.7)*.9); float d=smoothstep(.0,.42,1.02-r-(1.-n)*(.62+.45*uA)+.06); float gy=p.y*uR+uP.y-vH; d*=smoothstep(-.1,.7,gy);
     if(d>.002){ float heat=clamp((n-.36)*2.5*(1.25-r*.55)-cool*1.9+.52,0.,1.3); vec3 em=mix(uTint*.9,vec3(1.,.62,.20),smoothstep(.25,.7,heat)); em=mix(em,vec3(1.,.93,.74),smoothstep(.75,1.2,heat)); em*=pow(max(heat,0.),2.6)*4.6; float dens=d*(3.4-1.5*cool)*dt*1.9; dens*=1.-smoothstep(.62,1.,uA); vec3 sm=amb*(.35+.65*clamp(p.y*.6+.5,0.,1.))*vec3(.30,.29,.30); float a=1.-exp(-dens*2.); col+=(1.-al)*a*(em+sm); al+=(1.-al)*a; if(al>.97) break; } t+=dt; }
   if(al<.004) discard; float L=length(vW-cameraPosition),f=exp(-L*uFog.x*.8); gl_FragColor=vec4(col*f,al*f); }` });
/* k — размер, tint — оттенок краёв */
F.boom = function (x, y, z, k, tint, o) {
  o = o||{}; const L = this.vol = this.vol||[]; if (L.length > 4) { const q = L.shift(); this.g.remove(q.m); q.m.material.dispose(); }
  const m = new T.Mesh(plane, ball()), u = m.material.uniforms; m.frustumCulled = false; m.layers.set(2); m.renderOrder = 9; u.uSd.value = R()*40; if (tint) u.uTint.value.copy(tint); this.g.add(m); L.push({ m, u, x, y: y+.5*k, z, k, t: 0, L: 1.5+.55*k, sm: 0 });
  const c = (tint||FIRE).clone().lerp(C('#ffb066'), .5); this.flash(x,y,z,C('#ffd9a8'),17*k,20+12*k,.2); this.flash(x,y,z,c,9*k,20+10*k,.95); this.ring(x, y, z, C('#ff9a50').multiplyScalar(.45), 8*k, .4); this.dust(x, y, z, 14.6*k); this.decal(x, y, z, 2.6*k+R(), 0, 9, null);
  this.sparks(x, y+.3, z, 56*k*rate, 19*k, 0, 0, C('#ffc070')); this.embers(x, y, z, 34*k*rate, k); if (!o.clean) this.debris(x, y, z, Math.round((o.n||5)*Math.max(.6, rate)*k), k);
};
// мина или снаряд рвётся сам: тот же шар поменьше
F.explode = function (x, y, z, col, k) { this.boom(x, y, z, .7*(k||1), C(col), { n: 3 }); };
F.embers = function (x, y, z, n, k) { for (let i = 0; i < n; i++) { const a = R()*6.283, v = 1+R()*5*k; this.add(1, x+Math.cos(a)*R()*k, y+.5+R()*k, z+Math.sin(a)*R()*k, Math.cos(a)*v, 3+R()*6*k, Math.sin(a)*v, .018+R()*.02, 1.2+R()*1.6, FIRE, 9+R()*9, { drag: 1.3, grav: 1.6 }); } };
/* пыль кольцом по земле, r — радиус */
F.dust = function (x, y, z, r) { const k = r/14.6, n = 20*rate*Math.max(.7, k); for (let i = 0; i < n; i++) { const a = i/n*6.283+R()*.2, v = 9+R()*7; this.add(0, x+Math.cos(a), y+.25, z+Math.sin(a), Math.cos(a)*v*k, .5+R()*.6, Math.sin(a)*v*k, .45, .6+R()*.5, DUST, .17, { grow: 2.2*k, drag: 2.6 }); } };
// горящие обломки тянут за собой огонь и дым, скачут по дороге
F.debris = function (x, y, z, n, k) { const L = this.deb = this.deb||[]; for (let i = 0; i < n && L.length < 22; i++) { const a = R()*6.283, v = (5+R()*9)*Math.sqrt(k); L.push({ x, y: y+.8, z, vx: Math.cos(a)*v, vy: 7+R()*8*k, vz: Math.sin(a)*v, f: y+.1, t: 0, L: .9+R()*.8, s: .7+R()*.5 }); } };
/* молния с неба до дороги */
F.bolt = function (x, y, z, col) {
  const c = col ? (col.clone ? col : C(col)) : HUE[3], u = { uK: { value: 0 }, uSd: { value: R()*50 }, uP: { value: new T.Vector3(x, y, z) }, uC: { value: c } }, m = new T.Mesh(plane, G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD, uniforms: u,
    vertexShader: 'uniform vec3 uP; varying vec2 vQ; void main(){ vQ=vec2(position.x,position.y*.5+.5); vec3 d=normalize(vec3(uP.x-cameraPosition.x,0.,uP.z-cameraPosition.z)),r=vec3(-d.z,0.,d.x); gl_Position=projectionMatrix*svPlace(vec4(uP+r*position.x*9.+vec3(0.,vQ.y*62.,0.),1.)); }',
    fragmentShader: `varying vec2 vQ; uniform float uK,uSd; uniform vec3 uC; float n1(float x,float s){ return svN(vec2(x,s+uSd))-.5; } float ln(float y,float s){ return (n1(y*6.,s)*1.1+n1(y*19.,s+4.)*.34+n1(y*61.,s+9.)*.10)*smoothstep(0.,.05,y); } void main(){ if(uPass>1.5) discard; ${MIR} float y=vQ.y,s=floor(uT*18.)*.37; float w=9.*abs(vQ.x-ln(y,s)); float b=exp(-w*w*70.)*9.+exp(-w*2.4)*1.1; for(int i=0;i<3;i++){ float f=float(i),y0=.22+.22*f; if(y<y0){ float q=9.*abs(vQ.x-(ln(y0,s)+(ln(y,7.+f*3.)-ln(y0,7.+f*3.))+(y0-y)*(f*1.1-1.)*1.3)); b+=(exp(-q*q*150.)*3.+exp(-q*3.5)*.25)*smoothstep(y0-.2,y0,y); } } b+=exp(-y*70.)*exp(-vQ.x*vQ.x*30.)*3.; gl_FragColor=vec4((uC*b+vec3(.8,.88,1.)*b*b*.03)*uK*smoothstep(1.,.75,y),0.); }` }));
  m.frustumCulled = false; m.layers.set(2); m.renderOrder = 9; this.g.add(m); (this.bolts = this.bolts||[]).push({ m, u, t: 0 }); this.flash(x,y,z,C('#cfe0ff'),26,26,.16); this.flash(x,y,z,c,14,20,.5); this.sparks(x,y,z,34*rate,14,0,0,C('#bcd2ff')); this.ring(x,y,z,c,5.5,.45); this.dust(x,y,z,8.8); this.decal(x, y, z, 1.8, 0, 6, null);
};
// ледяные осколки
F.shards = function (x, y, z, col, vx, vz) { vx = vx||0; vz = vz||0; for (let i = 0; i < 40*rate; i++) { const a = R()*6.283, v = 4+R()*12; this.add(1, x, y+.7+R()*.5, z, vx*.5+Math.cos(a)*v, 2+R()*8, vz*.5+Math.sin(a)*v, .03+R()*.03, .3+R()*.6, i%3 ? HUE[1] : WHITE, 6+R()*8, { grav: 15, drag: .8, floor: y+.05 }); } for (let i = 0; i < 7*rate; i++) this.smoke(x+(R()-.5), y+.7, z+(R()-.5), vx*.4+(R()-.5)*4, 1+R()*2, vz*.4+(R()-.5)*4, .4, .6+R()*.4, C('#cfd2d8'), .3, 2.2); this.flash(x,y,z,HUE[1],20,14,.4); this.ring(x, y, z, HUE[1], 4, .45); this.decal(x, y, z, 1.7, 0, 5, null); };
// вихрь ремонта поднимается вокруг машины
F.helix = function (x, y, z, vx, vz, col = HUE[7]) { for (let i = 0; i < 60*rate; i++) { const a = i*.42, h = i/60; this.add(1, x+Math.cos(a)*2, y+.1+h*1.2, z+Math.sin(a)*2, vx-Math.sin(a)*7-Math.cos(a)*2, 2.4+h*3, vz+Math.cos(a)*7-Math.sin(a)*2, .024, .45+h*.6, col, 9, { drag: .8 }); } };
F.blast = function (x, y, z, own) { this.boom(x, y, z, own ? 1.05 : 1.35, FIRE, { n: 8 }); for (let i = 0; i < 9*rate; i++) this.smoke(x+(R()-.5)*1.5, y+1+R(), z+(R()-.5)*1.5, (R()-.5)*2, 2.5+R()*2.5, (R()-.5)*2, .9, 1.8+R()*1.2, SOOT, .55, 3.2); if (this.heard) this.heard(x, z, 1.3); };
const upd = F.update, clr = F.clear;
F.update = function (t, dt, cam, dir, wind) {
  for (const q of this.vol||[]) { q.t += dt; const k = q.t/q.L, r = q.k*(1.5+3.3*(1-Math.exp(-q.t*4.2))+q.t*.5); q.u.uP.value.set(q.x, q.y+r*.42+q.t*q.t*.7, q.z); q.u.uR.value = r; q.u.uA.value = Math.min(1, k); if (k < .5) G.dyn.add(3, q.x, q.z, 11+9*q.k, 11+9*q.k, FIRE, 9*q.k*(1-k*2)*(.8+R()*.4), 0); }
  if (this.vol) this.vol = this.vol.filter(q => { if (q.t < q.L) return true; this.g.remove(q.m); q.m.material.dispose(); return false; });
  for (const q of this.bolts||[]) { q.t += dt; q.u.uK.value = q.t < .09 ? 1 : q.t < .14 ? .15 : Math.max(0, 1-(q.t-.14)/.34); }
  if (this.bolts) this.bolts = this.bolts.filter(q => { if (q.t < .5) return true; this.g.remove(q.m); q.m.material.dispose(); return false; });
  for (const q of this.deb||[]) { q.t += dt; q.vy -= 19*dt; q.x += q.vx*dt; q.y += q.vy*dt; q.z += q.vz*dt; if (q.y < q.f) { q.y = q.f; q.vy *= -.38; q.vx *= .6; q.vz *= .6; if (Math.abs(q.vy) > 1.5) this.sparks(q.x, q.y, q.z, 5, 5); } const k = 1-q.t/q.L; if (R() < dt*70*rate) this.add(0, q.x, q.y, q.z, q.vx*.15, .8+R(), q.vz*.15, .16*q.s, .55+R()*.5, SOOT, .5*k, { grow: 1.1, drag: 1.5 }); for (let i = 0; i < 2; i++) this.add(1, q.x, q.y, q.z, q.vx*.7+(R()-.5)*2, q.vy*.7+R()*2, q.vz*.7+(R()-.5)*2, .05*q.s, .16, FIRE, 12*k+2, {}); G.dyn.add(3, q.x, q.z, 3.4, 3.4, FIRE, 2.4*k, 0); }
  if (this.deb) this.deb = this.deb.filter(q => q.t < q.L);
  upd.call(this, t, dt, cam, dir, wind);
};
F.clear = function () { for (const l of [this.vol||[], this.bolts||[]]) for (const q of l) { this.g.remove(q.m); q.m.material.dispose(); } this.vol = []; this.bolts = []; this.deb = []; clr.call(this); };
void clamp; void lerp;
})();
