'use strict';
// Prueba HTTP completa, sin conexión externa ni datos reales.
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
async function main(){
 const child=spawn(process.execPath,[path.join(__dirname,'servidor-local-demo.js')],{stdio:['ignore','pipe','pipe']});
 let output='',errors='',dir;
 child.stderr.on('data',x=>errors+=x);
 try{
 await new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error('Servidor local no inició: '+errors)),15000);
 child.once('exit',code=>{clearTimeout(timer);reject(Error('Servidor terminó: '+code+' '+errors))});
 child.stdout.on('data',x=>{output+=x; if(/Datos ficticios temporales: [^\n]+\n/.test(output)){clearTimeout(timer);resolve()}});
 });
 const origin=output.match(/http:\/\/127\.0\.0\.1:\d+/)[0],password=output.match(/Contraseña temporal: ([a-f0-9]+)/)[1];dir=output.match(/Datos ficticios temporales: ([^\r\n]+)/)[1];
 const page=await fetch(origin);assert.equal(page.status,200);const html=await page.text();assert.match(html,/SOLUCIONES JORGE/);assert.match(html,/id="stockFilter"/);assert.match(html,/id="stockSummary"/);
 async function call(route,data={},token='',source=origin){const r=await fetch(origin+route,{method:'POST',headers:{origin:source,'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(data)});return {status:r.status,data:await r.json()}}
 const login=async username=>{const r=await call('/login',{username,password});assert.equal(r.status,200);return r.data.token};
 const owner=await login('owner'),operator=await login('operator'),clerk=await login('clerk');
 assert.notEqual((await call('/finance',{},operator)).status,200);
 assert.match(html,/id="openingBankForm"/);
 assert.notEqual((await call('/opening-bank',{amount:12000},operator)).status,200);
 assert.notEqual((await call('/opening-bank',{amount:-1},owner)).status,200);
 assert.equal((await call('/opening-bank',{amount:12000},owner)).status,200);
 assert.notEqual((await call('/opening-bank',{amount:13000},owner)).status,200);
 assert.equal((await call('/finance',{},owner)).data.current.openingBank,12000);
 assert.notEqual((await call('/catalog',{},'falso')).status,200);
 assert.equal((await call('/catalog',{},owner,'https://example.com')).status,403);
 const sale={invoice:'001',method:'cash',paid:2000,lines:[{id:'DEMO-001',qty:2}]};
 assert.notEqual((await call('/sale',sale,clerk)).status,200);
 assert.equal((await call('/sale',sale,operator)).status,200);
 assert.notEqual((await call('/sale',sale,operator)).status,200);
 const catalog=(await call('/catalog',{},clerk)).data;
 assert.equal(catalog[0].stock,8);assert(!Object.hasOwn(catalog[0],'cost'));
 const input={id:'DEMO-001',qty:2,unitCost:800,account:'cash',reference:'COMPRA-1'};
 assert.notEqual((await call('/receive',input,operator)).status,200);
 assert.notEqual((await call('/receive',input,clerk)).status,200);
 const received=await call('/receive',input,owner);assert.equal(received.status,200);assert.equal(received.data.stock,10);assert.equal(received.data.entry.newCost,640);
 assert.notEqual((await call('/receive',input,owner)).status,200);
 assert.equal((await call('/catalog',{},clerk)).data[0].stock,10);
 const report=(await call('/close',{counted:50400},operator)).data;
 assert.equal(report.difference,0);assert.equal(report.syncStatus,'pending');assert.equal(report.backupStatus,'confirmed');const bundles=fs.readdirSync(dir).filter(n=>n.startsWith('bundle-'));assert.equal(bundles.length,1);const saved=JSON.parse(JSON.parse(fs.readFileSync(path.join(dir,bundles[0]),'utf8')).payload);assert.equal(saved.state.current.closed,true);assert.equal(saved.queue.rows.length,1);
 assert.notEqual((await call('/publish',{},clerk)).status,200);
 const published=await call('/publish',{},operator);assert.equal(published.status,200);assert.equal(published.data.status,'confirmed');assert.equal(published.data.sent,1);
 assert.equal((await call('/publish',{},operator)).data.sent,0);assert(!Object.hasOwn(report,'operatingProfit'));
 const finance=(await call('/finance',{},owner)).data;assert.equal(finance.current.report.operatingProfit,800);assert.equal(finance.current.sales[0].cost,1200);assert.equal(finance.current.movements[0].kind,'purchase');
 assert.notEqual((await call('/finance-period',{from:'2026-12-08',to:'2026-12-08'},operator)).status,200);
 const period=await call('/finance-period',{from:'2026-12-08',to:'2026-12-08'},owner);assert.equal(period.status,200);assert.equal(period.data.sales,2000);assert.equal(period.data.operatingProfit,800);assert.equal(period.data.purchases,1600);
 await call('/logout',{},owner);assert.notEqual((await call('/finance',{},owner)).status,200);
 console.log('Prueba HTTP local aprobada');
 }finally{child.kill();if(dir)fs.rmSync(dir,{recursive:true,force:true})}
}
async function persistentTest(){
 const os=require('node:os'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-persistent-test-'));
 let child, credentials;
 async function start(){
  child=spawn(process.execPath,[path.join(__dirname,'servidor-local-demo.js')],{stdio:['ignore','pipe','pipe'],env:{...process.env,SJ_DEMO_DATA_DIR:dir}});
  let output='';
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Inicio persistente agotado')),15000);
   child.once('exit',code=>{clearTimeout(timer);reject(Error('Servidor terminó: '+code))});
   child.stdout.on('data',x=>{output+=x;if(/Datos ficticios persistentes: [^\n]+\n/.test(output)){clearTimeout(timer);resolve()}});
  });
  const origin=output.match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  if(!credentials){credentials=Object.fromEntries([...output.matchAll(/Usuario (owner|operator|clerk) \| Contraseña inicial: ([a-f0-9]+)/g)].map(m=>[m[1],m[2]]));assert.equal(Object.keys(credentials).length,3);assert.equal(new Set(Object.values(credentials)).size,3)}else assert(!output.includes('Contraseña inicial:'));
  const password=credentials.owner;
  async function call(route,data={},token=''){const r=await fetch(origin+route,{method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(data)});return {status:r.status,data:await r.json()}}
  const login=await call('/login',{username:'owner',password});assert.equal(login.status,200);
  assert.notEqual((await call('/login',{username:'owner',password:credentials.clerk})).status,200);
  const clerk=await call('/login',{username:'clerk',password:credentials.clerk});assert.equal(clerk.status,200);
  assert.notEqual((await call('/finance',{},clerk.data.token)).status,200);
  const operator=await call('/login',{username:'operator',password:credentials.operator});assert.equal(operator.status,200);
  assert.notEqual((await call('/finance',{},operator.data.token)).status,200);
  const stored=fs.readFileSync(path.join(dir,'accounts-demo.json'),'utf8');for(const p of Object.values(credentials))assert(!stored.includes(p));
  return {call,token:login.data.token};
 }
 async function stop(){if(!child||child.exitCode!==null)return;await new Promise(resolve=>{child.once('exit',resolve);child.kill('SIGTERM')})}
 try{
  let session=await start();
  const sale={invoice:'RESTART-1',method:'cash',paid:2000,lines:[{id:'DEMO-001',qty:2}]};
  assert.equal((await session.call('/sale',sale,session.token)).status,200);
  await stop();session=await start();
  assert.equal((await session.call('/catalog',{},session.token)).data[0].stock,8);
  assert.notEqual((await session.call('/sale',sale,session.token)).status,200);
  assert.equal((await session.call('/finance',{},session.token)).data.current.sales.length,1);
  await stop();
  console.log('Prueba de reinicio persistente aprobada');
 }finally{await stop();fs.rmSync(dir,{recursive:true,force:true})}
}
main().then(persistentTest).catch(e=>{console.error(e);process.exitCode=1});
