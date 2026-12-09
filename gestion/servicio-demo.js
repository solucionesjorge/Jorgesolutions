'use strict';
// Integración de prueba local. actor debe proceder de autenticación del servidor,
// nunca de un parámetro controlado por el navegador. Aún no es una API HTTP.
const {openDemo}=require('./persistencia-demo');
const {requirePermission,catalogView}=require('./permisos-demo');
const {openCloseSync}=require('./cierre-sync');
function openService(directory,seed,syncOptions){
 const db=openDemo(directory,seed);
 const sync=syncOptions?openCloseSync(directory,db.read,syncOptions.links,syncOptions.send):null;
 return Object.freeze({
  catalog(actor){return catalogView(actor,db.read().current.items)},
  sell(actor,input){
   requirePermission(actor,'sale.record');
   const state=db.sell(input),last=state.sales.at(-1);
   return {invoice:last.invoice,total:last.total,method:last.method,lines:last.lines.map(({id,qty,price})=>({id,qty,price}))};
  },
  receive(actor,input){
   requirePermission(actor,'inventory.receive');
   requirePermission(actor,'cost.write');
   return db.receive(input,actor.username||actor.role);
  },
  movement(actor,input){
   requirePermission(actor,'cash.record');
   return db.recordMovement(input,actor.username||actor.role);
  },
  close(actor,counted){
   requirePermission(actor,'cash.close');
   const r=db.closeDay(counted);
   let syncStatus='disabled';
   if(sync){try{sync.recover();syncStatus=sync.pending().length?'pending':'confirmed'}catch{syncStatus='error'}}
   return {expected:r.expected,counted:r.counted,difference:r.difference,revenue:r.revenue,transferSales:r.transferSales,lowStock:r.lowStock,syncStatus};
  },
  async publish(actor){
   requirePermission(actor,'sync.publish');
   if(!sync)return {status:'disabled'};
   try{const sent=await sync.flush();return {status:'confirmed',sent,pending:sync.pending().length}}catch{return {status:'pending',pending:sync.pending().length}}
  },
  setOpeningBank(actor,amount){requirePermission(actor,'finance.read');return db.setOpeningBank(amount,actor.username||actor.role)},
  finance(actor){
   requirePermission(actor,'finance.read');
   const data=db.read();
   return {current:data.current,history:data.history};
  },
  nextDay(actor,date,openingCash){
   requirePermission(actor,'cash.close');
   const s=db.nextDay(date,openingCash);
   return {date:s.date,openingCash:s.openingCash};
  },
  backup(actor){requirePermission(actor,'backup.manage');return db.backup()}
 });
}
module.exports={openService};
if(require.main===module){
 const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-service-'));
 try{
 const owner={role:'owner',active:true},operator={role:'operator',active:true},clerk={role:'clerk',active:true};
 const seed={date:'2026-12-08',items:[{id:'DEMO',name:'Filtro CK',stock:5,price:1000,cost:600}],sales:[],movements:[],openingCash:5000,closed:false};
 const s=openService(dir,seed);
 assert.throws(()=>s.sell(clerk,{}),/denegado/);
 assert.throws(()=>s.finance(operator),/denegado/);
 assert.throws(()=>s.backup(operator),/denegado/);
 const receipt=s.sell(operator,{invoice:'001',method:'cash',paid:2000,lines:[{id:'DEMO',qty:2}]});
 assert.equal(receipt.total,2000);assert(!Object.hasOwn(receipt.lines[0],'cost'));
 assert.equal(s.catalog(clerk)[0].stock,3);assert(!Object.hasOwn(s.catalog(clerk)[0],'cost'));
 const report=s.close(operator,7000);assert.equal(report.difference,0);assert(!Object.hasOwn(report,'operatingProfit'));
 assert.equal(s.finance(owner).current.report.operatingProfit,800);
 s.nextDay(operator,'2026-12-09',7000);
 assert.throws(()=>s.sell(operator,{invoice:'001',method:'cash',paid:1000,lines:[{id:'DEMO',qty:1}]}),/duplicada/);
 console.log('Pruebas de integración aprobadas');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
