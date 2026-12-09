'use strict';
// Protección del futuro endpoint de sincronización. Desactivado sin secreto.
const crypto=require('node:crypto');
function authorized(header,secret){
 if(typeof secret!=='string'||Buffer.byteLength(secret)<32||typeof header!=='string'||!header.startsWith('Bearer '))return false;
 const digest=v=>crypto.createHash('sha256').update(v).digest();
 return crypto.timingSafeEqual(digest(header.slice(7)),digest(secret));
}
function handleSync({authorization,secret,batch,apply}){
 if(!authorized(authorization,secret))return {status:401,body:{error:'No autorizado'}};
 try{
  const result=apply(batch);
  return {status:200,body:{accepted:true,key:result.key,changed:result.changed}};
 }catch{return {status:409,body:{error:'Sincronización rechazada; revisar lote y catálogo'}};}
}
module.exports={authorized,handleSync};
if(require.main===module){
 const assert=require('node:assert/strict');
 const secret=crypto.randomBytes(32).toString('hex');let calls=0;
 const apply=()=>{calls++;return {key:'test',changed:true}};
 for(const authorization of [undefined,'Bearer incorrecto','Basic '+secret]){
  assert.equal(handleSync({authorization,secret,apply}).status,401);
 }
 assert.equal(handleSync({authorization:'Bearer '+secret,apply}).status,401);
 assert.equal(calls,0);
 const ok=handleSync({authorization:'Bearer '+secret,secret,apply});
 assert.deepEqual(ok,{status:200,body:{accepted:true,key:'test',changed:true}});
 assert.equal(calls,1);
 const bad=handleSync({authorization:'Bearer '+secret,secret,apply:()=>{throw Error('dato privado')}});
 assert.equal(bad.status,409);assert(!JSON.stringify(bad).includes('dato privado'));
 console.log('Pruebas de autorización de sincronización aprobadas');
}
