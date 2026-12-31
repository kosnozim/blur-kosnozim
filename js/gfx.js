/* Семь ветров — картинка: рендер, свет, блики, постобработка.

   Как устроен ночной свет:
   - фонари и неон запекаются один раз в карту освещённости (вид сверху), поэтому их может быть хоть сотня;
   - фары, стоп-сигналы и вспышки ветров каждый кадр рисуются во вторую такую же карту вокруг игрока;
   - обе карты читает любой материал, так что вспышка освещает и дорогу, и отбойники, и машины;
   - кузова отражают живую кубическую карту окружения; дорога и вода мир не отражают: это отдельный полный кадр, он съедал плавность.
   Проходы (uPass): 0 — главный кадр и зеркало заднего вида, 2 — окружение.

   Чтобы игра не дёргалась:
   - число точек на экране ограничено (px), на больших мониторах картинка чуть мельче и растянута;
   - дальние тени и окружение обновляются через кадр-другой, вблизи тень живая;
   - шейдер, собранный однажды, не выбрасывается (G.shader), а всё, что появится в гонке, рисуется один раз заранее (G.prime);
   - если кадров всё равно мало, картинка сама отступает по шагам (G.ease) и помнит это до следующего раза. */
(function () {
'use strict';
const SV = window.SV, T = THREE, { clamp, lerp } = SV;
const q = new URLSearchParams(location.search).get('q'), coarse = matchMedia('(pointer:coarse)').matches;
let pick = -1; try { pick = JSON.parse(localStorage.getItem('sv.q')||'-1'); } catch (e) { /* хранилище закрыто */ }
/* С чего начать. 0: браузер рисует самим процессором (soft) или графика совсем старая; 1: графика внутри процессора; 2: отдельная видеокарта. «Ультра» включают сами.
   Если «средняя» не потянула даже с самой мелкой картинкой, это помнит sv.low, и дальше игра начинает с «быстрой» */
let soft = false;
const card = () => { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)), l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
  if (/SwiftShader|llvmpipe|Basic Render|Software/i.test(n)) { soft = true; return 0; } if (/[^U]HD Graphics(?! *(P?[4-6]\d\d\b|4[246]00|P4[67]00|[56]\d\d\d))/i.test(n) || +localStorage.getItem('sv.low') > Date.now()) return 0;
  return /Intel(?!.*Arc)|Mali|Adreno|Radeon(\(TM\))? (Vega|Graphics|HD|R[2-7])|GeForce (MX|G?T? ?[2-9]\d0M?\b)/i.test(n) ? 1 : 2; } catch (e) { return 1; } };
const auto = card(), tier = q != null ? clamp(q|0, 0, 3) : pick >= 0 ? Math.min(3, pick|0) : coarse ? 1 : auto;
/* pr и px — потолок чёткости: точек на пиксель и миллионов точек на кадр; p0 — с чего начать, pm — меньше не делать; cube — окружение, грань раз в cn кадров; shn — раз в сколько кадров рисуется тень: вблизи, дальше, вдали */
const Q = [
  { lite: true, bare: true, pr: 1, px: 1.3, p0: soft ? .16 : .8, pm: soft ? .09 : .2, cube: 64, cn: 3, csm: 0, sm: 0, shn: [], ao: false, smaa: false, bl: 5, blur: 0, dyn: 192, glow: 768, lod: 0, parts: 500, far: 420 },
  { lite: true, pr: 1.6, px: 2.1, p0: coarse ? 1.3 : 1.05, pm: .36, cube: 128, cn: 2, csm: 2, sm: 1024, shn: [1,3], ao: false, smaa: true, bl: 6, blur: 6, dyn: 256, glow: 1024, lod: 1, parts: 900, far: 620 },
  { pr: 1.6, px: 2.4, p0: 2.4, pm: .5, cube: 256, cn: 2, csm: 3, sm: 2048, shn: [1,2,3], ao: true, smaa: true, bl: 7, blur: 8, dyn: 384, glow: 1536, lod: 3, parts: 1600, far: 900 },
  { pr: 2, px: 4.2, p0: 4.2, pm: .8, cube: 512, cn: 1, csm: 3, sm: 3072, shn: [1,1,2], ao: true, smaa: true, bl: 8, blur: 12, dyn: 512, glow: 2048, lod: 3, parts: 2600, far: 1100 },
][tier];
const G = SV.gfx = { tier, Q, soft, mp: Q.p0, ms: 0, C: h => new T.Color(h), ADD: { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor } };

const v4 = (a, b, c, d) => new T.Vector4(a, b, c, d), v3 = (a, b, c) => new T.Vector3(a, b, c);
const black = new T.DataTexture(new Uint8Array([0,0,0,255]), 1, 1); black.needsUpdate = true;
const u = G.u = {
  uT: { value: 0 }, uPass: { value: 0 }, uGlow: { value: black }, uGlowB: { value: v4(0,0,1,1) }, uHt: { value: black }, uHt0: { value: 0 },
  uDyn: { value: black }, uDynB: { value: v4(0,0,1,1) }, uCube: { value: null }, uCubeL: { value: Math.log2(Q.cube)-1 },
  uAmbU: { value: v3(.02,.03,.05) }, uAmbH: { value: v3(.03,.03,.04) }, uAmbD: { value: v3(.01,.01,.012) },
  uFog: { value: v4(.0012,.02,0,.05) }, uFogC: { value: v3(.02,.03,.05) }, uMoonD: { value: v3(0,1,0) },
  uWet: { value: 0 },
  // время суток и года: 1 — ночь, огни горят в полную силу; снег 0..1; цвет листвы для двух сортов деревьев
  uNight: { value: 1 }, uSnow: { value: 0 }, uLeafA: { value: v3(1.5,1.6,1.4) }, uLeafB: { value: v3(2.2,1.9,1.3) },
};

