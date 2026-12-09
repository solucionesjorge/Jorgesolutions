'use strict';
// Adaptador puro de sincronización. No escribe en el catálogo real.
const crypto=require('node:crypto');
function snapshot(day,links){
 if(!day.closed||!/^\d{4}-\d{2}-\d{2}$/.test(day.date))throw Error('Jornada no cerrada o fecha inválida');
 const ids=new Set(),updates=[];
 for(const p of day.items){
  const id=links instanceof Map?links.get(p.id):undefined;
  if(typeof id!=='string'||!id||ids.has(id)||!Number.isSafeInteger(p.stock)||p.stock<0)throw Error('Referencia no vinculada, duplicada o stock inválido');
  ids.add(id);updates.push({id,stock:p.stock});
 }
 updates.sort((a,b)=>a.id.localeCompare(b.id));
 const payload={date:day.date,updates};
 return {...payload,key:crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')};
}
function reconcile(products,batch,last){
 if(!batch||!Array.isArray(batch.updates)||!/^\d{4}-\d{2}-\d{2}$/.test(batch.date))throw Error('Lote inválido');
 const key=crypto.createHash('sha256').update(JSON.stringify({date:batch.date,updates:batch.updates})).digest('hex');
 if(key!==batch.key)throw Error('Integridad incorrecta');
 if(Object.keys(batch).sort().join(',')!=='date,key,updates')throw Error('Campos no autorizados');
 if(last?.key===key)return {products,last,changed:false};
 if(last&&batch.date<=last.date)throw Error('Cierre anterior o conflicto de fecha');
 const map=new Map();
 for(const u of batch.updates){
  if(!u||Object.keys(u).sort().join(',')!=='id,stock'||typeof u.id!=='string'||!u.id||map.has(u.id)||!Number.isSafeInteger(u.stock)||u.stock<0)throw Error('Actualización inválida');
  map.set(u.id,u.stock);
 }
 const found=new Set();
 const next=products.map(p=>{
  if(!map.has(p.id))return p;
  if(found.has(p.id))throw Error('ID duplicado en catálogo');
  found.add(p.id);const stock=map.get(p.id);
  return {...p,stock,inStock:stock>0};
 });
 if(found.size!==map.size)throw Error('Referencias desconocidas en web');
 return {products:next,last:{date:batch.date,key},changed:true};
}
module.exports={snapshot,reconcile};
if(require.main===module){
 const assert=require('node:assert/strict');
 const day={date:'2026-12-08',closed:true,items:[{id:'local',stock:3,cost:600,price:1000}]};
 const batch=snapshot(day,new Map([['local','web-id']]));
 assert.deepEqual(batch.updates,[{id:'web-id',stock:3}]);
 const products=[{id:'web-id',stock:5,price:10,name:'Filtro',available:true},{id:'other',stock:8}];
 const applied=reconcile(products,batch,null);
 assert.equal(applied.products[0].stock,3);assert.equal(applied.products[0].price,10);assert.equal(products[0].stock,5);
 assert.equal(reconcile(applied.products,batch,applied.last).changed,false);
 assert.throws(()=>snapshot(day,new Map()),/vinculada/);
 assert.throws(()=>reconcile([],batch,null),/desconocidas/);
 assert.throws(()=>reconcile(products,{...batch,updates:[{id:'web-id',stock:9}]},null),/Integridad/);
 const privateUpdate={date:batch.date,updates:[{id:'web-id',stock:3,cost:600}]};
 privateUpdate.key=crypto.createHash('sha256').update(JSON.stringify(privateUpdate)).digest('hex');
 assert.throws(()=>reconcile(products,privateUpdate,null),/Actualización inválida/);
 assert.throws(()=>reconcile(products,{...batch,profit:100},null),/Campos no autorizados/);
 console.log('Pruebas de intercambio de existencias aprobadas');
}
