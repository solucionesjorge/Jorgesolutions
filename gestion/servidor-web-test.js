'use strict';
// Prueba de integración real del servidor, únicamente con catálogo temporal.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),net=require('node:net');
const {snapshot}=require('./sincronizacion-demo');
async function port(){const s=net.createServer();await new Promise((r,j)=>{s.once('error',j);s.listen(0,'127.0.0.1',r)});const p=s.address().port;await new Promise(r=>s.close(r));return p}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sj-real-http-')),secret=crypto.randomBytes(32).toString('hex');let child;
 const file=path.join(dir,'products.json');
 fs.writeFileSync(file,JSON.stringify([{id:'test',name:'Filtro ficticio',stock:5,price:10,available:true,inStock:true,createdAt:'2026-12-08'}]));
 const p=await port(),base='http://127.0.0.1:'+p;
 async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
 async function start(enabled){
  child=spawn(process.execPath,[path.join(__dirname,'..','server.js')],{env:{...process.env,PORT:String(p),DATA_DIR:dir,UPLOADS_DIR:path.join(dir,'uploads'),GESTION_SYNC_ENABLED:enabled,GESTION_SYNC_SECRET:secret},stdio:'ignore'});
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/products')).ok)return}catch{} await new Promise(r=>setTimeout(r,100))}
  throw Error('Servidor de prueba no arrancó');
 }
 const batch=snapshot({date:'2026-12-08',closed:true,items:[{id:'local',stock:0}]},new Map([['local','test']]));
 const post=(token,b=batch)=>fetch(base+'/api/gestion/sync',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(b)});
 try{
 await start('0');assert.equal((await post(secret)).status,404);await stop();
 await start('1');assert.equal((await post('incorrecto')).status,401);
 assert.equal(JSON.parse(fs.readFileSync(file))[0].stock,5);
 let res=await post(secret);assert.equal(res.status,200);assert.equal((await res.json()).changed,true);
 const publicRows=await (await fetch(base+'/api/products')).json();
 assert.equal(publicRows[0].inStock,false);for(const k of ['stock','price','_gestionSync'])assert(!Object.hasOwn(publicRows[0],k));
 await stop();await start('1');res=await post(secret);assert.equal(res.status,200);assert.equal((await res.json()).changed,false);
 assert.equal(JSON.parse(fs.readFileSync(file))[0].price,10);
 console.log('Integración del servidor web aprobada');
 }finally{await stop();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