/* ---------- общие куски шейдеров ---------- */
G.VH = `
uniform sampler2D uHt; uniform vec4 uGlowB; uniform float uHt0,uPass; varying vec3 vW; varying vec2 vHI; vec4 svOff=vec4(0.);
#define vH vHI.x
#define vIn vHI.y
float svHt(vec2 p){ return texture2D(uHt,(p-uGlowB.xy)*uGlowB.zw).r+uHt0; }
float svIn(vec2 p){ return texture2D(uHt,(p-uGlowB.xy)*uGlowB.zw).g; }
// vH — высота дороги под точкой, vIn — насколько точка внутри тоннеля
vec4 svPlace(vec4 w){ vW=w.xyz; vec2 hh=${Q.bare ? 'texelFetch(uHt,ivec2(clamp((w.xz-uGlowB.xy)*uGlowB.zw,0.,.999)*vec2(textureSize(uHt,0))),0)' : 'texture2D(uHt,(w.xz-uGlowB.xy)*uGlowB.zw)'}.rg; vH=hh.r+uHt0; vIn=hh.g*smoothstep(8.2,7.2,w.y-vH); return viewMatrix*w; }
`;
G.FH = `
uniform float uT,uPass,uCubeL,uWet,uNight,uSnow; uniform vec3 uLeafA,uLeafB; uniform sampler2D uGlow,uDyn; uniform vec4 uGlowB,uDynB,uFog; uniform vec3 uFogC,uAmbU,uAmbH,uAmbD,uMoonD; uniform samplerCube uCube; varying vec3 vW; varying vec2 vHI;
#define vH vHI.x
#define vIn vHI.y
float svH1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float svN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(svH1(i),svH1(i+vec2(1,0)),f.x),mix(svH1(i+vec2(0,1)),svH1(i+vec2(1,1)),f.x),f.y); }
vec3 svStat(vec2 p){ return texture2D(uGlow,(p-uGlowB.xy)*uGlowB.zw).rgb; }
vec3 svDyn(vec2 p){ vec2 v=(p-uDynB.xy)*uDynB.zw,e=smoothstep(vec2(0.),vec2(.08),v)*smoothstep(vec2(0.),vec2(.08),1.-v); vec3 c=texture2D(uDyn,v).rgb*(e.x*e.y); return c/(1.+max(c.r,max(c.g,c.b))*.06); }
float svL(vec3 c){ return dot(c,vec3(.3,.5,.2)); }
// свет фонарей и вспышек: сторона света берётся из перепада яркости карты
${Q.lite ? `vec3 svGlow(vec3 w,vec3 n){ float h=max(0.,w.y-vH),fh=1.-.94*smoothstep(7.,17.,h),fd=exp(-h*.3),side=1.-abs(n.y); if(side<.3) return (svStat(w.xz)*fh+svDyn(w.xz)*fd)*(.3+.7*max(n.y,0.));
  vec3 a=svStat(w.xz+n.xz*3.),b=svStat(w.xz-n.xz*3.); float k=(svL(a)-svL(b))/(svL(a)+svL(b)+.02); return (mix(a,b,.2)*fh+svDyn(w.xz+n.xz*2.2)*fd)*mix(.35+.65*max(n.y,0.),clamp(.42+k*.75,.06,1.),side); }
