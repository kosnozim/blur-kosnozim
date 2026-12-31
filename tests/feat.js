// трамплины, развилки, бонусы и круги на всех трассах без браузера: node feat.js [заездов]
const G=require('path').join(__dirname,'../js/');require(G+'core.js');require(G+'rules.js');const SV=globalThis.SV,S=SV.game,R=SV.rules;
let T=0;SV.now=()=>T;const noop=()=>{},P=new Proxy({},{get:()=>noop});
SV.view={fx:P,addCar:noop,delCar:noop,near:()=>false,sfx:noop,fans:noop,toast:noop,shake:noop,wave:noop,blast:noop,count:noop,hit:noop,finish:noop,feed:noop,results(){S.phase='res'}};
const runs=+process.argv[2]||1;let bad=0;
SV.TRACKS.forEach((def,tr)=>{if(def.arena)return;for(let q=0;q<runs;q++){T=1000*(tr*10+q+1);S.g=R.freshG(tr);S.g.bt=8;S.g.r=q+1;S.tk=new SV.Track(def);S.g.gr=R.lineup(S.g,[]);S.g.st=T+3;S.g.ph='race';S.phase='race';R.setup();
  const tk=S.tk,st={jump:0,isle:0,inside:0,side:{'-1':0,'1':0},maxLap:0};const step=SV.step;
  SV.step=(e,dt,t,ev)=>{const wasAir=e.air,r=t.ramp(e.s,e.d);step(e,dt,t,{...ev,wall:(x,v,sd)=>{if(sd)st.isle++;ev.wall(x,v,sd)}});if(!wasAir&&e.air&&r)st.jump++;const m=t.isle(e.s);if(m>.5&&!e.air&&Math.abs(e.d)<m+.5)st.inside++;if(m>1.2&&e.kind==='bot')st.side[e.d<0?-1:1]++;};
  const t0=T;while(S.phase==='race'&&T<t0+500){T+=1/60;R.race(1/60);for(const e of S.ents)st.maxLap=Math.max(st.maxLap,e.lap)}SV.step=step;
  // бонусы лежат на дороге, не в острове и не друг на друге
  const lost=tk.kites.filter((k,i)=>Math.abs(k.d)>tk.W+tk.wide(k.s)-.8||(k.up<1&&tk.isle(k.s)>0&&Math.abs(k.d)<tk.isle(k.s)+1)||tk.kites.some((o,j)=>j>i&&Math.hypot(o.s-k.s,o.d-k.d)<3)).length;
  const fin=S.g.res.filter(r=>r[4]).length,ok=fin>=7&&st.maxLap<=S.g.lp&&st.inside===0&&!lost&&(st.jump>0||!tk.ramps.length);if(!ok)bad++;
  console.log((ok?'ок ':'ПЛОХО ')+def.name.padEnd(9),'L',Math.round(tk.L),'доехали',fin+'/'+S.g.res.length,'первый',(S.g.res[0][4]/1000).toFixed(1)+'с','прыжков',st.jump,'ударов об остров',st.isle,'внутри острова',st.inside,'бонусов',tk.kites.length,'не на месте',lost,'стороны',JSON.stringify(st.side));}});
if(bad){console.log('ошибок',bad);process.exit(1)}
