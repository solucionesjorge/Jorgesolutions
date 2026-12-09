'use strict';
// Adaptador para catálogo existente (un proceso escritor). No se activa por sí solo.
// La marca se guarda junto a cada producto afectado en la misma escritura.
const {reconcile}=require('./sincronizacion-demo');
function applyCatalogBatch(store,batch){
 const products=store.getProducts();
 if(!Array.isArray(products)||!products.length)throw Error('Catálogo no disponible');
 let last=null;
 for(const p of products){
  const m=p._gestionSync;
  if(m&&(!last||m.date>last.date))last=m;
  else if(m&&last&&m.date===last.date&&m.key!==last.key)throw Error('Estado de sincronización inconsistente');
 }
 const result=reconcile(products,batch,last);
 if(result.changed){
  const ids=new Set(batch.updates.map(u=>u.id));
  if(!ids.size)throw Error('Lote vacío');
  store.saveProducts(result.products.map(p=>ids.has(p.id)?{...p,_gestionSync:result.last}:p));
 }
 return {accepted:true,key:batch.key,changed:result.changed};
}
module.exports={applyCatalogBatch};
if(require.main===module){
 const assert=require('node:assert/strict'),{snapshot}=require('./sincronizacion-demo');
 let products=[{id:'a',stock:5,price:10,available:true,name:'Filtro'}],writes=0;
 const store={getProducts:()=>structuredClone(products),saveProducts:p=>{products=p;writes++}};
 const batch=snapshot({closed:true,date:'2026-12-08',items:[{id:'local',stock:2}]},new Map([['local','a']]));
 assert.equal(applyCatalogBatch(store,batch).changed,true);
 assert.equal(products[0].stock,2);assert.equal(products[0].price,10);
 assert.equal(applyCatalogBatch(store,batch).changed,false);assert.equal(writes,1);
 const invalid=snapshot({closed:true,date:'2026-12-09',items:[{id:'local',stock:1}]},new Map([['local','unknown']]));
 assert.throws(()=>applyCatalogBatch(store,invalid),/desconocidas/);assert.equal(writes,1);
 console.log('Pruebas de adaptador de catálogo aprobadas');
}
