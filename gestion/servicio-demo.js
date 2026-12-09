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
   let backupStatus='confirmed';try{db.autoBackup()}catch{backupStatus='error'}
   return {expected:r.expected,counted:r.counted,difference:r.difference,revenue:r.revenue,transferSales:r.transferSales,lowStock:r.lowStock,syncStatus,backupStatus};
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
  financePeriod(actor,from,to){
   requirePermission(actor,'finance.read');
   const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
   if(!valid(from)||!valid(to)||from>to)throw Error('Período inválido');
   const data=db.read(),days=[...data.history,data.current].filter(d=>d.date>=from&&d.date<=to);
   const result={from,to,days:days.length,openDays:0,sales:0,cost:0,expenses:0,purchases:0,withdrawals:0,contributions:0,cashSales:0,bankSales:0,operatingProfit:0};
   const add=(key,n)=>{if(!Number.isSafeInteger(n)||!Number.isSafeInteger(result[key]+n))throw Error('Importe fuera de rango');result[key]+=n};
   for(const d of days){if(!d.closed)result.openDays++;for(const sale of d.sales){add('sales',sale.total);add('cost',sale.cost);add(sale.method==='cash'?'cashSales':'bankSales',sale.total)}for(const m of d.movements){const key={expense:'expenses',purchase:'purchases',withdrawal:'withdrawals',contribution:'contributions'}[m.kind];if(key)add(key,m.amount)}}
   add('operatingProfit',result.sales);add('operatingProfit',-result.cost);add('operatingProfit',-result.expenses);return result;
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
 assert.throws(()=>s.financePeriod(operator,'2026-12-08','2026-12-09'),/denegado/);
 assert.throws(()=>s.financePeriod(owner,'2026-02-30','2026-12-09'),/inválido/);
 const receipt=s.sell(operator,{invoice:'001',method:'cash',paid:2000,lines:[{id:'DEMO',qty:2}]});
 assert.equal(receipt.total,2000);assert(!Object.hasOwn(receipt.lines[0],'cost'));
 assert.equal(s.catalog(clerk)[0].stock,3);assert(!Object.hasOwn(s.catalog(clerk)[0],'cost'));
 const report=s.close(operator,7000);assert.equal(report.difference,0);assert(!Object.hasOwn(report,'operatingProfit'));assert.equal(report.backupStatus,'confirmed');assert.equal(fs.readdirSync(dir).filter(n=>n.startsWith('bundle-')).length,1);
 assert.equal(s.finance(owner).current.report.operatingProfit,800);
 s.nextDay(operator,'2026-12-09',7000);
 const period=s.financePeriod(owner,'2026-12-08','2026-12-09');assert.equal(period.days,2);assert.equal(period.openDays,1);assert.equal(period.sales,2000);assert.equal(period.cost,1200);assert.equal(period.operatingProfit,800);
 assert.equal(s.financePeriod(owner,'2026-12-09','2026-12-09').sales,0);
 assert.throws(()=>s.sell(operator,{invoice:'001',method:'cash',paid:1000,lines:[{id:'DEMO',qty:1}]}),/duplicada/);
 console.log('Pruebas de integración aprobadas');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