vec3 svGlowFull(vec3 w,vec3 n){` : 'vec3 svGlow(vec3 w,vec3 n){'}
  float h=max(0.,w.y-vH); vec3 s=svStat(w.xz),d=svDyn(w.xz); vec3 r=s*(1.-.94*smoothstep(7.,17.,h))+d*exp(-h*.3);
  float side=1.-abs(n.y); if(side>.08){ vec3 a=svStat(w.xz+n.xz*3.)+svDyn(w.xz+n.xz*2.2)*exp(-h*.3),b=svStat(w.xz-n.xz*3.)+svDyn(w.xz-n.xz*2.2)*exp(-h*.3);
    float k=(svL(a)-svL(b))/(svL(a)+svL(b)+.02); r=mix(r,a*(1.-.94*smoothstep(7.,17.,h)),side*.6); return r*mix(.35+.65*max(n.y,0.),clamp(.42+k*.75,.06,1.),side); }
  return r*(.3+.7*max(n.y,0.)); }
vec3 svIrr(vec3 n){ return mix(mix(uAmbH,uAmbD,clamp(-n.y*1.4,0.,1.)),uAmbU,clamp(n.y,0.,1.))*3.1416*(1.-.9*vIn); }
vec3 svRad(vec3 r,float ro){ return textureLod(uCube,r,ro*uCubeL).rgb*(1.-.6*vIn); }
vec3 svFog(vec3 c,vec3 w){ vec3 v=w-cameraPosition; float L=length(v),hy=max(0.,min(w.y,cameraPosition.y)-vH);
  float od=L*uFog.x*exp(-hy*uFog.y)+uFog.z*L*.075; float f=1.-exp(-od); vec3 g=uFogC*(1.+1.6*pow(max(0.,dot(v/L,uMoonD)),6.)); g+=${Q.bare ? 'vec3(0.)' : 'svStat(w.xz)'}*uFog.w*exp(-max(0.,w.y-vH)*.16); g=mix(g,vec3(.26,.31,.36),min(1.,uFog.z)*.55); return mix(c,g,f); }
`;
const VP = `
vec4 svP=vec4(transformed,1.);
#ifdef USE_INSTANCING
 svP=instanceMatrix*svP;
#endif
vec4 mvPosition=svPlace(modelMatrix*svP+svOff); gl_Position=projectionMatrix*mvPosition;
`;
const ENV = Q.bare ? `
{ vec3 wn=inverseTransformDirection(geometryNormal,viewMatrix),wv=inverseTransformDirection(geometryViewDir,viewMatrix); iblIrradiance+=svIrr(wn)*svAO; irradiance+=svGlow(vW,wn)*svAO;
  #ifdef USE_CLEARCOAT
   clearcoatRadiance=svRad(reflect(-wv,wn),.12)*mix(svAO,1.,.25); radiance=clearcoatRadiance*.7;
  #else
   if(material.roughness<.45) radiance=svRad(reflect(-wv,wn),material.roughness); else radiance=svIrr(wn)*.3;
  #endif
}
` : `
#include <lights_fragment_maps>
{ vec3 wn=inverseTransformDirection(geometryNormal,viewMatrix); iblIrradiance+=svIrr(wn)*svAO; irradiance+=svGlow(vW,wn)*svAO;
  vec3 wv=inverseTransformDirection(geometryViewDir,viewMatrix); vec3 rr=normalize(mix(reflect(-wv,wn),wn,material.roughness*material.roughness)); float so=mix(svAO,1.,.25);
  radiance+=svRad(rr,material.roughness)*so;
  #ifdef USE_CLEARCOAT
   vec3 cn=inverseTransformDirection(geometryClearcoatNormal,viewMatrix); clearcoatRadiance+=svRad(reflect(-wv,cn),material.clearcoatRoughness)*so;
  #endif
}
`;
/* Короткий расчёт света для графики внутри процессора: тот же свет, но без двойных слоёв, лишних выборок и смешения теней.
   Кузова в «средней» считаются полностью: они занимают мало точек, а смотрят именно на них */
const LB = `
vec3 geometryPosition=-vViewPosition,geometryNormal=normal,geometryViewDir=normalize(vViewPosition),geometryClearcoatNormal=vec3(0.),iblIrradiance=vec3(0.),irradiance=vec3(0.),radiance=vec3(0.),clearcoatRadiance=vec3(0.);
#ifdef USE_CLEARCOAT
 geometryClearcoatNormal=clearcoatNormal;
#endif
#if NUM_DIR_LIGHTS > 0
{ vec3 L=directionalLights[0].direction; float nl=dot(geometryNormal,L); if(nl>0.){ float sh=1.;
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1 && defined(CSM_CASCADES)
  if(receiveShadow){ float z=vViewPosition.z/(shadowFar-cameraNear);
   if(z<CSM_cascades[0].y) sh=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias,1.,vDirectionalShadowCoord[0]);
   else if(z<CSM_cascades[1].y) sh=mix(getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,1.,directionalLightShadows[1].shadowBias,1.,vDirectionalShadowCoord[1]),1.,smoothstep(.8,1.,z)); }
 #endif
 vec3 H=normalize(L+geometryViewDir),c=directionalLights[0].color*(nl*sh); float nh=max(dot(geometryNormal,H),0.),lh=max(dot(L,H),.32),a=material.roughness*material.roughness,d=nh*nh*(a*a-1.)+1.,k=.25/(lh*lh);
 reflectedLight.directDiffuse+=c*material.diffuseColor*RECIPROCAL_PI; reflectedLight.directSpecular+=c*material.specularColor*(a*a*RECIPROCAL_PI/(d*d)*k/(material.roughness+.5));
 #ifdef USE_CLEARCOAT
  nh=max(dot(geometryClearcoatNormal,H),0.); a=material.clearcoatRoughness*material.clearcoatRoughness; d=nh*nh*(a*a-1.)+1.; clearcoatSpecularDirect+=c*material.clearcoatF0*(a*a*RECIPROCAL_PI/(d*d)*k/(material.clearcoatRoughness+.5));
 #endif
}}
#endif
`, LE = `
{ vec2 fb=DFGApprox(geometryNormal,geometryViewDir,material.roughness); vec3 sp=material.specularColor*fb.x+material.specularF90*fb.y;
 reflectedLight.indirectDiffuse+=(irradiance+iblIrradiance)*material.diffuseColor*(1.-sp)*RECIPROCAL_PI; reflectedLight.indirectSpecular+=radiance*sp;
 #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect+=clearcoatRadiance*EnvironmentBRDF(geometryClearcoatNormal,geometryViewDir,material.clearcoatF0,material.clearcoatF90,material.clearcoatRoughness);
 #endif
}
`;
// на самом краю кадра видеосистема изредка отдаёт «не число»; свечение и отражения разнесли бы его чёрным блоком на пол-экрана
const END = `
gl_FragColor.rgb=clamp(svFog(gl_FragColor.rgb,vW),0.,6e4); if(isnan(gl_FragColor.r+gl_FragColor.g+gl_FragColor.b)) gl_FragColor.rgb=vec3(0.);
#ifdef SV_CAR
gl_FragColor.a=0.;
#endif
`;
/* Подключает материал three к общему свету. o: {key, uni, vh, fh, v:{chunk:код}, f:{chunk:код}} */
G.mat = (m, o) => {
  o = o || {}; if (G.csm) { G.csm.setupMaterial(m); m.addEventListener('dispose', () => G.csm.shaders.delete(m)); } const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    if (base) base.call(m, s, r); Object.assign(s.uniforms, u, o.uni, m.userData.uni);
    let v = s.vertexShader.replace('#include <common>', '#include <common>\n'+G.VH+(o.vh||'')).replace('#include <project_vertex>', VP);
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\n'+G.FH+(o.fh||'')).replace('void main() {', 'void main() {\nfloat svAO=1.;').replace('#include <lights_fragment_maps>', (o.f && o.f.env) || ENV).replace('#include <fog_fragment>', END);
    if (Q.lite && !(o.full && tier)) f = f.replace('#include <lights_fragment_begin>', LB).replace('#include <lights_fragment_end>', LE);
    for (const k in o.v||{}) v = v.replace(`#include <${k}>`, o.v[k]);
    for (const k in o.f||{}) if (k !== 'env') { const t = k === 'out' ? 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;' : `#include <${k}>`; if (!f.includes(t)) console.warn('нет куска', k); f = f.replace(t, o.f[k]); }
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'sv:'+(o.key||''); return keep(m, 'sv:'+(o.key||'')+m.type);
};
/* Свой шейдер (дым, вспышки, вода) с тем же светом и туманом */
G.shader = o => keep(new T.ShaderMaterial(Object.assign({}, o, { uniforms: Object.assign({}, u, o.uniforms), vertexShader: G.VH+o.vertexShader, fragmentShader: G.FH+o.fragmentShader })), o.vertexShader+o.fragmentShader);
/* three выбрасывает собранный шейдер вместе с последним материалом, и следующая такая же вспышка собирает его заново, а это рывок посреди гонки.
   Поэтому первый материал каждого вида остаётся навсегда */
const kept = new Map(); function keep(m, k) { if (!kept.has(k)) { kept.set(k, m); m.dispose = () => {}; } return m; }

/* ---------- пятна света: статичная и живая карты ---------- */
const SPV = `attribute vec4 aP,aC; attribute vec2 aR; varying vec2 vU; varying vec4 vC; uniform vec4 uBox;
void main(){ vec2 p=position.xy; vU=p; vC=aC; float c=cos(aR.x),s=sin(aR.x); vec2 q=vec2(p.x*aP.z,p.y*aP.w); if(aC.w>.5&&aC.w<1.5) q.y=(p.y*.5+.5)*aP.w; if(aC.w>1.5&&aC.w<2.5) q.y=(p.y*.5+.5)*aP.w;
 vec2 w=aP.xy+vec2(q.x*c+q.y*s,-q.x*s+q.y*c); gl_Position=vec4(((w-uBox.xy)*uBox.zw)*2.-1.,0.,1.); }`;
// вид 0: фонарь, 1: фары, 2: вывеска (светит в одну сторону), 3: мягкое пятно
const SPF = `varying vec2 vU; varying vec4 vC; void main(){ float k=0.,r=length(vU); if(vC.w<.5){ float h=.42; k=pow(h*h/(h*h+r*r),1.5)*smoothstep(1.,.55,r); }
 else if(vC.w<1.5){ float y=vU.y*.5+.5,x=abs(vU.x); float a=x/(.10+y*.72); k=exp(-a*a*2.6)*smoothstep(0.,.16,y)*smoothstep(1.,.3,y)*(1.1-.55*y)+.35*exp(-a*a*9.)*smoothstep(.1,.35,y)*smoothstep(1.,.5,y); }
 else if(vC.w<2.5){ float y=vU.y*.5+.5; k=smoothstep(1.,.35,abs(vU.x))/(1.+y*y*16.)*smoothstep(1.,.6,y)*smoothstep(0.,.08,y); }
 else { k=1.-r; k=max(k,0.); k=k*k*(1.+r); } gl_FragColor=vec4(vC.rgb*k,0.); }`;
class Spots {
  constructor(n) { this.n = n; this.c = 0; const g = this.g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]), 3)); g.setIndex([0,1,2,0,2,3]);
    this.p = new T.InstancedBufferAttribute(new Float32Array(n*4), 4); this.k = new T.InstancedBufferAttribute(new Float32Array(n*4), 4); this.r = new T.InstancedBufferAttribute(new Float32Array(n*2), 2); g.setAttribute('aP', this.p); g.setAttribute('aC', this.k); g.setAttribute('aR', this.r);
    this.box = { value: v4(0,0,1,1) }; this.m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { uBox: this.box }, vertexShader: SPV, fragmentShader: SPF, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthTest: false, depthWrite: false, transparent: true })); this.m.frustumCulled = false; this.s = new T.Scene(); this.s.add(this.m); this.cam = new T.OrthographicCamera(-1,1,1,-1,0,1); }
  add(kind, x, z, rx, rz, c, k, ang) { if (this.c >= this.n) return; const i = this.c++; this.p.setXYZW(i, x, z, rx, rz); this.k.setXYZW(i, c.r*k, c.g*k, c.b*k, kind); this.r.setXY(i, ang||0, 0); }
  draw(rt, box) { this.box.value.copy(box); this.g.instanceCount = this.c; for (const a of [this.p,this.k,this.r]) a.needsUpdate = true; const R = G.r, o = R.getRenderTarget(); R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(true, false, false); if (this.c) R.render(this.s, this.cam); R.setRenderTarget(o); }
}
const rtO = { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter };

