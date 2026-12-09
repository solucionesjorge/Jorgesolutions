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
module.exports={prepare};
if(require.main===module){
 if(process.argv[2]==='--test'){
  const assert=require('node:assert/strict');
  const rows=prepare([{id:'a',name:'Filtro',stock:8,price:10,currency:'USD'}]);
  assert.equal(rows[0].webId,'a');assert.equal(rows[0].stockWeb,8);assert.equal(rows[0].stockFisico,null);assert.equal(rows[0].costoCentavos,null);
  assert.throws(()=>prepare([{id:'a'},{id:'a'}]),/duplicado/);
  console.log('Conciliación de catálogo aprobada');
 }else{
  const [source,destination]=process.argv.slice(2);
  if(!source||!destination)throw Error('Uso: node gestion/preparar-catalogo.js origen.json conciliacion.json');
  const rows=prepare(JSON.parse(fs.readFileSync(source,'utf8')));
  fs.writeFileSync(destination,JSON.stringify(rows,null,2),{flag:'wx',mode:0o600});
  console.log('Referencias preparadas: '+rows.length+'. Completar recuento físico y costos antes de importar.');
 }
}
