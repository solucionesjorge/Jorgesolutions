'use strict';
// Cliente Node local. La credencial nunca se entrega al navegador.
function createSender({origin,secret,fetchImpl=globalThis.fetch,timeoutMs=15000}){
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Origen HTTPS requerido');
 if(typeof secret!=='string'||Buffer.byteLength(secret)<32)throw Error('Credencial de sincronización requerida');
 const endpoint=new URL('/api/gestion/sync',url);
 return async batch=>{
  const response=await fetchImpl(endpoint,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+secret},body:JSON.stringify(batch),signal:AbortSignal.timeout(timeoutMs)});
  if(!response.ok)throw Error('Sincronización no confirmada: HTTP '+response.status);
  const result=await response.json();
  if(result?.accepted!==true||result.key!==batch.key)throw Error('Confirmación no válida');
  return {accepted:true,key:result.key};
 };
}
module.exports={createSender};
if(require.main===module){
 const assert=require('node:assert/strict'),crypto=require('node:crypto');
 (async()=>{
 const secret=crypto.randomBytes(32).toString('hex'),batch={key:'test',date:'2026-12-08',updates:[]};
 assert.throws(()=>createSender({origin:'http://example.com',secret}),/HTTPS/);
 const send=createSender({origin:'https://example.com',secret,fetchImpl:async(url,opt)=>{
  assert.equal(url.href,'https://example.com/api/gestion/sync');assert.equal(opt.redirect,'error');assert.equal(opt.headers.Authorization,'Bearer '+secret);assert.deepEqual(JSON.parse(opt.body),batch);
  return {ok:true,json:async()=>({accepted:true,key:batch.key})};
 }});
 assert.deepEqual(await send(batch),{accepted:true,key:'test'});
 const bad=createSender({origin:'https://example.com',secret,fetchImpl:async()=>({ok:true,json:async()=>({accepted:true,key:'wrong'})})});
 await assert.rejects(bad(batch),/Confirmación/);
 console.log('Pruebas del cliente HTTPS aprobadas');
 })().catch(e=>{console.error(e);process.exitCode=1});
}
