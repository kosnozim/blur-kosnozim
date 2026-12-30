/* Семь ветров — значки бонусов: одни и те же линии в интерфейсе и на трассе */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx;
const D = SV.ICONS = [
  'M5 14V5h9M34 5h9v9M43 34v9h-9M14 43H5v-9M12 14h24M16 21h17M20 28h11M23 35h4', // смерч в прицеле: сам находит цель
  'M24 41V8M17 15l7-7 7 7M9 43V21M4 26l5-5 5 5M39 43V21M34 26l5-5 5 5', // три стрелы: три прямых выстрела
  'M24 19a5 5 0 1 0 .1 0M24 12V3M19.5 7.5 24 3l4.5 4.5M24 36v9M19.5 40.5 24 45l4.5-4.5M12 24H3M7.5 19.5 3 24l4.5 4.5M36 24h9M40.5 19.5 45 24l-4.5 4.5', // стрелы наружу: отталкивает всех вокруг
  'M28 4 10 27h12l-4 17 20-25H26z', // молния
  'M24 13a11 11 0 1 0 .1 0M24 13V4M24 35v9M13 24H4M35 24h9M16.2 16.2 10 10M31.8 31.8 38 38M31.8 16.2 38 10M16.2 31.8 10 38M24 22a2 2 0 1 0 .1 0', // мина
  'M21 15h20M41 10v17M41 22h-8.5A13 13 0 1 1 21 15M21.0 26.4Q22.5 22.0 28.1 24.2M22.5 27.5Q27.2 27.6 26.8 33.6M21.9 29.3Q23.3 33.7 17.5 35.2M20.1 29.3Q16.3 32.0 13.1 26.9M19.5 27.5Q15.7 24.7 19.6 20.1', // турбина: ускорение
  'M24 4 40 9v13c0 11-7 18-16 22C15 40 8 33 8 22V9zM16.5 24l5.5 5.5 10-11', // щит
  'M41.1 11.8 34.5 18.5 29.5 13.5 36.2 6.9A10 10 0 0 0 22.9 20.2L11.1 31.9A3.5 3.5 0 0 0 16.1 36.9L27.8 25.1A10 10 0 0 0 41.1 11.8Z', // гаечный ключ: ремонт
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
