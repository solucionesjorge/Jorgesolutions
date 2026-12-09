'use strict';
// Herramienta de preparación sin conexión ni escritura en catálogo.
const fs=require('node:fs');
function prepare(products){
 if(!Array.isArray(products)||!products.length)throw Error('Catálogo vacío o inválido');
 const seen=new Set();
 return products.map(p=>{
  if(typeof p.id!=='string'||!p.id.trim()||seen.has(p.id))throw Error('Identificador inválido o duplicado');
  seen.add(p.id);
  return {localId:p.id,webId:p.id,name:String(p.name||''),brand:String(p.brand||''),model:String(p.model||''),sku:String(p.sku||''),stockWeb:Number.isSafeInteger(p.stock)&&p.stock>=0?p.stock:null,stockFisico:null,costoCentavos:null,precioWeb:p.price??null,moneda:p.currency??null};
 });
}
function finalize(products,rows){
 const expected=prepare(products);
 if(!Array.isArray(rows)||rows.length!==expected.length)throw Error('Conciliación incompleta');
 const byId=new Map(rows.map(r=>[r.localId,r]));
 if(byId.size!==rows.length)throw Error('Referencias duplicadas');
 const items=[],links=[];
 for(const p of expected){
  const r=byId.get(p.localId);
  if(!r||r.webId!==p.webId)throw Error('Vinculación incorrecta: '+p.name);
  if(!Number.isSafeInteger(r.stockFisico)||r.stockFisico<0||!Number.isSafeInteger(r.costoCentavos)||r.costoCentavos<0)throw Error('Falta recuento físico o costo: '+p.name);
  if(p.moneda!=='USD'||typeof p.precioWeb!=='number'||!Number.isFinite(p.precioWeb)||p.precioWeb<0)throw Error('Precio USD no confirmado: '+p.name);
  const price=Math.round(p.precioWeb*100);
  if(!Number.isSafeInteger(price)||Math.abs(price-p.precioWeb*100)>1e-6)throw Error('Precio fuera de rango');
  items.push({id:p.localId,name:p.name,brand:p.brand,model:p.model,sku:p.sku,stock:r.stockFisico,cost:r.costoCentavos,price});
  links.push({localId:p.localId,webId:p.webId});
 }
 return {items,links};
}
// Semilla de ensayo: exclusivamente cantidades y costos ficticios, sin publicación.
function rehearsal(products){
 const rows=prepare(products).map(r=>({...r,stockFisico:5,costoCentavos:0}));
 const {items,links}=finalize(products,rows);
 return {items:items.map(p=>({...p,cost:Math.floor(p.price/2)})),links};
}
module.exports={prepare,finalize,rehearsal};
if(require.main===module){
 if(process.argv[2]==='--test'){
  const assert=require('node:assert/strict');
  const rows=prepare([{id:'a',name:'Filtro',stock:8,price:10,currency:'USD'}]);
  assert.equal(rows[0].webId,'a');assert.equal(rows[0].stockWeb,8);assert.equal(rows[0].stockFisico,null);assert.equal(rows[0].costoCentavos,null);
  assert.throws(()=>prepare([{id:'a'},{id:'a'}]),/duplicado/);
  const source=[{id:'a',name:'Filtro',stock:8,price:10,currency:'USD'}];
  assert.throws(()=>finalize(source,rows),/Falta recuento/);
  const ready=finalize(source,[{...rows[0],stockFisico:3,costoCentavos:600}]);
  assert.equal(ready.items[0].stock,3);assert.equal(ready.items[0].price,1000);assert.equal(ready.items[0].cost,600);
  assert.deepEqual(ready.links,[{localId:'a',webId:'a'}]);
  assert.throws(()=>finalize(source,[{...rows[0],webId:'otro'}]),/Vinculación/);
  const rehearsalData=rehearsal(source);
  assert.equal(rehearsalData.items[0].stock,5);assert.equal(rehearsalData.items[0].cost,500);
  const {openService}=require('./servicio-demo'),os=require('node:os'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-catalog-rehearsal-'));
  try{
   const service=openService(dir,{date:'2026-12-09',items:rehearsalData.items,sales:[],movements:[],openingCash:0,closed:false},{links:new Map(rehearsalData.links.map(r=>[r.localId,r.webId])),send:async()=>{throw Error('Red deshabilitada para ensayo')}});
   const owner={role:'owner',active:true},operator={role:'operator',active:true};
   service.sell(operator,{invoice:'ENSAYO-1',method:'cash',paid:1000,lines:[{id:'a',qty:1}]});
   assert.equal(service.catalog(operator)[0].stock,4);
   assert.equal(service.close(operator,1000).syncStatus,'pending');
   assert.equal(service.finance(owner).current.report.operatingProfit,500);
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
  console.log('Conciliación e integración local de catálogo aprobadas');
 }else if(process.argv[2]==='--finalize'){
  const [source,recount,destination]=process.argv.slice(3);
  if(!source||!recount||!destination)throw Error('Uso: --finalize origen.json conciliacion.json inventario-privado.json');
  const result=finalize(JSON.parse(fs.readFileSync(source,'utf8')),JSON.parse(fs.readFileSync(recount,'utf8')));
  fs.writeFileSync(destination,JSON.stringify(result,null,2),{flag:'wx',mode:0o600});
  console.log('Inventario privado preparado; no se ha publicado ningún cambio.');
 }else{
  const [source,destination]=process.argv.slice(2);
  if(!source||!destination)throw Error('Uso: node gestion/preparar-catalogo.js origen.json conciliacion.json');
  const rows=prepare(JSON.parse(fs.readFileSync(source,'utf8')));
  fs.writeFileSync(destination,JSON.stringify(rows,null,2),{flag:'wx',mode:0o600});
  console.log('Referencias preparadas: '+rows.length+'. Completar recuento físico y costos antes de importar.');
 }
}