/* ---------- запуск ---------- */
G.init = (canvas, cam) => {
  const r = G.r = new T.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, alpha: false, powerPreference: 'high-performance' });
  r.debug.checkShaderErrors = /^(localhost|127\.|\[::1\])/.test(location.hostname);   // у игроков не ждём отчёта о сборке каждого шейдера
  r.toneMapping = T.NoToneMapping; r.toneMappingExposure = 1; r.autoClear = false; r.info.autoReset = false;
  r.shadowMap.enabled = Q.csm > 0; r.shadowMap.type = Q.lite ? T.BasicShadowMap : T.PCFSoftShadowMap;
  if (Q.lite) { const k = 'shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', c = T.ShaderChunk; if (!c.shadowmap_pars_fragment.includes(k)) console.warn('нет куска тени'); c.shadowmap_pars_fragment = c.shadowmap_pars_fragment.replace(k, 'vec2 sq=shadowCoord.xy*shadowMapSize-.5,sf=fract(sq),st=1./shadowMapSize,sv=(floor(sq)+.5)*st; shadow=mix(mix(texture2DCompare(shadowMap,sv,shadowCoord.z),texture2DCompare(shadowMap,sv+vec2(st.x,0.),shadowCoord.z),sf.x),mix(texture2DCompare(shadowMap,sv+vec2(0.,st.y),shadowCoord.z),texture2DCompare(shadowMap,sv+st,shadowCoord.z),sf.x),sf.y);'); } r.shadowMap.autoUpdate = false;
  G.aniso = Math.min(tier > 2 ? 16 : tier === 2 ? 8 : 4, r.capabilities.getMaxAnisotropy()); G.maxTex = r.capabilities.maxTextureSize;
  tq.x = r.getContext().getExtension('EXT_disjoint_timer_query_webgl2');
  G.cam = cam; cam.layers.enable(1); cam.layers.enable(2); cam.layers.enable(3);
  const scene = G.scene = new T.Scene();
  // луна
  if (Q.csm) { const c = G.csm = new T.CSM({ camera: cam, parent: scene, cascades: Q.csm, maxFar: tier >= 2 ? 190 : 90, mode: 'custom', customSplitsCallback: (n, a, f, out) => { (n === 3 ? [.09, .32, 1] : [.24, 1]).forEach(x => out.push(x)); }, shadowMapSize: Q.sm, lightDirection: v3(-.5,-1,-.3).normalize(), lightIntensity: 1, lightNear: 1, lightFar: 900, lightMargin: 230, shadowBias: -.00012 }); c.fade = true; c.lights.forEach((l, i) => { l.shadow.normalBias = [.03,.07,.16][i]; l.shadow.autoUpdate = false; l.layers.enableAll(); }); c.updateFrustums(); }
  else { const l = G.moon = new T.DirectionalLight('#fff', 1); l.layers.enableAll(); scene.add(l, l.target); }
  // карты
  G.dynRT = new T.WebGLRenderTarget(Q.dyn, Q.dyn, rtO); u.uDyn.value = G.dynRT.texture; G.dyn = new Spots(96);
  const co = { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter };
  G.cube0 = new T.WebGLCubeRenderTarget(Math.min(64, Q.cube), co); G.cube = new T.WebGLCubeRenderTarget(Q.cube, co); u.uCube.value = G.cube0.texture;
  G.cc = [0,1,2,3,4,5].map(i => { const c = new T.PerspectiveCamera(-90, 1, .5, 900); c.layers.set(1); c.layers.enable(3); c.layers.enable(6); const [ux,uy,uz,lx,ly,lz] = [[0,1,0,1,0,0],[0,1,0,-1,0,0],[0,0,-1,0,1,0],[0,0,1,0,-1,0],[0,1,0,0,0,1],[0,1,0,0,0,-1]][i]; c.up.set(ux,uy,uz); c.userData.l = v3(lx,ly,lz); return c; }); G.face = 0;
  /* зеркало заднего вида: отдельная камера назад рисует в маленькую картинку, она ложится поверх готового кадра */
  const rv = G.rv = { cam: new T.PerspectiveCamera(20, 4, .2, [260,380,650,800][tier]), rt: new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: tier >= 2 ? 4 : 0, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }), every: [3,2,2,1][tier], n: 0, k: 0 };
  rv.cam.layers.set(1); for (const l of [2,3,4]) rv.cam.layers.enable(l);
  rv.u = { tM: { value: rv.rt.texture }, uB: { value: v4(0,0,1,1) }, uSz: { value: new T.Vector3(4,1,0) }, uPx: { value: 1 }, uEx: { value: 1 }, uK: { value: 0 } };
  rv.q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: rv.u, transparent: true, depthTest: false, depthWrite: false, vertexShader: 'uniform vec4 uB; varying vec2 v; void main(){ v=uv; gl_Position=vec4(mix(uB.xy,uB.zw,uv),0.,1.); }',
    fragmentShader: `uniform sampler2D tM; uniform vec3 uSz; uniform float uPx,uEx,uK; varying vec2 v;
    vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*(c*uEx/.6); c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
    void main(){ vec2 q=abs((v-.5)*uSz.xy)-uSz.xy*.5+uSz.z; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-uSz.z; vec2 uv=vec2(1.-v.x,v.y);
     vec3 c=min(texture2D(tM,uv).rgb,vec3(40.))+min(textureLod(tM,uv,3.).rgb,vec3(12.))*.07; c=aces(c); c=mix(c*c*(3.-2.*c),c,.78); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
     c*=mix(.6,1.,smoothstep(0.,6.,-d)); c+=vec3(.045,.055,.065)*smoothstep(.55,1.,v.y+(v.x-.5)*.25); gl_FragColor=vec4(c,smoothstep(.5,-.5,d*uPx)*uK); }` })); rv.q.frustumCulled = false; rv.q.layers.set(1); rv.s = new T.Scene(); rv.s.add(rv.q);
  /* постобработка */
  const c = G.comp = new T.EffectComposer(r, { frameBufferType: T.HalfFloatType, multisampling: 0, stencilBuffer: false }); c.addPass(new T.RenderPass(scene, cam));
  if (Q.ao) { const a = G.ao = new T.N8AOPostPass(scene, cam, 4, 4); Object.assign(a.configuration, { aoRadius: 1.6, distanceFalloff: .8, intensity: 2.6, halfRes: true, gammaCorrection: false, transparencyAware: false }); a.setQualityMode(tier > 2 ? 'High' : 'Medium'); a.configuration.halfRes = true; c.addPass(a); }
  G.bloom = new T.BloomEffect({ mipmapBlur: true, luminanceThreshold: .85, luminanceSmoothing: .5, intensity: .62, radius: .72, levels: Q.bl }); G.grade = new Grade();
  { const m = G.bloom.luminanceMaterial, k = 'vec4 texel=texture2D(inputBuffer,vUv);'; if (!m || !m.fragmentShader.includes(k)) console.warn('нет куска свечения'); else m.fragmentShader = m.fragmentShader.replace(k, k+'texel=min(texel,vec4(6e4));if(isnan(texel.r+texel.g+texel.b))texel=vec4(0.0);'); }
  if (Q.blur) G.blur = new SpeedBlur(Q.blur);
  const fin = new T.EffectPass(cam, ...(G.blur ? [G.blur] : []), G.bloom, new T.ToneMappingEffect({ mode: T.ToneMappingMode.ACES_FILMIC }), G.grade); c.addPass(fin);
  if (Q.smaa) c.addPass(new T.EffectPass(cam, Q.lite ? new Soft() : new T.SMAAEffect({ preset: tier > 2 ? T.SMAAPreset.ULTRA : T.SMAAPreset.HIGH })));
  return r;
};
/* размытие на скорости: точка мира едет по экрану от центра тем быстрее, чем она ближе. Машины помечены нулевой альфой и не мажутся */
class SpeedBlur extends T.Effect { constructor(n) { super('SpeedBlur', `uniform float k,ca; uniform vec2 c; uniform vec4 wv; uniform float asp;
 void mainImage(const in vec4 a0,const in vec2 uv0,const in float depth,out vec4 o){ vec2 uv=uv0; vec4 a=a0; if(wv.w>.001){ vec2 q=(uv0-wv.xy)*vec2(asp,1.); float r=length(q),d=(r-wv.z)/(.045+wv.z*.12); float g=exp(-d*d)*wv.w; uv=uv0-q/max(r,1e-3)/vec2(asp,1.)*g*d*.9; a=texture2D(inputBuffer,uv); a.rgb*=1.+g*2.; } if(ca>.003){ vec2 e=(uv-.5)*dot(uv-.5,uv-.5)*ca*.06; a.r=min(24.,texture2D(inputBuffer,uv+e).r); a.b=min(24.,texture2D(inputBuffer,uv-e).b); } if(k<.002){ o=vec4(clamp(a.rgb,0.,64.),a.a); return; } float z=-getViewZ(depth); vec2 v=(uv-c)*k/max(z,3.)*step(.02,a.a); float l=length(v); v*=min(1.,.085/max(l,1e-5));
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 s=a.rgb; float w=1.; for(int i=0;i<${n};i++){ vec4 t=texture2D(inputBuffer,uv-v*((float(i)+j)/${n}.)); float g=step(.02,t.a); s+=min(t.rgb,vec3(24.))*g; w+=g; } o=vec4(clamp(s/w,0.,64.),a.a); }`,
  { attributes: T.EffectAttribute.DEPTH | T.EffectAttribute.CONVOLUTION, uniforms: new Map([['k', new T.Uniform(0)], ['c', new T.Uniform(new T.Vector2(.5,.5))], ['ca', new T.Uniform(0)], ['wv', new T.Uniform(v4(0,0,0,0))], ['asp', new T.Uniform(1.6)]]) }); } }
