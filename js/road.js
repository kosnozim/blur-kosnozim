/* Семь ветров — мокрая дорога: трещины, следы шин, разметка, лужи, отражения, тени под машинами */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, { clamp, lerp, smooth } = SV;
const tx = SV.tex = {}, LOAD = ['asphalt','concrete','rock','grass','salt','bark'];
SV.TEXN = 22;
SV.loadTex = tick => { const L = new T.TextureLoader(), one = (k, f, srgb) => L.loadAsync('assets/tex/'+f).then(t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = G.aniso; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; tx[k] = t; tick(); });
  return Promise.all([...LOAD.flatMap(k => [one(k+'A', k+'_a.jpg', true), one(k+'N', k+'_n.jpg'), one(k+'R', k+'_r.jpg')]), one('roadM', 'road_m.jpg'), one('leaf', 'leaf.webp', true), one('smoke', 'smoke.webp'), one('water', 'water_n.jpg')]); };

/* следы шин и пятна в координатах трассы: по горизонтали путь, по вертикали смещение */
function marks(track) {
  const W = track.W+1, w = Math.min(4096, G.maxTex), h = 256, c = document.createElement('canvas'), x = c.getContext('2d'), r = SV.rng(track.L*3|0), N = track.N, L = track.L; c.width = w; c.height = h; x.fillStyle = '#000'; x.fillRect(0,0,w,h); x.lineCap = 'round';
  const K = Array.from({ length: N }, (_, i) => { let a = 0; for (let j = -7; j <= 7; j++) a += track.k[(i+j+N)%N]; return a/15; }), lane = i => { let a = 0; for (let j = -10; j <= 10; j++) a += clamp(K[(i+j*2+N*2)%N]*34, -1, 1); return a/21*track.W*.5; }, Y = d => (d/(2*W)+.5)*h, X = s => s/L*w, px = h/(2*W);
  const line = (s0, len, d0, wob, al, wd) => { for (const off of [-.82,.82]) { x.strokeStyle = `rgba(255,255,255,${al})`; x.lineWidth = Math.max(1, wd*px); for (const k of [0,-L,L]) { x.beginPath(); for (let q = 0; q <= len; q += 5) { const s = s0+q, i = Math.floor(track.wrap(s)/track.ds)%N; x.lineTo(X(s+k), Y(lane(i)+d0+off+Math.sin(q*.02+wob)*.5)); } x.stroke(); } } };
  for (let i = 0; i < 130; i++) line(r()*L, 60+r()*260, (r()-.5)*track.W*.7, r()*6, .035+r()*.045, .26);
  // торможение перед поворотами и занос внутри них: следы гуще
  for (let i = 0; i < N; i += 3) if (Math.abs(K[i]) > .009) { const s = i*track.ds; if (r() < .8) line(s-30-r()*30, 25+r()*55, (r()-.5)*5, r()*6, .09+r()*.12, .24); }
  for (let i = 0; i < 8; i++) { const q = SV.gridSlot(track, i); for (const o of [-.8,.8]) { x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = .27*px; x.beginPath(); x.moveTo(X(q.s-1), Y(q.d+o)); x.lineTo(X(q.s+7+r()*6), Y(q.d+o)); x.stroke(); } }
  const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.anisotropy = G.aniso; t.colorSpace = T.NoColorSpace; return t;
}

