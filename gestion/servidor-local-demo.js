'use strict';
// Servidor DEMO exclusivamente local. No publicar en Render ni usar datos reales.
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {createAccount}=require('./autenticacion-demo');
const {openApplication}=require('./aplicacion-demo');
// Modo persistente optativo SOLO para ensayos con datos ficticios.
const requested=process.env.SJ_DEMO_DATA_DIR;
const dir=requested?path.resolve(requested):fs.mkdtempSync(path.join(os.tmpdir(),'sj-local-demo-'));
if(requested){
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const marker=path.join(dir,'.sj-demo-only');
 if(!fs.existsSync(marker)){
  if(fs.readdirSync(dir).length)throw Error('Usar una carpeta nueva y exclusiva para la demostración');
  fs.writeFileSync(marker,'Datos ficticios exclusivamente',{flag:'wx',mode:0o600});
 }
 // Impedir dos procesos escritores sobre la misma carpeta.
 const lock=path.join(dir,'.running');
 const fd=fs.openSync(lock,'wx',0o600);
 fs.writeFileSync(fd,String(process.pid));fs.closeSync(fd);
 process.on('exit',()=>fs.rmSync(lock,{force:true}));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>process.exit(0));
}
const password=crypto.randomBytes(18).toString('hex');
// En modo persistente, generar credenciales independientes únicamente en el primer inicio.
const roles=['owner','operator','clerk'];
const accountFile=path.join(dir,'accounts-demo.json');
let initialPasswords=null,accounts;
if(requested){
 if(fs.existsSync(accountFile)){
  accounts=JSON.parse(fs.readFileSync(accountFile,'utf8'));
  if(!Array.isArray(accounts)||accounts.length!==roles.length||roles.some(role=>!accounts.some(a=>a.username===role&&a.role===role&&a.active===true&&/^[a-f0-9]{32}$/.test(a.salt)&&/^[a-f0-9]{128}$/.test(a.hash)&&Array.isArray(a.scopes))))throw Error('Configuración de usuarios inválida');
 }else{
  initialPasswords=Object.fromEntries(roles.map(role=>[role,crypto.randomBytes(18).toString('hex')]));
  accounts=roles.map(role=>createAccount(role,initialPasswords[role],role));
  const fd=fs.openSync(accountFile,'wx',0o600);
  try{fs.writeFileSync(fd,JSON.stringify(accounts));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 }
}else accounts=roles.map(role=>createAccount(role,password,role));
const seed={date:'2026-12-08',items:[{id:'DEMO-001',name:'Filtro de aceite',model:'CK',stock:10,price:1000,cost:600},{id:'DEMO-002',name:'Bomba de gasolina',model:'CK',stock:4,price:10000,cost:7000}],sales:[],movements:[],openingCash:50000,closed:false};
// DEMO: receptor ficticio, sin tráfico hacia la web real.
const syncOptions={links:new Map(seed.items.map(p=>[p.id,p.id])),send:async batch=>({accepted:true,key:batch.key})};
const app=openApplication(dir,seed,accounts,syncOptions);
const html=fs.readFileSync(path.join(__dirname,'panel-local-demo.html'),'utf8');
let server;function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
async function body(req){let bytes=0,chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>16384)throw Error('Petición demasiado grande');chunks.push(chunk)}return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}')}
server=http.createServer(async(req,res)=>{
 const origin='http://127.0.0.1:'+server.address().port;
 if(req.headers.host!=='127.0.0.1:'+server.address().port)return json(res,403,{error:'Host no autorizado'});
 if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"});return res.end(html)}
 if(req.method!=='POST'||req.headers.origin!==origin||!String(req.headers['content-type']).startsWith('application/json'))return json(res,403,{error:'Petición no autorizada'});
 try{
 const input=await body(req),token=String(req.headers.authorization||'').replace(/^Bearer /,'');
 let result;
 switch(req.url){
 case '/login':result={token:app.login(input.username,input.password)};break;
 case '/logout':app.logout(token);result={ok:true};break;
 case '/me':result=app.whoami(token);break;
 case '/catalog':result=app.catalog(token);break;
 case '/sale':result=app.sell(token,input);break;
 case '/receive':result=app.receive(token,input);break;
 case '/movement':result=app.movement(token,input);break;
 case '/close':result=app.close(token,input.counted);break;
 case '/publish':result=await app.publish(token);break;
 case '/opening-bank':result=app.setOpeningBank(token,input.amount);break;
 case '/finance-period':result=app.financePeriod(token,input.from,input.to);break;
 case '/finance':result=app.finance(token);break;
 default:return json(res,404,{error:'No disponible'});
 }
 return json(res,200,result);
 }catch(e){return json(res,400,{error:e.message})}
});
server.listen(0,'127.0.0.1',()=>{console.log('SOLO DEMO local: http://127.0.0.1:'+server.address().port);if(!requested)console.log('Usuarios de prueba: owner, operator, clerk. Contraseña temporal: '+password);else if(initialPasswords){for(const role of roles)console.log('Usuario '+role+' | Contraseña inicial: '+initialPasswords[role]);}else console.log('Usuarios persistentes cargados. Usar las contraseñas iniciales.');console.log((requested?'Datos ficticios persistentes: ':'Datos ficticios temporales: ')+dir)});