/* сглаживание лесенок за один проход: точка на границе берётся вдоль этой границы */
class Soft extends T.Effect { constructor() { super('Soft', `float lm(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
 void mainImage(const in vec4 a,const in vec2 uv,out vec4 o){ vec2 t=texelSize; float m=lm(a.rgb),nw=lm(texture2D(inputBuffer,uv+vec2(-.5,-.5)*t).rgb),ne=lm(texture2D(inputBuffer,uv+vec2(.5,-.5)*t).rgb),sw=lm(texture2D(inputBuffer,uv+vec2(-.5,.5)*t).rgb),se=lm(texture2D(inputBuffer,uv+vec2(.5,.5)*t).rgb);
  float lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se))); if(hi-lo<max(.022,hi*.11)){ o=a; return; }
  vec2 d=vec2((sw+se)-(nw+ne),(nw+sw)-(ne+se)); float k=1./(min(abs(d.x),abs(d.y))+max((nw+ne+sw+se)*.03125,.0078)); d=clamp(d*k,-6.,6.)*t;
  vec3 A=.5*(texture2D(inputBuffer,uv+d*(1./3.-.5)).rgb+texture2D(inputBuffer,uv+d*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(inputBuffer,uv-d*.5).rgb+texture2D(inputBuffer,uv+d*.5).rgb); float b=lm(B); o=vec4(b<lo||b>hi?A:B,a.a); }`,
 { attributes: T.EffectAttribute.CONVOLUTION }); } }