const FH = `varying vec2 vS; varying float vHot; uniform sampler2D tA,tN,tR,tM,tK,uMirT; uniform vec4 uRd; uniform vec3 uShA; uniform vec2 uRes; uniform float uMirL; uniform vec4 uCA[8],uCB[8]; uniform vec3 uCL[8]; uniform int uCn;
float rRo,rPud,rOcc,rLsh; vec3 rN;
// круги от капель: три слоя клеток, в каждой своя капля и свой такт
vec2 rRip(vec2 p){ vec2 n=vec2(0.); for(int i=0;i<3;i++){ float k=float(i); vec2 q=p*(1.9+k*.8)+k*13.7,c=floor(q),f=fract(q)-.5; float h=svH1(c+k*7.),t=fract(uT*(1.1+h*.5)+h*9.); vec2 d=f-(vec2(svH1(c+3.1),svH1(c+9.7))-.5)*.42; float r=length(d),w=r-t*.34; n+=d/max(r,.01)*sin(w*62.)*exp(-w*w*700.)*(1.-t)*smoothstep(.5,.4,r); } return n; }`;
const F = {
  map_fragment: `
  vec2 P=vW.xz; float ad=abs(vS.y),W=uRd.x,sh=smoothstep(W-.02,W+.25,ad),mx=smoothstep(.36,.64,svN(P*.13)); float cd=length(cameraPosition-vW);
  vec2 u1=P/3.6,u2=P.yx/5.3+.37; vec3 al=mix(texture2D(tA,u1).rgb,texture2D(tA,u2).rgb,mx); vec3 rr=mix(texture2D(tR,u1).rgb,texture2D(tR,u2).rgb,mx),n1=mix(texture2D(tN,u1).rgb,texture2D(tN,u2).rgb,mx)*2.-1.;
  vec3 ms=texture2D(tM,P/14.).rgb; float big=texture2D(tM,P.yx/47.+.31).b; float hgt=rr.b;
  al*=.82+.36*svN(P*.045+7.);
  // заплаты свежего асфальта
  { vec2 c=vec2(floor(vS.x/9.),floor((vS.y+W)/(W*.5))); float h=svH1(c+3.7); if(h>.9&&sh<.5){ vec2 f=vec2(fract(vS.x/9.),fract((vS.y+W)/(W*.5))); vec2 e=smoothstep(vec2(.04,.05),vec2(.05,.065),f)*smoothstep(vec2(.04,.05),vec2(.05,.065),1.-f); float m=e.x*e.y; al*=mix(1.,.62,m); vec2 g=smoothstep(vec2(.03),vec2(.045),f)*smoothstep(vec2(.03),vec2(.045),1.-f); al*=mix(1.,.45,g.x*g.y-m); } }
  float crk=ms.r,tar=ms.g*(1.-sh); al*=1.-.75*crk; al=mix(al,vec3(.012),tar*.85); float rub=texture2D(tK,vec2(vS.x/uRd.y,vS.y/(2.*(W+1.))+.5)).r*(1.-sh); al*=1.-.72*clamp(rub,0.,1.);
  al=mix(al,uShA*(.6+.8*hgt)*(.7+.6*svN(P*.6)),sh*uRd.z);
  // разметка: краска стёрта там, где выступает камень
  float fw=fwidth(vS.y)*.75+.004; float ln=1.-smoothstep(.09,.09+fw,abs(ad-(W-.7))); float cc=W>12.?W/3.:0.; float ds=1.-smoothstep(.08,.08+fw,abs(ad-cc)); ds*=step(fract(vS.x/12.),.42); ln=max(ln,ds);
  if(vS.x<9.||vS.x>uRd.y-60.){ float s=vS.x<9.?vS.x:vS.x-uRd.y; if(s>0.&&s<2.7&&ad<W-1.){ vec2 q=floor(vec2(s/.9,(vS.y+W)/((W*2.)/18.))); ln=mod(q.x+q.y,2.); } }
  float kb=vHot*step(W-1.05,ad)*(1.-sh); float worn=smoothstep(.10,.42,hgt+svN(P*2.3)*.5-.15-rub*.25); ln*=worn*(1.-crk);
  if(kb>.02){ float st=step(.5,fract(vS.x/2.6)); vec3 kc=mix(vec3(.42,.018,.012),vec3(.5),st); al=mix(al,kc*(.55+.45*worn),kb*(.35+.6*worn)); ln*=1.-kb; }
  al=mix(al,vec3(.55,.54,.5),ln*.82);
  // вода: копится в колеях и у обочины
  float rut=exp(-pow((ad-W*.36)/(W*.11),2.))*.05,lvl=ms.b*.42+big*.62+rut+smoothstep(W-2.2,W+.2,ad)*.11*(1.-smoothstep(W+.4,W+3.,ad))-ln*.02+crk*.05;
  rPud=smoothstep(-.015,.055,lvl-uRd.w-hgt*.055); float film=smoothstep(-.16,.02,lvl-uRd.w);
  al*=mix(.66,.42,max(film,.35)); al=mix(al,al*.55,rPud);
  rRo=mix(mix(.50,.27,film)+(rr.g-.75)*.35+rub*.05-tar*.12,.028,rPud); rRo=mix(rRo,min(rRo+.12,.75),sh*uRd.z*(1.-rPud));
  float nk=mix(1.,.05,rPud)*smoothstep(120.,8.,cd); rN=normalize(vec3(n1.x*nk,1.,-n1.y*nk)); if(rPud>.02){ rN.xz+=(vec2(svN(P*3.1+uT*.7),svN(P.yx*3.3-uT*.6))-.5)*.012*rPud; }
  if(uWet>.01&&cd<46.) rN.xz+=rRip(P)*uWet*(.16*rPud+.035*film)*smoothstep(46.,7.,cd);
  // контакт с машинами: мягкая тень днища, плотная под колёсами и тень от ближайшего фонаря
  rOcc=1.; rLsh=1.; for(int i=0;i<8;i++){ if(i>=uCn) break; vec4 A=uCA[i],B=uCB[i]; vec2 q=P-A.xy; if(dot(q,q)>90.) continue; vec2 p=vec2(q.x*A.w-q.y*A.z,q.x*A.z+q.y*A.w),b=abs(p)-B.xy; float up=1./(1.+B.z*5.); float d=length(max(b+.18,0.)); rOcc*=1.-.93*exp(-d*d*(9.*up+1.))*up;
   vec2 w=abs(p)-vec2(B.x-.12,B.w); rOcc*=1.-.75*exp(-dot(w,w)*vec2(16.,9.).x)*up; vec2 o=uCL[i].xy; vec2 qs=q-o*.5; p=vec2(qs.x*A.w-qs.y*A.z,qs.x*A.z+qs.y*A.w); vec2 oo=abs(vec2(o.x*A.w-o.y*A.z,o.x*A.z+o.y*A.w))*.5; d=length(max(abs(p)-B.xy-oo+.35,0.)); rLsh*=1.-uCL[i].z*(1.-smoothstep(0.,.9+B.z*.4,d)); }
  diffuseColor.rgb=al; svAO=rOcc*mix(1.,rr.r,.6);`,
  roughnessmap_fragment: 'float roughnessFactor=rRo;', metalnessmap_fragment: 'float metalnessFactor=0.;',
  normal_fragment_maps: `{ vec3 gn=normalize(inverseTransformDirection(normal,viewMatrix)); vec3 wn=normalize(gn+vec3(rN.x,0.,rN.z)*1.0); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`,
  aomap_fragment: '',
  env: `{ vec3 wn=inverseTransformDirection(geometryNormal,viewMatrix),V=normalize(cameraPosition-vW); iblIrradiance+=svIrr(wn)*svAO; vec3 gs=svStat(P)*rLsh,gd=svDyn(P); gd/=1.+.55*max(gd.r,max(gd.g,gd.b)); irradiance+=(gs*1.25+gd*2.7)*svAO;
   vec3 R=reflect(-V,normalize(mix(vec3(0.,1.,0.),wn,.22))); R.y=max(R.y,.015); vec3 env=svRad(R,rRo)*mix(.35,1.,rOcc);
   #ifdef SV_MIR
   if(uPass<.5){ vec2 su=gl_FragCoord.xy/uRes; su.y=1.-su.y; vec2 nn=(wn.xz-inverseTransformDirection(nonPerturbedNormal,viewMatrix).xz); vec3 cx=vec3(viewMatrix[0].x,0.,viewMatrix[2].x); float sx=dot(vec3(nn.x,0.,nn.y),cx),sy=dot(nn,normalize(vec2(V.x,V.z)+1e-4)); float sc=clamp(9./cd,.12,1.); su+=vec2(sx*.10,-sy*.20)*sc;
    float hgt0=textureLod(uMirT,su,3.).a; float far=1.-smoothstep(.3,1.,hgt0); float ro2=rRo*mix(.45,1.,far); float lod=ro2*(uMirL-2.2),st=ro2*.085; vec4 a=vec4(0.); float j=svH1(gl_FragCoord.xy*.013)-.5;
    for(int i=-3;i<=3;i++){ float f=float(i)+j*.8,w=exp(-f*f*.22); a+=textureLod(uMirT,su+vec2(0.,f*st),lod)*w; } a/=3.62; float cov=smoothstep(.0,.24,a.a); env=env*(1.-cov)+a.rgb; }
   #endif
   radiance+=env; }`,
};
SV.buildRoad = (track, look) => {
  const g = new T.Group(), W = track.W, sub = 3, rows = track.N*sub, st = track.L/rows, D = [-(W+4.8),-W,-W*.5,0,W*.5,W,W+4.8], nc = D.length, pos = new Float32Array((rows+1)*nc*3), nor = new Float32Array(pos.length), sd = new Float32Array((rows+1)*nc*2), hot = new Float32Array((rows+1)*nc), idx = [];
  for (let i = 0; i <= rows; i++) { const s = i*st, a = track.at(s, 0), sl = (track.at(s+4, 0).y-track.at(s-4, 0).y)/8, il = 1/Math.hypot(1, sl); let k = 0; for (let j = -2; j <= 2; j++) k = Math.max(k, Math.abs(track.k[(a.i+j+track.N)%track.N])); const ht = smooth(.0075, .0095, k);
    const X = track.wide(s); for (let c = 0; c < nc; c++) { const p = track.at(s, D[c]+Math.sign(D[c])*X*Math.min(1, Math.abs(D[c])/W)), o = (i*nc+c); pos.set([p.x,p.y,p.z], o*3); nor.set([-Math.sin(a.a)*sl*il, il, -Math.cos(a.a)*sl*il], o*3); sd.set([s,D[c]], o*2); hot[o] = ht; if (i < rows && c < nc-1) idx.push(o,o+nc,o+1,o+1,o+nc,o+nc+1); } }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos,3)); geo.setAttribute('normal', new T.BufferAttribute(nor,3)); geo.setAttribute('aS', new T.BufferAttribute(sd,2)); geo.setAttribute('aHot', new T.BufferAttribute(hot,1)); geo.setIndex(idx);
  const mk = marks(track), V = () => Array.from({ length: 8 }, () => new T.Vector4()), uni = { tA: { value: tx.asphaltA }, tN: { value: tx.asphaltN }, tR: { value: tx.asphaltR }, tM: { value: tx.roadM }, tK: { value: mk }, uRd: { value: new T.Vector4(W, track.L, look.dirt, look.wet) }, uShA: { value: new T.Color(look.shoulder) }, uCA: { value: V() }, uCB: { value: V() }, uCL: { value: Array.from({ length: 8 }, () => new T.Vector3()) }, uCn: { value: 0 } };
  const m = new T.MeshStandardMaterial({ roughness: .5 }); if (G.Q.mir) m.defines.SV_MIR = 1; m.userData.uni = uni; G.mat(m, { key: 'road'+(G.Q.mir ? 1 : 0), vh: 'attribute vec2 aS; attribute float aHot; varying vec2 vS; varying float vHot;', fh: FH, v: { begin_vertex: '#include <begin_vertex>\nvS=aS; vHot=aHot;' }, f: F });
  const mesh = new T.Mesh(geo, m); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.layers.set(3); g.add(mesh);
  // машины на дороге: положение, размеры, ближайший фонарь
  const lamps = look.lampPos || [];
  return { group: g, uni, cars(ents) { let n = 0; for (const e of ents) { if (n >= 8 || !e.mesh) continue; const u = e.mesh.userData, h = e.h+u.spinA, i = n++; uni.uCA.value[i].set(e.x, e.z, Math.sin(h), Math.cos(h)); uni.uCB.value[i].set(u.half[0], u.half[1], Math.max(0, e.y-e.gy), Math.abs(u.info.ax[0]));
      let b = 1e9, L = null; for (const q of lamps) { const d = (q.x-e.x)**2+(q.z-e.z)**2; if (d < b) { b = d; L = q; } } const o = uni.uCL.value[i]; if (L) { const k = 1.05/(L.h-1.05), d = Math.sqrt(b); o.set((e.x-L.x)*k, (e.z-L.z)*k, .72*smooth(30, 9, d)); } else o.set(0,0,0); } uni.uCn.value = n; },
    dispose() { geo.dispose(); m.dispose(); mk.dispose(); } };
};
})();
