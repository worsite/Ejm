import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const src = fs.readFileSync(new URL('../public/sw.js', import.meta.url),'utf8');
function run(wins){
  const h={}; const shown=[]; const log=[];
  const self={addEventListener:(t,f)=>h[t]=f, skipWaiting(){}, registration:{showNotification:async(t,o)=>shown.push([t,o])},
    clients:{matchAll:async()=>wins, openWindow:async(u)=>log.push(['open',u]), claim(){}}};
  vm.runInNewContext(src,{self,caches:{keys:async()=>[]},fetch,URL,console});
  return {h,shown,log};
}
let r=run([{visibilityState:'visible'}]); let p; r.h.push({data:{json:()=>({title:'T',body:'B',alertId:'1'})},waitUntil:(x)=>p=x}); await p;
assert.equal(r.shown.length,0,'app visible: no duplica');
r=run([]); r.h.push({data:{json:()=>({title:'T',body:'Robo a 500 m',alertId:'1'})},waitUntil:(x)=>p=x}); await p;
assert.equal(r.shown.length,1); assert.equal(r.shown[0][1].requireInteraction,true); assert.ok(r.shown[0][1].vibrate.length>3);
const msgs=[]; r=run([{focus:async()=>{},postMessage:(m)=>msgs.push(m)}]);
r.h.notificationclick({notification:{close(){},data:{url:'./?alerta=1'}},waitUntil:(x)=>p=x}); await p; assert.equal(JSON.stringify(msgs),'[{"t":"alert-click"}]');
r=run([]); r.h.notificationclick({notification:{close(){},data:{url:'./?alerta=1'}},waitUntil:(x)=>p=x}); await p; assert.equal(JSON.stringify(r.log),'[["open","./?alerta=1"]]');
console.log('sw push OK');