class Grade extends T.Effect { constructor() { super('Grade', `uniform float vig,flash,sky,hurt,grey; uniform vec3 tint,flashC;
 void mainImage(const in vec4 a,const in vec2 uv,out vec4 o){ vec3 c=a.rgb; float l=dot(c,vec3(.2126,.7152,.0722)); c+=flashC*flash*(.10+l*1.5)+vec3(.55,.68,1.)*sky*(.035+l*1.1); l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.06-.72*grey); c=mix(c*c*(3.-2.*c),c,.78); c+=tint*(1.-smoothstep(0.,.35,l))*.012; c=mix(c,c*vec3(1.025,1.,.965),smoothstep(.35,.9,l));
  vec2 p=uv-.5; c*=1.-dot(p,p)*(vig+grey*.9); c=mix(c,vec3(.62,.03,.02)*(.25+l),hurt*.8*smoothstep(.26,.80,dot(p,p)*1.6)); float n=fract(sin(dot(uv*vec2(1931.,1277.)+fract(time)*7.,vec2(12.9898,78.233)))*43758.5453); c+=(n-.5)*.0055; o=vec4(max(c,0.),1.); }`,
  { uniforms: new Map([['vig', new T.Uniform(.62)], ['flash', new T.Uniform(0)], ['sky', new T.Uniform(0)], ['hurt', new T.Uniform(0)], ['grey', new T.Uniform(0)], ['flashC', new T.Uniform(new T.Color(1,1,1))], ['tint', new T.Uniform(v3(.25,.55,1))]]) }); } }

