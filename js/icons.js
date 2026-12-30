/* Семь ветров — значки бонусов: одни и те же линии в интерфейсе и на трассе */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx;
const D = SV.ICONS = [
  'M8 9h32M12 17h25M17 25h17M20 33h10M23 41h4',
  'M14 7 9 25M27 5l-6 22M40 9l-5 17M8 31a3 3 0 1 0 .1 0M20 34a4 4 0 1 0 .1 0M34 32a3 3 0 1 0 .1 0',
  'M24 21a3 3 0 1 0 .1 0M15 13a15 15 0 0 0 0 22M33 13a15 15 0 0 1 0 22M8 7a24 24 0 0 0 0 34M40 7a24 24 0 0 1 0 34',
  'M13 27a8 8 0 0 1 1-16 11 11 0 0 1 21 2 7 7 0 0 1 0 14M26 19l-8 12h10l-7 12',
  'M24 4v9M24 35v9M4 24h9M35 24h9M10 10l6 6M32 32l6 6M38 10l-6 6M16 32l-6 6M24 18a6 6 0 1 0 .1 0',
  'M4 17h24a6 6 0 1 0-6-6M4 25h34a6 6 0 1 1-6 6M4 33h15',
  'M24 6a18 18 0 1 0 .1 0M13 25c4-5 7-5 11 0s7 5 11 0',
  'M24 5c7 9 13 16 13 23a13 13 0 0 1-26 0c0-7 6-14 13-23zM24 21v13M17.5 27.5h13',
];
SV.icon = (i, c, w) => `<svg viewBox="0 0 48 48" fill="none" stroke="${c||'currentColor'}" stroke-width="${w||3}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${D[i]}"/></svg>`;
let at = null; const atlas = () => { if (at) return at; const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0,0,1024,512); x.strokeStyle = '#fff'; x.lineWidth = 4.2; x.lineCap = x.lineJoin = 'round'; D.forEach((d, i) => { x.setTransform(4,0,0,4,(i%4)*256+32,(i>>2)*256+32); x.stroke(new Path2D(d)); }); at = new T.CanvasTexture(c); at.anisotropy = 4; at.generateMipmaps = true; at.minFilter = T.LinearMipmapLinearFilter; return at; };
const vivid = SV.WINDS.map(w => { const c = G.C(w.col), h = {}; c.getHSL(h); return c.setHSL(h.h, Math.max(.8, h.s), .55); }); SV.vivid = vivid;
/* Пачка бонусов: значок в кольце энергии. Издали растёт, чтобы тип читался за сотню метров */
let mat = null; const material = () => mat || (mat = G.shader({ transparent: true, depthWrite: false, side: T.DoubleSide, ...G.ADD, uniforms: { tI: { value: atlas() }, uW: { value: vivid } },
  vertexShader: `attribute vec4 aP; attribute float aK; varying vec2 vQ; varying float vI,vS,vZ; void main(){ vQ=position.xy; vI=aK; vS=aP.w; vec4 m=svPlace(vec4(aP.xyz,1.)); float L=-m.z; vZ=clamp(L/34.,1.,2.7); vec2 q=position.xy*1.55*vZ*min(1.,aP.w*1.2); if(uPass>.5&&uPass<1.5) q.y=-q.y; else m.y+=(vZ-1.)*.9; m.xy+=q; gl_Position=projectionMatrix*m; }`,
  fragmentShader: `varying vec2 vQ; varying float vI,vS,vZ; uniform sampler2D tI; uniform vec3 uW[8]; void main(){ if(vS<.01) discard; if(uPass>.5&&uPass<1.5&&vW.y<vH) discard; int k=int(vI+.5); vec3 c=vec3(1.); for(int i=0;i<8;i++) if(i==k) c=uW[i];
   float r=length(vQ),a=atan(vQ.y,vQ.x); vec2 g=vQ/1.16; vec2 uv=(vec2(mod(float(k),4.),1.-floor(float(k)/4.))+clamp(g*.5+.5,0.,1.))*vec2(.25,.5); float in1=step(max(abs(g.x),abs(g.y)),1.);
   float ic=texture2D(tI,uv).r*in1,gl=texture2D(tI,uv,4.5).r*in1; float w=.79+.018*sin(a*3.+uT*3.+vI); float ring=exp(-pow((r-w)*30.,2.)); float arc=0.; for(int i=0;i<2;i++){ float f=float(i); float q=.80+.055*sin(a*(3.+f)+uT*(4.-f*7.)+vI*2.)+.02*sin(a*11.-uT*9.); arc+=exp(-pow((r-q)*38.,2.))*pow(.5+.5*sin(a*(1.+f)-uT*(3.+f)),3.); }
   float L=length(vW-cameraPosition); vec3 o=c*(ring*1.5+arc*2.4+exp(-r*r*3.2)*.20+gl*.9)+mix(c,vec3(1.),.62)*ic*3.4; o*=smoothstep(1.,.88,r)*min(1.,vS)*exp(-L*uFog.x*.6); gl_FragColor=vec4(o,0.); }` }));
SV.bonusMesh = n => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3)); g.setIndex([0,1,2,0,2,3]); const P = new T.InstancedBufferAttribute(new Float32Array(n*4),4), Kd = new T.InstancedBufferAttribute(new Float32Array(n),1); g.setAttribute('aP', P); g.setAttribute('aK', Kd); g.instanceCount = n; const m = new T.Mesh(g, material()); m.frustumCulled = false; m.layers.set(2); m.renderOrder = 8; m.userData.set = (i, x, y, z, s, k) => { P.setXYZW(i, x, y, z, s); Kd.setX(i, k); P.needsUpdate = Kd.needsUpdate = true; }; return m; };
})();
