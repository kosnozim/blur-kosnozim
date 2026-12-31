// трасса недели без браузера: одинаковый выбор у всех, зачёт, победитель, хранение в общей таблице рядом с рекордами. node week.js
const G=require('path').join(__dirname,'../js/'),fs=require('fs'),vm=require('vm');for(const f of ['core','garage','rules','records','week'])require(G+f+'.js');
const SV=globalThis.SV,W=SV.week,B=SV.rec;let bad=0;const ok=(c,...a)=>{if(!c)bad++;console.log(c?'ок   ':'ПЛОХО',...a)};const real=Date.now;let shift=0;Date.now=()=>real()+shift;
const c=W.cur(),t0=W.start(c);ok(new Date(t0*1000).getUTCDay()===1&&W.of(t0)===c&&W.of(t0-1)===c-1,'неделя начинается в понедельник');
{const l=[];for(let i=0;i<36;i++)l.push(W.track(c+i)+'/'+W.car(c+i));ok(new Set(l).size===36&&new Set(l.slice(0,9).map(q=>q.split('/')[0])).size===9,'девять недель подряд трассы не повторяются, пары не повторяются 36 недель')}
const tr=W.key(c),car=W.car(c),now=()=>Math.floor(Date.now()/1000),row=(n,ms,at)=>[n,ms,at||now(),[]],base=Math.ceil(SV.LAPMIN[tr]*1000)+3000;
ok(W.lap(tr,(car+1)%SV.CARS.length,row('Аня',base))===null&&W.lap(W.key(c+1),car,row('Аня',base))===null,'другая машина или трасса в зачёт не идёт');
ok(W.lap(tr,car,row('Аня',base)).place===1&&W.lap(tr,car,row('Борис',base+500)).place===2&&W.lap(tr,car,row('Аня',base+900)).best===false&&W.lap(tr,car,row('Борис',base-500)).place===1,'место считается по лучшему кругу');
ok(!W.merge(c,[row('Чужой',base-900,t0-5)])&&!W.merge(c,[row('Чужой',100)])&&!W.merge(c+1,[row('Чужой',base)])&&!W.merge(c,'x')&&W.all[c].length===2,'круг с прошлой недели, невозможный и из будущего отброшены');
// настоящий сервер
const props={},ctx={PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v},getProperties:()=>({...props})})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},ContentService:{createTextOutput:s=>({setMimeType:()=>s}),MimeType:{JSON:1}},JSON,Date,Math,isFinite,Object,Array,String};vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../server/records.gs','utf8'),ctx);const post=b=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({v:1,b})}})).b,get=()=>JSON.parse(ctx.doGet()).b;
const rec=String.fromCharCode(0x2460+car)+'Аня',k=tr+'/'+car%6;post({[k]:[[rec,base-1000,now(),[]]]});const mine=W.missing(get());ok(mine&&mine[k].length===2,'неделе есть что дослать');const after=post(mine);ok(after[k].length===3&&after[k].some(r=>r[0]===rec),'рекорд трассы и строки недели лежат рядом и не мешают');ok(W.missing(after)===null,'второй раз не шлём');
const keep=JSON.stringify(W.all[c]);delete W.all[c];ok(W.take(get())&&JSON.stringify(W.all[c])===keep,'другой компьютер получил ту же таблицу');
{const q=W.say()||W.say();ok(q&&q[0]===c&&JSON.stringify(q).length<1500,'в комнате таблица уходит одним куском')}
{const l=JSON.stringify(W.all[c]);let q=0;for(let t=1;t<60&&!q;t+=.5){const m=B.say(t);if(m&&m[1]==='#')q=JSON.parse(JSON.stringify(m))}delete W.all[c];B.hear('друг',q);ok(q&&JSON.stringify(W.all[c])===l,'сосед по комнате получил таблицу недели')}
// неделя кончилась
SV.gar.stars=0;ok(W.prize()===null,'приз раньше времени не дают');shift=7*864e5;ok(W.cur()===c+1&&W.winner(c).name==='Борис'&&!W.winner(c+1),'победитель прошлой недели: Борис');const g=W.prize();ok(g&&g.now===W.PRIZE&&W.prize()===null,'приз победителю один раз, звёзд:',g&&g.now);ok(W.take(get())===false&&W.all[c].length===2,'строка прошлой недели остаётся прошлой неделей');
shift=14*7*864e5;ok(!W.merge(c,[row('Поздно',base-900,t0+99)]),'старые недели больше не меняются');console.log(bad?'ПЛОХО '+bad:'всё ок');process.exit(bad?1:0);
