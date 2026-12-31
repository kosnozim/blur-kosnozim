// все шейдеры игры через glslangValidator: node shaders.js [номер трассы] [уровень графики 0–3]. Нужен glslangValidator (пакет glslang-tools)
// Поддельный WebGL2 для node: three собирает шейдеры, мы их отдаём glslangValidator
const fs=require('fs'),os=require('os'),vm=require('vm'),cp=require('child_process'),path=require('path');
const REAL={VERSION:0x1F02,SHADING_LANGUAGE_VERSION:0x8B8C,VIEWPORT:0x0BA2,SCISSOR_BOX:0x0C10,VERTEX_SHADER:35633,FRAGMENT_SHADER:35632,COMPILE_STATUS:35713,LINK_STATUS:35714,ACTIVE_UNIFORMS:35718,ACTIVE_ATTRIBUTES:35721,MAX_TEXTURE_SIZE:3379,MAX_SAMPLES:36183};
let hc=200000;const names={};
const sources=[];
const gl=new Proxy({},{get(t,k){ if(k in t) return t[k]; if(typeof k!=='string') return undefined; if(/^[A-Z0-9_]+$/.test(k)){ return t[k]=REAL[k]!=null?REAL[k]:(names[k]=++hc); }
 const f={getParameter:p=>p===REAL.VERSION?'WebGL 2.0':p===REAL.SHADING_LANGUAGE_VERSION?'WebGL GLSL ES 3.00':(p===REAL.VIEWPORT||p===REAL.SCISSOR_BOX)?new Int32Array([0,0,1,1]):p===REAL.MAX_SAMPLES?4:4096,
  getExtension:n=>n==='KHR_parallel_shader_compile'?null:new Proxy({},{get:(o,q)=>typeof q==='string'?0x84FE:undefined}),getSupportedExtensions:()=>[],
  getShaderPrecisionFormat:()=>({precision:23,rangeMin:127,rangeMax:127}),getContextAttributes:()=>({alpha:false,antialias:false,depth:true,stencil:false,premultipliedAlpha:true,preserveDrawingBuffer:false}),
  shaderSource:(s,src)=>{s.src=src},createShader:type=>({type}),attachShader:(p,s)=>{(p.sh=p.sh||[]).push(s)},linkProgram:p=>{sources.push(p.sh.map(s=>[s.type,s.src]))},
  getShaderParameter:()=>true,getProgramParameter:(p,k)=>k===REAL.LINK_STATUS?true:0,getShaderInfoLog:()=>'',getProgramInfoLog:()=>'',isContextLost:()=>false,
  createProgram:()=>({}),createTexture:()=>({}),createBuffer:()=>({}),createFramebuffer:()=>({}),createRenderbuffer:()=>({}),createVertexArray:()=>({}),getUniformLocation:()=>({}),getAttribLocation:()=>0,checkFramebufferStatus:()=>36053}[k];
 return t[k]=f||(()=>undefined); }});
