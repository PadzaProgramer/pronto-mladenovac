import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import './build.mjs'
const worker=(await import('/tmp/pronto-worker.mjs')).default
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('cloud/schema.sql','utf8'))
const env={DB:{prepare(q){return {bind(...p){let s=db.prepare(q);return {first:()=>s.get(...p),run:()=>({meta:s.run(...p)}),all:()=>({results:s.all(...p)})}}}}},KEY:'x'.repeat(32),ACCESS:'demo',PHONE:'381660000000',HOOK:'secret'}
const tasks=[],calls=[]
global.fetch=async(url,opt)=>{
 const data=JSON.parse(opt.body||'{}')
 calls.push(data)
 return Response.json({ok:true,result:url.endsWith('getMe')?{username:'ProntoMladenovacOrdersBot'}:{}})
}
let cookie=''
async function req(path,obj,status=200){
 const origin='https://test.invalid'
 const r=await worker.fetch(new Request(origin+path,{headers:{origin,cookie,'Content-Type':'application/json','X-Telegram-Bot-Api-Secret-Token':'secret'},...(obj?{method:'POST',body:JSON.stringify(obj)}:{})}),env,{waitUntil:t=>tasks.push(t)})
 await Promise.all(tasks)
 assert.equal(r.status,status,path)
 if(path==='/login')cookie=r.headers.get('Set-Cookie').split(';')[0]
 return r.json()
}
await req('/info',null,401)
await req('/login',{value:'demo'})
await req('/connect',{value:'not-a-token'},400)
const bot=await req('/connect',{value:'123456:'+'a'.repeat(32)})
const user=(id,text,contact)=>req('/telegram',{message:{from:{id},chat:{type:'private',id},text,contact}})
await user(1,'/start '+bot.code)
await user(2,'/start restoran')
await user(2,null,{phone_number:env.PHONE,user_id:3})
assert.equal((await req('/info')).restaurant,false)
await user(2,null,{phone_number:env.PHONE,user_id:2})
assert.ok((await req('/info')).restaurant)
const order={cart:[{n:'Serbiana',s:1,q:1}],draft:{customer:'QA',phone:'0600000000',method:'Preuzimanje'},total:1100,token:crypto.randomUUID()}
await req('/api/order',{...order,total:1},422)
await req('/api/order',order)
await req('/api/order',order)
const cb=(id,status)=>req('/telegram',{callback_query:{from:{id},message:{chat:{type:'private',id},message_id:555},id:'123',data:'1|'+status}})
await cb(1,'prihvacena')
await cb(2,'realizovana')
assert.equal((await req('/info')).orders[0].state,'nova')
await cb(2,'prihvacena')
await cb(2,'prihvacena')
await cb(2,'realizovana')
await cb(2,'otkazana')
const result=(await req('/info')).orders
assert.equal(result.length,1)
assert.equal(result[0].state,'realizovana')
assert.equal(result[0].pending,0)
assert.equal(db.prepare('SELECT count(*) n FROM events WHERE sent=1').get().n,4)
assert.ok(!JSON.stringify(calls).includes(order.draft.phone))
console.log('OK',result)
