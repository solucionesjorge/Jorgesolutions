'use strict';
// Prototipo de persistencia local, exclusivamente para pruebas.
// Un solo proceso escritor. No usar para datos reales ni exponer a Internet.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {sale,close}=require('./ventas-caja-demo');
function openDemo(directory, seed){
 const root=path.resolve(directory);fs.mkdirSync(root,{recursive:true,mode:0o700});
 const file=path.join(root,'demo-state.json');
 function read(){return JSON.parse(fs.readFileSync(file,'utf8'))}
 function save(value){
  const tmp=path.join(root,crypto.randomUUID()+'.tmp');
  const fd=fs.openSync(tmp,'wx',0o600);
  try{fs.writeFileSync(fd,JSON.stringify(value,null,2));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  try{fs.renameSync(tmp,file)}catch(e){fs.rmSync(tmp,{force:true});throw e}
 }
 if(!fs.existsSync(file))save({version:1,current:seed,history:[]});
 function apply(fn){const db=read();const result=fn(db);save(db);return result}
 return {
  read,
  setOpeningBank(amount,actor){return apply(db=>{const d=db.current;if(d.closed||Number.isSafeInteger(d.openingBank)||db.history.length)throw Error('Saldo inicial ya establecido o jornada no inicial');if(!Number.isSafeInteger(amount)||amount<0)throw Error('Saldo bancario inválido');d.openingBank=amount;d.openingBankAudit={actor,recordedAt:new Date().toISOString()};return {openingBank:amount};})},
  sell(input){return apply(db=>{
   const invoice=String(input.invoice||'').trim().toUpperCase();
   if(db.history.some(d=>d.sales.some(s=>s.invoice===invoice)))throw Error('Factura histórica duplicada');
   db.current=sale(db.current,input);return db.current;
  })},
  recordMovement(input,actor){return apply(db=>{
   if(db.current.closed)throw Error('Jornada cerrada');
   const {kind,account,amount}=input;
   const note=String(input.note||'').trim();
   if(!['expense','withdrawal','deposit','contribution'].includes(kind)||!['cash','transfer'].includes(account)||!Number.isSafeInteger(amount)||amount<=0||!note||note.length>500)throw Error('Movimiento inválido');
   const movement={id:crypto.randomUUID(),kind,account,amount,note,actor,recordedAt:new Date().toISOString()};
   db.current.movements.push(movement);
   return movement;
  })},
  receive(input,actor){return apply(db=>{
   if(db.current.closed)throw Error('Jornada cerrada');
   const {id,qty,reference,unitCost,account}=input;
   const ref=String(reference||'').trim().toUpperCase();
   if(!ref||ref.length>80||!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(unitCost)||unitCost<0||!['cash','transfer'].includes(account))throw Error('Entrada inválida');
   const item=db.current.items.find(p=>p.id===id);
   if(!item||!Number.isSafeInteger(item.stock)||item.stock<0||!Number.isSafeInteger(item.cost)||item.cost<0||!Number.isSafeInteger(item.stock+qty))throw Error('Existencias inválidas');
   const entries=db.current.receipts||[];
   if([...db.history,db.current].some(d=>(d.receipts||[]).some(e=>e.reference===ref&&e.id===id)))throw Error('Entrada duplicada');
   const amount=qty*unitCost,oldValue=item.stock*item.cost;
   if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(oldValue+amount))throw Error('Importe fuera de rango');
   const previousCost=item.cost;
   item.stock+=qty;
   item.cost=Math.round((oldValue+amount)/item.stock);
   const entry={id,qty,reference:ref,unitCost,amount,account,previousCost,newCost:item.cost,actor,recordedAt:new Date().toISOString()};
   if(amount>0)db.current.movements.push({id:crypto.randomUUID(),kind:'purchase',account,amount,note:'Compra '+ref+' / '+id,actor,recordedAt:entry.recordedAt});
   db.current.receipts=[...entries,entry];
   return {id,stock:item.stock,entry};
  })},
  closeDay(counted){return apply(db=>{db.current=close(db.current,counted);return db.current.report})},
  nextDay(date,openingCash){return apply(db=>{
   if(!db.current.closed)throw Error('Cerrar jornada anterior primero');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<=db.current.date)throw Error('Fecha inválida');
   if(!Number.isSafeInteger(openingCash)||openingCash<0)throw Error('Saldo inicial inválido');
   db.history.push(db.current);
   const previous=db.current; let openingBank=previous.openingBank; if(Number.isSafeInteger(openingBank)){ for(const sale of previous.sales)if(sale.method==='transfer')openingBank+=sale.total; for(const m of previous.movements)if(m.account==='transfer')openingBank+=['deposit','contribution','bankTransferIn'].includes(m.kind)?m.amount:-m.amount; if(!Number.isSafeInteger(openingBank))throw Error('Saldo bancario fuera de rango'); } db.current={date,items:previous.items,sales:[],movements:[],openingCash,...(Number.isSafeInteger(openingBank)?{openingBank}:{}),closed:false};
   return db.current;
  })},
  backup(){const dest=path.join(root,'backup-'+crypto.randomUUID()+'.json');const snapshot=fs.readFileSync(file);const fd=fs.openSync(dest,'wx',0o600);try{fs.writeFileSync(fd,snapshot);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}return dest},
  backupBundle(){
   const state=read(), queueFile=path.join(root,'sync-queue.json');
   const queue=fs.existsSync(queueFile)?JSON.parse(fs.readFileSync(queueFile,'utf8')):{rows:[],last:null};
   const payload=JSON.stringify({state,queue});
   const bundle={version:1,payload,sha256:crypto.createHash('sha256').update(payload).digest('hex')};
   const dest=path.join(root,'bundle-'+crypto.randomUUID()+'.json');
   const fd=fs.openSync(dest,'wx',0o600);
   try{fs.writeFileSync(fd,JSON.stringify(bundle));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   return dest;
  },
  backupBundle(){
   // Copia coherente en un único proceso escritor; no sustituye un respaldo externo.
   const state=read(),queuePath=path.join(root,'sync-queue.json');
   const queue=fs.existsSync(queuePath)?JSON.parse(fs.readFileSync(queuePath,'utf8')):{rows:[],last:null};
   const payload=JSON.stringify({state,queue});
   const bundle={format:'sj-demo-bundle-v1',payload,sha256:crypto.createHash('sha256').update(payload).digest('hex')};
   const dest=path.join(root,'bundle-'+crypto.randomUUID()+'.json');
   const fd=fs.openSync(dest,'wx',0o600);
   try{fs.writeFileSync(fd,JSON.stringify(bundle));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   return dest;
  },
  restoreBundle(backupFile,destination){
   const bundle=JSON.parse(fs.readFileSync(backupFile,'utf8'));
   if(bundle.format!=='sj-demo-bundle-v1'||typeof bundle.payload!=='string'||crypto.createHash('sha256').update(bundle.payload).digest('hex')!==bundle.sha256)throw Error('Integridad de copia incorrecta');
   const {state,queue}=JSON.parse(bundle.payload);
   if(state?.version!==1||!state.current||!Array.isArray(state.history)||!Array.isArray(queue?.rows))throw Error('Copia incompatible');
   for(const d of [...state.history,state.current])if(!Array.isArray(d.items)||!Array.isArray(d.sales)||!Array.isArray(d.movements)||typeof d.date!=='string'||!Number.isSafeInteger(d.openingCash)||typeof d.closed!=='boolean')throw Error('Copia incompleta');
   const target=path.resolve(destination);
   // Nunca sobrescribir una instalación existente.
   fs.mkdirSync(target,{mode:0o700});
   try{for(const [name,value] of [['demo-state.json',state],['sync-queue.json',queue]]){const fd=fs.openSync(path.join(target,name),'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(value));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}}}catch(e){fs.rmSync(target,{recursive:true,force:true});throw e}
   return {date:state.current.date,pending:queue.rows.length};
  },
  verifyBackup(backupFile){
   const snapshot=fs.readFileSync(backupFile),data=JSON.parse(snapshot.toString('utf8'));
   if(data.version!==1||!data.current||!Array.isArray(data.history))throw Error('Copia incompatible');
   for(const d of [...data.history,data.current])if(!Array.isArray(d.items)||!Array.isArray(d.sales)||!Array.isArray(d.movements)||typeof d.date!=='string'||!Number.isSafeInteger(d.openingCash)||typeof d.closed!=='boolean')throw Error('Copia incompleta');
   return {sha256:crypto.createHash('sha256').update(snapshot).digest('hex'),date:data.current.date,days:data.history.length+1};
  }
 }
}
module.exports={openDemo};
if(require.main===module){
 const assert=require('node:assert/strict'),os=require('node:os');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-demo-'));
 try{
 const seed={date:'2026-12-08',items:[{id:'DEMO',stock:5,price:1000,cost:600}],sales:[],movements:[],openingCash:5000,openingBank:12000,closed:false};
 let db=openDemo(dir,seed);
 assert.throws(()=>db.setOpeningBank(100,'owner'),/establecido/);
 db.sell({invoice:'001',method:'cash',paid:2000,lines:[{id:'DEMO',qty:2}]});
 db=openDemo(dir,seed);assert.equal(db.read().current.items[0].stock,3);
 assert.equal(db.closeDay(7000).difference,0);
 db.nextDay('2026-12-09',7000);
 assert.equal(db.read().history.length,1);assert.equal(db.read().current.openingBank,12000);
 assert.throws(()=>db.sell({invoice:'001',method:'cash',paid:1000,lines:[{id:'DEMO',qty:1}]}),/duplicada/);
 const backup=db.backup();assert.equal(JSON.parse(fs.readFileSync(backup,'utf8')).current.items[0].stock,3);
 const verified=db.verifyBackup(backup);assert.equal(verified.days,2);assert.equal(verified.date,'2026-12-09');assert.match(verified.sha256,/^[a-f0-9]{64}$/);
 const recovery=fs.mkdtempSync(path.join(os.tmpdir(),'sj-recovery-'));
 try{fs.copyFileSync(backup,path.join(recovery,'demo-state.json'),fs.constants.COPYFILE_EXCL);const restored=openDemo(recovery,seed);assert.deepEqual(restored.read(),db.read());assert.throws(()=>restored.sell({invoice:'001',method:'cash',paid:1000,lines:[{id:'DEMO',qty:1}]}),/duplicada/);const bad=path.join(recovery,'invalid.json');fs.writeFileSync(bad,JSON.stringify({version:1,current:{},history:[]}));assert.throws(()=>db.verifyBackup(bad),/incompleta/)}finally{fs.rmSync(recovery,{recursive:true,force:true})}
 const bundle=JSON.parse(fs.readFileSync(db.backupBundle(),'utf8'));assert.equal(bundle.sha256,crypto.createHash('sha256').update(bundle.payload).digest('hex'));assert.deepEqual(JSON.parse(bundle.payload).state,db.read());assert.deepEqual(JSON.parse(bundle.payload).queue,{rows:[],last:null});
 const {openQueue}=require('./cola-sync-demo'),{snapshot}=require('./sincronizacion-demo');
 const q=openQueue(dir),batch=snapshot(db.read().history[0],new Map([['DEMO','web-demo']]));
 q.enqueue(batch);
 const bundle=db.backupBundle(),target=path.join(dir,'restored-bundle');
 assert.equal(db.restoreBundle(bundle,target).pending,1);
 assert.deepEqual(openDemo(target,seed).read(),db.read());
 assert.deepEqual(openQueue(target).pending(),q.pending());
 assert.throws(()=>db.restoreBundle(bundle,target),/EEXIST/);
 const corrupt=JSON.parse(fs.readFileSync(bundle,'utf8'));corrupt.payload+=' ';
 const badBundle=path.join(dir,'bad-bundle.json');fs.writeFileSync(badBundle,JSON.stringify(corrupt));
 assert.throws(()=>db.restoreBundle(badBundle,path.join(dir,'bad-restore')),/Integridad/);
 console.log('Pruebas de persistencia local aprobadas');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
