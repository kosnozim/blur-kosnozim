const L=require('./lib.js');(async()=>{const q=process.argv[2]||0,tr=process.argv[3]||0,b=await L.launch(),p=await b.newPage({viewport:{width:1280,height:720}});L.watch(p,'solo');const T0=Date.now();
await p.goto('http://localhost:8123/?q='+q);await p.waitForSelector('#menu:not([hidden])',{timeout:90000});console.log('boot',Date.now()-T0);await p.waitForTimeout(1500);await p.screenshot({path:'n1.png'});
await p.fill('#nick','Нозим');await p.click('#bSolo');await p.selectOption('#sTr',String(tr));await p.waitForTimeout(1500);await p.screenshot({path:'n2.png'});
await p.evaluate(L.pilot);await p.evaluate(()=>{window.__go=true});await p.click('#bGo');await p.waitForTimeout(5000);await p.screenshot({path:'n3.png'});await p.waitForTimeout(14000);await p.screenshot({path:'n4.png'});await p.waitForTimeout(9000);await p.screenshot({path:'n5.png'});
console.log(JSON.stringify(await p.evaluate(()=>({ph:SV.game.phase,rt:SV.rules.raceTime(),me:[SV.game.me.total,SV.game.me.hp,SV.game.me.wind],rank:SV.game.rank.map(e=>e.name+':'+Math.round(e.total||0)+':'+Math.round(e.hp)),objs:SV.game.objs.length,feed:document.getElementById('feed').innerText}))));
await b.close()})()
