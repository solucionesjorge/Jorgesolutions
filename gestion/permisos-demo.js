'use strict';
// Política de acceso de prueba. El servidor debe identificar al usuario mediante
// una sesión autenticada; nunca aceptar un rol declarado por el navegador.
const permissions=Object.freeze({
 owner:Object.freeze(['catalog.read','inventory.read','inventory.adjust','inventory.receive','sale.record','sale.reverse','cash.record','cash.close','finance.read','price.write','cost.write','users.manage','sync.publish','investment.read','backup.manage']),
 operator:Object.freeze(['catalog.read','inventory.read','sale.record','cash.record','cash.close','sync.publish']),
 clerk:Object.freeze(['catalog.read','inventory.read']),
 investor:Object.freeze(['investment.read'])
});
function can(actor,action,scope){
 if(!actor||actor.active!==true||!Object.hasOwn(permissions,actor.role))return false;
 if(!permissions[actor.role].includes(action))return false;
 if(actor.role==='investor'){
  if(action!=='investment.read'||typeof scope!=='string')return false;
  return Array.isArray(actor.scopes)&&actor.scopes.includes(scope);
 }
 return true;
}
function requirePermission(actor,action,scope){
 if(!can(actor,action,scope))throw Object.assign(Error('Acceso denegado'),{status:403});
}
function catalogView(actor,items){
 requirePermission(actor,'catalog.read');
 return items.map(p=>({id:p.id,name:p.name,model:p.model,stock:p.stock,price:p.price,...(can(actor,'finance.read')?{cost:p.cost}:{})}));
}
module.exports={can,requirePermission,catalogView};
if(require.main===module){
 const assert=require('node:assert/strict');
 const owner={role:'owner',active:true},operator={role:'operator',active:true},clerk={role:'clerk',active:true},investor={role:'investor',active:true,scopes:['LOT-1']};
 assert(can(owner,'price.write'));assert(can(operator,'sale.record'));assert(!can(operator,'price.write'));assert(!can(operator,'finance.read'));assert(!can(clerk,'sale.record'));assert(can(clerk,'inventory.read'));assert(can(investor,'investment.read','LOT-1'));assert(!can(investor,'investment.read','LOT-2'));assert(!can(investor,'finance.read'));assert(!can({...owner,active:false},'finance.read'));assert(!can({role:'__proto__',active:true},'finance.read'));
 const items=[{id:'DEMO',name:'Filtro',stock:5,price:1000,cost:600}];
 assert.equal(catalogView(owner,items)[0].cost,600);assert(!Object.hasOwn(catalogView(operator,items)[0],'cost'));assert.throws(()=>catalogView(investor,items),/denegado/);
 console.log('Pruebas de política de permisos aprobadas');
}
