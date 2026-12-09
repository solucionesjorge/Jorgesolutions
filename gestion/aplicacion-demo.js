'use strict';
// Adaptador local de prueba: identidad resuelta por sesión, no por rol recibido.
const {createAuth}=require('./autenticacion-demo');
const {openService}=require('./servicio-demo');
function openApplication(directory,seed,accounts,syncOptions){
 const auth=createAuth(accounts),service=openService(directory,seed,syncOptions);
 return Object.freeze({
 login:(u,p)=>auth.login(u,p),
 logout:t=>auth.logout(t),
 whoami:t=>auth.actor(t),
 catalog:t=>service.catalog(auth.actor(t)),
 sell:(t,input)=>service.sell(auth.actor(t),input),
 receive:(t,input)=>service.receive(auth.actor(t),input),
 movement:(t,input)=>service.movement(auth.actor(t),input),
 close:(t,counted)=>service.close(auth.actor(t),counted),
 publish:t=>service.publish(auth.actor(t)),
 setOpeningBank:(t,amount)=>service.setOpeningBank(auth.actor(t),amount),
 financePeriod:(t,from,to)=>service.financePeriod(auth.actor(t),from,to),
 finance:t=>service.finance(auth.actor(t)),
 nextDay:(t,date,cash)=>service.nextDay(auth.actor(t),date,cash),
 backup:t=>service.backup(auth.actor(t))
 });
}
module.exports={openApplication};
if(require.main===module){
 const {createAccount}=require('./autenticacion-demo');
 const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-app-'));
 try{
 const accounts=['owner','operator','clerk','investor'].map(role=>createAccount(role,'contraseña-ficticia-prueba',role));
 const seed={date:'2026-12-08',items:[{id:'DEMO',name:'Filtro CK',model:'CK',stock:5,price:1000,cost:600}],sales:[],movements:[],openingCash:5000,closed:false};
 const app=openApplication(dir,seed,accounts);
 const owner=app.login('owner','contraseña-ficticia-prueba'),operator=app.login('operator','contraseña-ficticia-prueba'),clerk=app.login('clerk','contraseña-ficticia-prueba'),investor=app.login('investor','contraseña-ficticia-prueba');
 assert.throws(()=>app.finance(operator),/denegado/);
 assert.throws(()=>app.finance(investor),/denegado/);
 assert.throws(()=>app.sell(clerk,{}),/denegado/);
 assert.throws(()=>app.catalog('token-falso'),/Sesión/);
 const receipt=app.sell(operator,{invoice:'001',method:'cash',paid:2000,lines:[{id:'DEMO',qty:2}]});
 assert.equal(receipt.total,2000);
 assert.equal(app.catalog(clerk)[0].stock,3);
 assert(!Object.hasOwn(app.catalog(clerk)[0],'cost'));
 assert.throws(()=>app.movement(clerk,{kind:'expense',account:'cash',amount:100,note:'Prueba'}),/denegado/);
 assert.throws(()=>app.movement(operator,{kind:'expense',account:'cash',amount:-100,note:'Prueba'}),/inválido/);
 const movement=app.movement(operator,{kind:'expense',account:'cash',amount:100,note:'Gasto de prueba'});
 assert.equal(movement.actor,'operator');
 app.movement(owner,{kind:'withdrawal',account:'cash',amount:200,note:'Retiro de prueba'});
 assert.equal(app.close(operator,6700).difference,0);
 assert.throws(()=>app.movement(operator,{kind:'expense',account:'cash',amount:100,note:'Prueba'}),/cerrada/);
 assert.equal(app.finance(owner).current.report.operatingProfit,700);
 app.logout(owner);assert.throws(()=>app.finance(owner),/Sesión/);
 console.log('Pruebas de aplicación autenticada aprobadas');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