/* облегчение на ходу: по одному шагу, от самого незаметного. Вернёт false, если в этом шаге убирать нечего */
G.ease = n => { if (n === 1 && G.ao) { G.ao.enabled = false; return true; } if (n === 2) { Q.cn *= 2; G.rv.every++; return true; } if (n === 4 && G.csm) { Q.shn = Q.shn.map((k, i) => k*(i ? 2 : 1)); return true; } if (n === 5 && G.blur) { G.blur.off = true; return true; } return false; };
G.size = (w, h, pr) => { G.r.setPixelRatio(pr); G.comp.setSize(w, h, false); };
// сколько точек на пиксель выдержит этот размер окна
G.fit = (w, h) => Math.max(.3, Math.min(devicePixelRatio||1, Q.pr, Math.sqrt(G.mp*1e6/Math.max(1, w*h))));
/* сколько миллисекунд видеоядро рисует кадр: так видно, оно не успевает или процессор. G.ms = 0, если браузер этого не говорит */
const tq = { l: [], ms: [], x: null, on: null }, clock = { go() { const g = G.r.getContext(), x = tq.x; if (!x) return; while (tq.l.length && g.getQueryParameter(tq.l[0], g.QUERY_RESULT_AVAILABLE)) { const k = tq.l.shift(), v = g.getQueryParameter(k, g.QUERY_RESULT)/1e6; g.deleteQuery(k); if (!g.getParameter(x.GPU_DISJOINT_EXT) && v > .05 && v < 900) { tq.ms.push(v); if (tq.ms.length > 9) tq.ms.shift(); G.ms = tq.ms.length > 4 ? tq.ms.slice().sort((a, b) => a-b)[tq.ms.length>>1] : 0; } } if (fr%5 === 0 && tq.l.length < 3) { tq.on = g.createQuery(); g.beginQuery(x.TIME_ELAPSED_EXT, tq.on); } }, end() { if (tq.on) { G.r.getContext().endQuery(tq.x.TIME_ELAPSED_EXT); tq.l.push(tq.on); tq.on = null; } } };
G.clear = () => { tq.ms.length = 0; G.ms = 0; };

// место зеркала на экране в точках страницы: b — x, y, ширина, высота, скругление
G.rearBox = (b, w, h, pr) => { const rv = G.rv, k = pr*(tier >= 2 ? 1 : .85), W = Math.max(8, Math.round(b.w*k)), H = Math.max(8, Math.round(b.h*k)); if (rv.rt.width !== W || rv.rt.height !== H) { rv.rt.setSize(W, H); rv.n = 0; } rv.u.uB.value.set(b.x/w*2-1, 1-(b.y+b.h)/h*2, (b.x+b.w)/w*2-1, 1-b.y/h*2); rv.u.uSz.value.set(b.w, b.h, b.r); rv.u.uPx.value = pr; rv.cam.aspect = b.w/b.h; rv.cam.fov = Math.atan(Math.tan(29*Math.PI/180)/rv.cam.aspect)*360/Math.PI; rv.cam.updateProjectionMatrix(); };

