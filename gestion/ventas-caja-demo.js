// Núcleo de prueba aislado. No conectar a producción.
'use strict';
const assert = require('node:assert/strict');
function integer(n, label, min=0) {
  if (!Number.isSafeInteger(n) || n < min) throw new Error(label+' inválido');
  return n;
}
function sum(a,b) { const n=a+b; if(!Number.isSafeInteger(n)) throw new Error('Importe fuera de rango'); return n; }
function multiply(a,b) { return integer(a*b,'Importe'); }
function sale(state, input) {
  const invoice=String(input.invoice||'').trim().toUpperCase();
  if(!invoice || invoice.length>80) throw new Error('Número de factura obligatorio');
  if(state.closed) throw new Error('Jornada cerrada');
  if(state.sales.some(s=>s.invoice===invoice)) throw new Error('Factura duplicada');
  if(!['cash','transfer'].includes(input.method)) throw new Error('Pago completo requerido');
  if(!Array.isArray(input.lines)||!input.lines.length) throw new Error('Factura vacía');
  const next=structuredClone(state);
  const quantities=new Map();
  for(const line of input.lines) quantities.set(line.id,sum(quantities.get(line.id)||0,integer(line.qty,'Cantidad',1)));
  let total=0,cost=0;const lines=[];
  for(const [id,qty] of quantities){
    const p=next.items.find(p=>p.id===id);
    if(!p||p.stock<qty) throw new Error('Existencias insuficientes');
    integer(p.stock,'Existencias');integer(p.price,'Precio');integer(p.cost,'Costo');
    p.stock-=qty;
    total=sum(total,multiply(p.price,qty));cost=sum(cost,multiply(p.cost,qty));
    lines.push({id,qty,price:p.price,cost:p.cost});
  }
  if(integer(input.paid,'Pago')!==total) throw new Error('No se permiten ventas a crédito ni diferencias en el pago');
  next.sales.push({invoice,method:input.method,total,cost,lines});
  return next;
}
function close(state,counted) {
  if(state.closed) throw new Error('Jornada cerrada');
  integer(counted,'Efectivo contado');
  let expected=integer(state.openingCash,'Saldo inicial'), revenue=0,cost=0,transfers=0,expenses=0;
  for(const s of state.sales){revenue=sum(revenue,s.total);cost=sum(cost,s.cost);if(s.method==='cash')expected=sum(expected,s.total);else transfers=sum(transfers,s.total);}
  for(const m of state.movements){integer(m.amount,'Movimiento',1);if(!['cash','transfer'].includes(m.account)||!['expense','purchase','withdrawal','deposit','bankTransferIn','bankTransferOut','contribution'].includes(m.kind))throw new Error('Movimiento inválido');if(m.kind==='expense')expenses=sum(expenses,m.amount);if(m.account==='cash')expected=sum(expected,['deposit','contribution','bankTransferIn'].includes(m.kind)?m.amount:-m.amount);}
  return {...structuredClone(state),closed:true,report:{expected,counted,difference:sum(counted,-expected),revenue,cost,expenses,operatingProfit:sum(sum(revenue,-cost),-expenses),transferSales:transfers,lowStock:state.items.filter(p=>p.stock<=3).map(p=>p.id)}};
}
module.exports={sale,close};
if(require.main===module){
  const base={items:[{id:'DEMO-001',stock:10,price:1000,cost:600},{id:'DEMO-002',stock:4,price:10000,cost:7000}],sales:[],movements:[],openingCash:50000,closed:false};
  const a=sale(base,{invoice:'001',method:'cash',paid:2000,lines:[{id:'DEMO-001',qty:2}]});
  assert.equal(a.items[0].stock,8);assert.equal(base.items[0].stock,10);
  assert.throws(()=>sale(a,{invoice:'001',method:'cash',paid:2000,lines:[{id:'DEMO-001',qty:2}]}),/duplicada/);
  assert.throws(()=>sale(a,{invoice:'002',method:'cash',paid:1000,lines:[{id:'DEMO-001',qty:9}]}),/insuficientes/);
  assert.throws(()=>sale(a,{invoice:'002',method:'cash',paid:0,lines:[{id:'DEMO-001',qty:1}]}),/crédito/);
  const b=sale(a,{invoice:'002',method:'transfer',paid:10000,lines:[{id:'DEMO-002',qty:1}]});
  b.movements.push({kind:'expense',account:'cash',amount:500},{kind:'withdrawal',account:'cash',amount:1000});
  const c=close(b,50500);
  assert.equal(c.report.expected,50500);assert.equal(c.report.difference,0);assert.equal(c.report.operatingProfit,3300);assert.deepEqual(c.report.lowStock,['DEMO-002']);assert.throws(()=>sale(c,{invoice:'003'}),/cerrada/);
  console.log('Pruebas de inventario, factura, pago y caja aprobadas');
}