const canvas={addEventListener(){},removeEventListener(){},width:1,height:1,style:{},getContext:()=>gl,clientWidth:1,clientHeight:1};
global.window=global;global.self=global;try{global.navigator={userAgent:'node'}}catch(e){Object.defineProperty(global,'navigator',{value:{userAgent:'node'}})}global.location={search:process.argv[3]?'?q='+process.argv[3]:'',hash:''};global.matchMedia=()=>({matches:false});global.localStorage={getItem:()=>null,setItem(){}};global.devicePixelRatio=1;
const ctx2d=()=>new Proxy({},{get:(o,q)=>q==='measureText'?()=>({width:10}):/^create(Linear|Radial)Gradient$|^createPattern$/.test(q)?()=>({addColorStop(){}}):q==='getImageData'?((x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h})):typeof q==='string'?(()=>{}):undefined,set:()=>true});
global.document={createElement:()=>({getContext:ctx2d,width:1,height:1,style:{}}),createElementNS:()=>({style:{}}),fonts:{load:async()=>{}},addEventListener(){}};
global.Path2D=class{constructor(){}};global.requestAnimationFrame=()=>0;global.addEventListener=()=>{};
const R=p=>vm.runInThisContext(fs.readFileSync(p,'utf8'),{filename:p});
const F={gl,canvas,sources,R,check(label){ let bad=0,n=0; const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sv-sh-')); sources.splice(0).forEach((prog,i)=>prog.forEach(([type,src])=>{ const ext=type===REAL.VERTEX_SHADER?'vert':'frag',f=path.join(dir,`p${i}.${ext}`); fs.writeFileSync(f,src.replace(/\baverage\(/g,'sv_average(')); n++; try{cp.execFileSync('glslangValidator',[f],{stdio:'pipe'})}catch(e){bad++; const out=String(e.stdout||'')+String(e.stderr||''); console.log('ОШИБКА',label,f); console.log(out.split('\n').filter(l=>/ERROR/.test(l)).slice(0,6).join('\n'));} })); console.log(label,'шейдеров',n,'ошибок',bad); return bad; }};

const B=path.join(__dirname,'../');F.R(B+'lib/three.bundle.js');const T=global.THREE;
for(const f of ['core','rules','gfx','icons','cars','road','kit','course','level','world','fx','boom']) F.R(B+'js/'+f+'.js');
const SV=global.SV,G=SV.gfx;const cam=new T.PerspectiveCamera();G.init(F.canvas,cam);
const tex=new T.Texture();for(const k of ['asphalt','concrete','rock','grass','salt','bark'])for(const s of 'ANR')SV.tex[k+s]=tex;for(const k of ['roadM','leaf','smoke','water'])SV.tex[k]=tex;
(async()=>{await SV.kit.makeSigns();const which=process.argv[2]?[+process.argv[2]]:SV.TRACKS.map((_,i)=>i);let bad=0;
 for(const i of which){const tk=new SV.Track(SV.TRACKS[i]);for(const [tm,ss] of [['night','summer'],['day','winter'],['dusk','autumn'],['dawn','spring']]){const t0=Date.now();let w;try{w=SV.buildWorld(tk,tm,ss)}catch(e){console.log('ОШИБКА',tk.def.name,tm,ss,e.stack.split('\n').slice(0,3).join(' | '));bad++;continue}
  let tris=0;w.group.traverse(o=>{if(o.isMesh&&o.geometry){const g=o.geometry;tris+=(g.index?g.index.count:g.attributes.position.count)/3*(o.count||1)}});
  console.log(tk.def.name.padEnd(9),tm.padEnd(5),ss.padEnd(6),'мс',Date.now()-t0,'треугольников',Math.round(tris/1000)+'k','луж',w.look.wet,'снег',w.look.snow);
  if(tm==='night'&&ss==='summer'){G.scene.add(w.group)} else w.dispose();}}
 const fx=new SV.FX(G.scene);fx.explode(0,0,0,'#f00',1);fx.bolt(0,0,0,'#00f');fx.shards(0,0,0,'#0ff',1,1);fx.dust(0,0,0,6);fx.helix(0,0,0,0,0);fx.swirl(0,0,0,'#a0f');fx.muzzle(0,0,0,0,1,'#fff');fx.blast(0,0,0);for(let i=0;i<30;i++)fx.update(i*.05,.05,cam,0,.3);fx.bolt(0,0,0,'#00f');fx.ring(0,0,0,'#fff',1,1);G.scene.add(new T.Mesh(new T.BoxGeometry(),SV.carMat('#ff0000')),new T.Mesh(new T.BoxGeometry(),SV.beamMat()));G.scene.traverse(o=>o.layers&&o.layers.enableAll());G.r.compile(G.scene,cam);bad+=F.check('мир');process.exitCode=bad?1:0;})();
