'use strict';
// Configuración explícita para el futuro programa local. No contiene secretos.
const {createSender}=require('./cliente-sync');
function configureSync({env=process.env,items,links,fetchImpl}){
 if(env.GESTION_SYNC_ENABLED!=='1')return undefined;
 if(!Array.isArray(items)||!items.length||!Array.isArray(links))throw Error('Inventario o referencias no configuradas');
 const local=new Set(items.map(p=>p.id)),map=new Map(),remote=new Set();
 if(local.size!==items.length)throw Error('Identificadores locales duplicados');
 for(const row of links){
  if(!row||typeof row.localId!=='string'||typeof row.webId!=='string'||!row.webId.trim()||!local.has(row.localId)||map.has(row.localId)||remote.has(row.webId))throw Error('Vinculación de catálogo inválida');
  map.set(row.localId,row.webId);remote.add(row.webId);
 }
 if(map.size!==local.size)throw Error('Faltan referencias por vincular');
 const origin=env.GESTION_SYNC_ORIGIN;
 if(origin!=='https://www.solucionesjorge.com'&&origin!=='https://solucionesjorge.com')throw Error('Dominio no autorizado');
 return {links:map,send:createSender({origin,secret:env.GESTION_SYNC_SECRET,fetchImpl})};
}
module.exports={configureSync};
if(require.main===module){
 const assert=require('node:assert/strict'),crypto=require('node:crypto');
 const env={GESTION_SYNC_ENABLED:'1',GESTION_SYNC_ORIGIN:'https://www.solucionesjorge.com',GESTION_SYNC_SECRET:crypto.randomBytes(32).toString('hex')};
 const items=[{id:'local'}],links=[{localId:'local',webId:'remote'}];
 assert.equal(configureSync({env:{}}),undefined);
 assert.throws(()=>configureSync({env,items,links:[]}),/Faltan/);
 assert.throws(()=>configureSync({env:{...env,GESTION_SYNC_ORIGIN:'https://example.com'},items,links}),/Dominio/);
 assert.throws(()=>configureSync({env:{...env,GESTION_SYNC_SECRET:''},items,links}),/Credencial/);
 assert.equal(configureSync({env,items,links}).links.get('local'),'remote');
 console.log('Configuración de sincronización aprobada');
}
