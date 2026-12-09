'use strict';
// Autenticación local de prueba; no publicar ni utilizar datos reales.
const crypto=require('node:crypto');
const roles=new Set(['owner','operator','clerk','investor']);
function createAccount(username,password,role,scopes=[]){
 if(typeof username!=='string'||!/^[a-zA-Z0-9_.-]{3,64}$/.test(username)||typeof password!=='string'||password.length<12||password.length>256||!roles.has(role))throw Error('Cuenta inválida');
 const salt=crypto.randomBytes(16).toString('hex');
 return {username,role,scopes:[...scopes],active:true,salt,hash:crypto.scryptSync(password,salt,64).toString('hex')};
}
function createAuth(accounts,{ttl=8*60*60*1000,clock=Date.now}={}){
 const sessions=new Map(),attempts=new Map();
 function login(username,password){
  if(typeof username!=='string'||typeof password!=='string'||username.length>64||password.length>256)throw Error('Credenciales inválidas');
  const now=clock(),old=attempts.get(username)||{count:0,until:now+60000};
  const attempt=old.until<=now?{count:0,until:now+60000}:old;
  if(attempt.count>=5)throw Error('Demasiados intentos');
  const account=accounts.find(a=>a.username===username&&a.active);
  const hash=crypto.scryptSync(password,account?.salt||'00000000000000000000000000000000',64);
  if(!account||!crypto.timingSafeEqual(hash,Buffer.from(account.hash,'hex'))){attempt.count++;attempts.set(username,attempt);throw Error('Credenciales inválidas')}
  attempts.delete(username);
  for(const [k,s] of sessions)if(s.expires<=now||s.username===username)sessions.delete(k);
  const token=crypto.randomBytes(32).toString('hex');
  sessions.set(token,{username,expires:now+ttl});return token;
 }
 function actor(token){
  const s=sessions.get(token);
  if(!s||s.expires<=clock()){sessions.delete(token);throw Error('Sesión inválida')}
  const a=accounts.find(a=>a.username===s.username&&a.active);
  if(!a)throw Error('Cuenta desactivada');
  return {username:a.username,role:a.role,active:true,scopes:[...a.scopes]};
 }
 return {login,actor,logout(token){sessions.delete(token)}};
}
module.exports={createAccount,createAuth};
if(require.main===module){
 const assert=require('node:assert/strict');
 let time=0;const accounts=[createAccount('operador','clave-ficticia-de-prueba','operator')];
 const auth=createAuth(accounts,{ttl:100,clock:()=>time});
 assert.throws(()=>auth.login('operador','incorrecta'),/Credenciales/);
 const token=auth.login('operador','clave-ficticia-de-prueba');
 assert.equal(auth.actor(token).role,'operator');
 assert(!Object.hasOwn(auth.actor(token),'hash'));
 time=101;assert.throws(()=>auth.actor(token),/Sesión/);
 const next=auth.login('operador','clave-ficticia-de-prueba');accounts[0].active=false;
 assert.throws(()=>auth.actor(next),/desactivada/);
 console.log('Pruebas de autenticación aprobadas');
}
