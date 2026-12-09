'use strict';
// Recupera cierres persistidos incluso si se interrumpe el proceso antes de encolarlos.
const {snapshot}=require('./sincronizacion-demo');
const {openQueue}=require('./cola-sync-demo');
function openCloseSync(directory,readState,links,send){
 const queue=openQueue(directory);
 function recover(){
  const state=readState();
  const days=[...state.history,state.current].filter(d=>d.closed);
  // El servidor recibe el estado completo más reciente; no reenviar jornadas antiguas.
  const latest=days.sort((a,b)=>b.date.localeCompare(a.date))[0];
  if(latest)queue.enqueue(snapshot(latest,links));
  return queue.pending().length;
 }
 return {recover,pending:()=>queue.pending(),async flush(){recover();return queue.flush(send)}};
}
module.exports={openCloseSync};
if(require.main===module){
 const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-close-sync-'));
 (async()=>{try{
 const day={date:'2026-12-08',closed:true,items:[{id:'a',stock:2,cost:500}]};
 const read=()=>({current:day,history:[]}),links=new Map([['a','web-a']]);
 let sync=openCloseSync(dir,read,links,async()=>{throw Error('Sin Internet')});
 await assert.rejects(sync.flush(),/Sin Internet/);assert.equal(sync.pending().length,1);
 sync=openCloseSync(dir,read,links,async b=>{assert.deepEqual(b.updates,[{id:'web-a',stock:2}]);return {accepted:true,key:b.key}});
 assert.equal(await sync.flush(),1);assert.equal(sync.pending().length,0);
 console.log('Recuperación de cierre y envío aprobados');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
}
