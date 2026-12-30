// попадания по сети: стреляет Аня, цель Борис, сзади Вика; сверяем здоровье и счёт на всех трёх экранах
const L=require('./lib.js');(async()=>{const bs=await Promise.all([0,1,2].map(()=>L.launch())),N=['Аня','Борис','Вика'],P=[],U='http://localhost:8123/?q=0&broker=localhost:9000',T0=Date.now(),say=(...a)=>console.log(((Date.now()-T0)/1000).toFixed(1),...a);
for(let i=0;i<3;i++){const p=await bs[i].newPage({viewport:{width:320,height:180}});L.watch(p,N[i]);await p.addInitScript(([n,i])=>{localStorage.setItem('sv.nick',JSON.stringify(n));localStorage.setItem('sv.car',1);localStorage.setItem('sv.col',i)},[N[i],i]);P.push(p)}
await Promise.all(P.map(async p=>{await p.goto(U);await p.waitForSelector('#menu:not([hidden])',{timeout:60000})}));const js=(i,f,a)=>P[i].evaluate(f,a),cl=(i,s)=>js(i,s=>document.querySelector(s).click(),s);
await cl(0,'#bHost');await P[0].waitForSelector('#lobby:not([hidden])');const code=await P[0].textContent('#code');for(const i of [1,2]){await js(i,c=>{document.getElementById('jc').value=c},code);await cl(i,'#bJoin');await P[i].waitForSelector('#lobby:not([hidden])',{timeout:15000})}
await P[0].waitForFunction(()=>SV.game.meta.size===2);await js(0,()=>{SV.game.g.bt=0;SV.game.g.tr=8;SV.game.g.lp=5});for(const i of [0,1,2])await cl(i,'#bGo');await Promise.all(P.map(p=>p.waitForFunction(()=>SV.game.phase==='race'&&SV.rules.raceTime()>.2,null,{timeout:25000})));say('race');
const S0=[1900,1935,1875];const put=async(ds)=>{for(const i of [0,1,2])await js(i,([s,d])=>{const S=SV.game,e=S.me;SV.place(e,S.tk,s,d,0);e.vx=e.vz=0;e.wrong=0;e.inv=0;e.calm=0;e.hp=SV.rules.maxHp(e);S.tk.kites.forEach(k=>k.off=99)},[S0[i]+(ds?ds[i]:0),0]);await P[0].waitForTimeout(700)};
const all=async t=>{const r=await Promise.all(P.map(p=>p.evaluate(()=>{const S=SV.game;return S.ents.slice().sort((a,b)=>a.name<b.name?-1:1).map(e=>e.name[0]+Math.round(e.hp)+(e.wreck>0?'!':'')+'/'+(S.kills.get(e.id)||0)).join(' ')})));say(t,new Set(r).size===1?'одинаково: '+r[0]:'РАЗНОЕ '+r.join(' | '))};
const fire=(i,k,dir)=>js(i,([k,dir])=>{const e=SV.game.me;e.wind=[{k,n:SV.WINDS[k].n}];e.sel=0;SV.rules.fire(e,dir)},[k,dir]);
await put();await all('старт');
await fire(0,0,1);await P[0].waitForTimeout(2200);await all('Смерч вперёд в Бориса');
await put();await fire(0,0,-1);await P[0].waitForTimeout(2200);await all('Смерч назад в Вику');
await put();await js(0,()=>{const e=SV.game.me;e.wind=[{k:1,n:3}];e.sel=0});for(let n=0;n<3;n++){await js(0,()=>SV.rules.fire(SV.game.me,1));await P[0].waitForTimeout(350)}await P[0].waitForTimeout(1300);await all('Град ×3 в Бориса');
await put([0,-27,18]);await fire(0,2,1);await P[0].waitForTimeout(1000);await all('Шквал по обоим');
await put();await fire(1,6,1);await P[0].waitForTimeout(400);await fire(0,0,1);await P[0].waitForTimeout(2200);await all('Штиль Бориса держит Смерч');
await put();await fire(0,4,-1);await P[0].waitForTimeout(1500);await js(2,()=>{SV.game.me.vx=Math.sin(SV.game.me.h)*26;SV.game.me.vz=Math.cos(SV.game.me.h)*26});await P[0].waitForTimeout(2000);await all('Вика на мине Ани');
await put([0,0,-60]);await fire(2,0,1);await P[0].waitForTimeout(260);let w=await js(0,()=>SV.game.warn&&{...SV.game.warn});await js(0,()=>{const e=SV.game.me;e.wind=[{k:1,n:3}];e.sel=0;SV.rules.fire(e,-1)});await P[0].waitForTimeout(1800);await all('Аня сбивает снаряд Градом назад, предупреждение '+JSON.stringify(w));
await put();await js(1,()=>{SV.game.me.hp=8});await P[0].waitForTimeout(500);await fire(0,0,1);await P[0].waitForTimeout(1500);await all('добивание Бориса');const t1=await js(1,()=>SV.game.me.wreck);await P[0].waitForTimeout(3300);await all('Борис вернулся, было до возврата '+t1.toFixed(1)+' с');
await js(1,()=>{SV.game.me.hp=30;SV.game.me.inv=0});await fire(1,7,1);await P[0].waitForTimeout(700);await all('Бриз чинит Бориса');
for(const p of P)console.log((await p.textContent('#feed')).replace(/\s+/g,' '));
for(const b of bs)await b.close()})().catch(e=>{console.log('FAIL',e.message.slice(0,500));process.exit(1)})