/* свет трассы: коробка карты, высота дороги, список пятен */
G.setTrack = o => {
  if (G.glowRT) G.glowRT.dispose(); if (G.ht) G.ht.dispose(); u.uGlowB.value.set(o.x0, o.z0, 1/o.sx, 1/o.sz);
  const n = o.hn, d = new Uint16Array(n*n*2), H = T.DataUtils.toHalfFloat; for (let i = 0; i < n*n; i++) { d[i*2] = H(o.h[i]-o.h0); d[i*2+1] = H(o.ins[i]); } const t = G.ht = new T.DataTexture(d, n, n, T.RGFormat, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; u.uHt.value = t; u.uHt0.value = o.h0;
  const a = o.sx/o.sz, W = a > 1 ? Q.glow : Math.round(Q.glow*a), Hh = a > 1 ? Math.round(Q.glow/a) : Q.glow; G.glowRT = new T.WebGLRenderTarget(W, Hh, rtO);
  const s = new Spots(Math.max(1, o.spots.length)); for (const q of o.spots) s.add(...q); s.draw(G.glowRT, u.uGlowB.value); s.g.dispose(); s.m.material.dispose(); u.uGlow.value = G.glowRT.texture;
  const L = o.look; u.uAmbU.value.set(...L.ambU); u.uAmbH.value.set(...L.ambH); u.uAmbD.value.set(...L.ambD); u.uFogC.value.set(...L.fogC); u.uFog.value.set(L.fog[0], L.fog[1], 0, L.fog[2]);
  u.uMoonD.value.set(...L.moonD).normalize(); const dir = u.uMoonD.value.clone().negate(), col = new T.Color(L.moonC); if (G.csm) { G.csm.lightDirection.copy(dir); G.csm.lights.forEach(l => { l.color.copy(col); l.intensity = L.moonI; }); } else { G.moon.color.copy(col); G.moon.intensity = L.moonI; G.moon.position.copy(u.uMoonD.value).multiplyScalar(300); }
  u.uNight.value = L.night == null ? 1 : L.night; u.uSnow.value = L.snow||0; if (L.leafA) u.uLeafA.value.set(...L.leafA); if (L.leafB) u.uLeafB.value.set(...L.leafB);
  if (G.bloom && G.bloom.luminanceMaterial) G.bloom.luminanceMaterial.threshold = L.bloom || .85;
  G.r.toneMappingExposure = L.exp; G.fresh = 2;
};
/* всё, что есть в сцене, рисуется один раз в крошечную картинку: видеокарта заранее получает модели, картинки и шейдеры, и в гонке ей не на чем споткнуться */
let tiny; G.prime = () => { const r = G.r, was = []; tiny = tiny||new T.WebGLRenderTarget(16, 16, { type: T.HalfFloatType }); G.scene.traverse(m => { was.push([m, m.visible, m.frustumCulled]); m.visible = true; m.frustumCulled = false; }); const l = G.cam.layers.mask; G.cam.layers.mask = l|16; u.uPass.value = 0; r.setRenderTarget(tiny); r.clear(); r.render(G.scene, G.cam); r.setRenderTarget(null); G.cam.layers.mask = l; for (const [m, v, f] of was) { m.visible = v; m.frustumCulled = f; } };
let fr = 0; const box = v4(0,0,1,1), wp = v3(0,0,0);
/* один кадр */
G.frame = (dt, focus, o) => {
  const r = G.r, cam = G.cam, scene = G.scene; fr++; clock.go(); r.info.reset(); u.uT.value += dt; cam.updateMatrixWorld();
  // живая карта света вокруг точки чуть впереди камеры
  const R = 62; cam.getWorldDirection(wp); wp.y = 0; wp.normalize().multiplyScalar(34).add(cam.position); const px = R*2/Q.dyn; box.set(Math.round((wp.x-R)/px)*px, Math.round((wp.z-R)/px)*px, 1/(R*2), 1/(R*2)); u.uDynB.value.copy(box); G.dyn.draw(G.dynRT, box); G.dyn.c = 0;
  // окружение для бликов: при загрузке трассы все грани, дальше по одной-две за кадр
  const shot = (rt, i) => { const c = G.cc[i]; c.position.set(focus.x, focus.y+1.1, focus.z); wp.copy(c.position).add(c.userData.l); c.lookAt(wp); c.updateMatrixWorld(); r.setRenderTarget(rt, i); r.setClearColor(0, 1); r.clear(); r.render(scene, c); };
  u.uPass.value = 2;
  if (G.fresh) { u.uCube.value = G.cube.texture; for (let i = 0; i < 6; i++) { G.cube0.texture.generateMipmaps = i === 5; shot(G.cube0, i); } u.uCube.value = G.cube0.texture; for (let i = 0; i < 6; i++) { G.cube.texture.generateMipmaps = i === 5; shot(G.cube, i); } G.fresh--; }
  else if (fr%Q.cn === 0) { u.uCube.value = G.cube0.texture; shot(G.cube, G.face); G.face = (G.face+1)%6; }
  u.uCube.value = G.cube.texture;
  const rv = G.rv, m2 = o.rear; if (!m2 || m2.k < .01) rv.n = 0; else if (rv.n++%rv.every === 0) { u.uPass.value = 0; m2.before(); r.setRenderTarget(rv.rt); r.setClearColor(0, 1); r.clear(); r.render(scene, rv.cam); m2.after(); }
  u.uPass.value = 0; r.setRenderTarget(null); r.setClearColor(0, 1);
  if (G.csm) { G.csm.updateFrustums(); G.csm.update(); G.csm.lights.forEach((l, i) => { if (G.fresh || (fr+i)%Q.shn[i] === 0) l.shadow.needsUpdate = r.shadowMap.needsUpdate = true; }); }
  if (G.blur) G.blur.uniforms.get('k').value = G.blur.off ? 0 : o.blur||0;
  if (o.lens) { const q = o.lens, m = G.grade.uniforms; for (const k of ['flash','sky','hurt','grey']) m.get(k).value = q[k]; m.get('flashC').value.copy(q.flashC); if (G.blur) { const b = G.blur.uniforms; b.get('ca').value = q.ca; b.get('asp').value = cam.aspect; b.get('wv').value.set(...(q.wave||[0,0,0,0])); } }
  G.comp.render(dt);
  if (m2 && m2.k >= .01) { rv.u.uK.value = m2.k; rv.u.uEx.value = r.toneMappingExposure; r.setRenderTarget(null); r.render(rv.s, rv.cam); }
  clock.end();
};
})();
