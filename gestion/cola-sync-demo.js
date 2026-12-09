'use strict';
// Cola persistente de demostración, un único proceso escritor.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function openQueue(dir){
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const file=path.join(dir,'sync-queue.json');
 function read(){const raw=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{rows:[],last:null};return Array.isArray(raw)?{rows:raw,last:null}:raw}
 function write(rows){const tmp=file+'.'+crypto.randomUUID();try{fs.writeFileSync(tmp,JSON.stringify(rows),{mode:0o600,flag:'wx'});fs.renameSync(tmp,file)}finally{fs.rmSync(tmp,{force:true})}}
 let sending=false;
 return {
  pending(){return read().rows},
  enqueue(batch){
   if(!batch||!Array.isArray(batch.updates)||!/^\d{4}-\d{2}-\d{2}$/.test(batch.date))throw Error('Lote inválido');
   const clean={date:batch.date,updates:batch.updates.map(u=>({id:u.id,stock:u.stock})),key:batch.key};
   const key=crypto.createHash('sha256').update(JSON.stringify({date:clean.date,updates:clean.updates})).digest('hex');
   if(key!==clean.key)throw Error('Integridad incorrecta');
   const state=read(),rows=state.rows;if(state.last?.key===key||rows.some(r=>r.key===key))return false;
   if(state.last&&clean.date<=state.last.date)throw Error('Cierre ya confirmado o anterior');
   if(rows.some(r=>r.date===clean.date))throw Error('Conflicto de cierre');
   rows.push(clean);rows.sort((a,b)=>a.date.localeCompare(b.date));write({...state,rows});return true;
  },
  async flush(send){
   if(sending)throw Error('Envío en curso');sending=true;
   try{let count=0;for(const batch of read().rows){
    const receipt=await send(batch);
    if(receipt?.key!==batch.key||receipt.accepted!==true)throw Error('Confirmación no válida');
    const state=read();write({rows:state.rows.filter(r=>r.key!==batch.key),last:{date:batch.date,key:batch.key}});count++;
   }return count}finally{sending=false}
  }
 };
}
module.exports={openQueue};
if(require.main===module){
 const assert=require('node:assert/strict'),os=require('node:os'),{snapshot}=require('./sincronizacion-demo');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-queue-'));
 (async()=>{try{
 const batch=snapshot({closed:true,date:'2026-12-08',items:[{id:'a',stock:3,cost:900}]},new Map([['a','web-a']]));
 let q=openQueue(dir);assert(q.enqueue(batch));assert(!q.enqueue(batch));
 await assert.rejects(q.flush(async()=>{throw Error('Sin conexión')}),/Sin conexión/);
 q=openQueue(dir);assert.equal(q.pending().length,1);
 const recovery=fs.mkdtempSync(path.join(os.tmpdir(),'sj-queue-recovery-'));
 try{fs.copyFileSync(path.join(dir,'sync-queue.json'),path.join(recovery,'sync-queue.json'),fs.constants.COPYFILE_EXCL);let restored=openQueue(recovery);assert.deepEqual(restored.pending(),q.pending());assert.equal(await restored.flush(async b=>({accepted:true,key:b.key})),1);restored=openQueue(recovery);assert(!restored.enqueue(batch));assert.equal(restored.pending().length,0);fs.copyFileSync(path.join(recovery,'sync-queue.json'),path.join(dir,'confirmed-recovery.json'),fs.constants.COPYFILE_EXCL);assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'confirmed-recovery.json'),'utf8')).last.key,batch.key);}finally{fs.rmSync(recovery,{recursive:true,force:true})}
 await assert.rejects(q.flush(async()=>({accepted:true,key:'incorrecta'})),/Confirmación/);
 assert.equal(await q.flush(async b=>({accepted:true,key:b.key})),1);
 assert.equal(q.pending().length,0);q=openQueue(dir);assert(!q.enqueue(batch));assert.equal(q.pending().length,0);console.log('Pruebas de cola persistente aprobadas');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
}
