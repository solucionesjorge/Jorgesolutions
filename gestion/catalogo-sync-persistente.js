'use strict';
// Adaptador de catálogo aislado: almacena existencias y marca de sincronización
// en una misma escritura atómica. No abrir sobre el catálogo público todavía.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {reconcile}=require('./sincronizacion-demo');
function openCatalogSync(directory,initialProducts){
 fs.mkdirSync(directory,{recursive:true,mode:0o700});
 const file=path.join(directory,'catalog-sync.json');
 function read(){const state=JSON.parse(fs.readFileSync(file,'utf8'));if(!Array.isArray(state.products)||!Object.hasOwn(state,'last'))throw Error('Estado de catálogo inválido');return state;}
 function write(state){
  const tmp=file+'.'+crypto.randomUUID()+'.tmp';
  let fd;
  try{fd=fs.openSync(tmp,'wx',0o600);fs.writeFileSync(fd,JSON.stringify(state));fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(tmp,file);}
  finally{if(fd!==undefined)fs.closeSync(fd);if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
 }
 if(!fs.existsSync(file)){if(!Array.isArray(initialProducts))throw Error('Catálogo inicial requerido');write({products:initialProducts,last:null});}
 return Object.freeze({
  read,
  apply(batch){const current=read();const next=reconcile(current.products,batch,current.last);if(next.changed)write({products:next.products,last:next.last});return {changed:next.changed,last:next.last};}
 });
}
module.exports={openCatalogSync};
if(require.main===module){
 const assert=require('node:assert/strict'),os=require('node:os'),{snapshot}=require('./sincronizacion-demo');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-catalog-'));
 try{
 const batch=snapshot({date:'2026-12-08',closed:true,items:[{id:'local',stock:2}]},new Map([['local','web']]));
 const first=openCatalogSync(dir,[{id:'web',stock:5,price:10,name:'Filtro'}]);
 assert.equal(first.apply(batch).changed,true);
 const second=openCatalogSync(dir);
 assert.equal(second.read().products[0].stock,2);
 assert.equal(second.read().products[0].price,10);
 assert.equal(second.apply(batch).changed,false);
 const invalid=snapshot({date:'2026-12-09',closed:true,items:[{id:'local',stock:1}]},new Map([['local','unknown']]));
 assert.throws(()=>second.apply(invalid),/desconocidas/);
 assert.equal(second.read().last.key,batch.key);
 console.log('Persistencia de sincronización aprobada');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
