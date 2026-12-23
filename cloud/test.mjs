import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import './build.mjs'
const worker=(await import('/tmp/pronto-worker.mjs')).default
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('cloud/schema.sql','utf8'))
db.exec(readFileSync('cloud/002-prep.sql','utf8'))
db.exec(readFileSync('cloud/003-commission.sql','utf8'))
db.exec(readFileSync('cloud/004-pronto-rate.sql','utf8'))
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
const cb=(id,status,oid=1)=>req('/telegram',{callback_query:{from:{id},message:{chat:{type:'private',id},message_id:555},id:'123',data:oid+'|'+status}})
await cb(1,'prihvacena')
await cb(2,'realizovana')
assert.equal((await req('/info')).orders[0].state,'nova')
const lastButtons=()=>calls.filter(x=>x.reply_markup?.inline_keyboard).at(-1).reply_markup.inline_keyboard.flat()
assert.deepEqual(calls.find(x=>x.reply_markup?.inline_keyboard).reply_markup.inline_keyboard[0].map(x=>x.style),['success','danger'])
await cb(2,'prihvacena')
assert.equal((await req('/info')).orders[0].state,'nova')
assert.deepEqual(lastButtons().map(b=>b.text),['30 min','45 min','60 min','90 min','Nazad'])
await cb(2,'back')
assert.equal(lastButtons()[0].text,'Prihvati')
await cb(2,'prihvacena')
await cb(2,'prep35')
await cb(1,'prep30')
assert.equal((await req('/info')).orders[0].state,'nova')
assert.equal((await req('/info')).commission.base,0)
await cb(2,'prep45')
assert.equal(acceptedState(),'realizovana')
function acceptedState(){return db.prepare('SELECT state FROM orders WHERE id=1').get().state}
assert.deepEqual(lastButtons(),[])
assert.deepEqual((await req('/info')).commission,{n:1,base:1100,feePara:11000})
await cb(2,'prep30')
const accepted=await req('/api/status',{token:order.token})
assert.equal(accepted.minutes,45)
assert.match(accepted.label,/45 min · Spremno oko [0-9]{2}:[0-9]{2}/)
assert.equal(accepted.readyAt,db.prepare("SELECT at FROM events WHERE oid=1 AND state='realizovana'").get().at+2700000)
await cb(2,'realizovana')
await cb(2,'otkazana')
const result=(await req('/info')).orders
assert.equal(result.length,1)
assert.equal(result[0].state,'realizovana')
assert.equal(result[0].pending,0)
assert.equal(db.prepare('SELECT count(*) n FROM events WHERE sent=1').get().n,3)
assert.ok(!JSON.stringify(calls).includes(order.draft.phone))
console.log('OK',result)
env.CUSTOMER='client'
db.exec('UPDATE bot SET owner=NULL')
async function customer(path,data,expected=200,key=env.CUSTOMER){
 const request=new Request('https://test.invalid'+path,{method:data?'POST':'OPTIONS',headers:{Origin:'https://padzaprogramer.github.io','X-Pronto-Test':key,'Content-Type':'application/json'},body:JSON.stringify(data)})
 const r=await worker.fetch(request,env,{waitUntil:t=>tasks.push(t)})
 await Promise.all(tasks)
 assert.equal(r.status,expected)
 if(path.startsWith('/api/'))assert.equal(r.headers.get('access-control-allow-origin'),'https://padzaprogramer.github.io')
 return r.status===204?null:r.json()
}
await customer('/api/order',undefined,204)
const sample={cart:[{n:'Serbiana',s:1,q:5},{n:'Serbiana',s:0,q:1},{n:'Pomfrit 150 g',s:0,q:3},{n:'Rolovani ćevapi u slanini',s:0,q:1}],method:'Dostava',total:7990,testOnly:true,token:crypto.randomUUID()}
await customer('/api/order',sample,403,'wrong')
await customer('/api/order',{...sample,total:7989},422)
await customer('/info',{},403)
await customer('/api/order',sample)
await customer('/api/order',sample)
const status=await customer('/api/status',{token:sample.token})
assert.equal(status.sent,1)
assert.equal(db.prepare('SELECT count(*) n FROM orders').get().n,2)
assert.equal(db.prepare("SELECT count(*) n FROM events WHERE oid=? AND sent=1").get(status.id).n,1)
assert.ok(calls.at(-1).text.includes('7990 RSD'))
console.log('GitHub checkout OK',status)
for(const [name,cost] of [['Domaća lepinja',80],['Kajmak 100 g',400]]){
 const data={...sample,cart:[{n:name,s:0,q:1}],total:cost+200,token:crypto.randomUUID()}
 await customer('/api/order',data)
}
assert.equal(calls.some(x=>x.chat_id===null),false)

await cb(2,'odbijena',status.id)
const rejected=await customer('/api/status',{token:sample.token})
assert.match(rejected.message,/Izvinjavamo se/)
assert.equal(rejected.minutes,null)
assert.deepEqual((await req('/info')).commission,{n:1,base:1100,feePara:11000})
for(const minutes of [30,45,60,90]){
 const token=crypto.randomUUID()
 const {id}=await customer('/api/order',{...sample,token})
 await cb(2,'prihvacena',id)
 await cb(2,'prep'+minutes,id)
 const state=await customer('/api/status',{token})
 assert.equal(state.minutes,minutes)
 assert.equal(state.state,'realizovana')
 assert.match(state.label,/Prihvaćena/)
}
console.log('OK · 30/45/60/90, styles, back, rejection, duplicate, invalid and unauthorized actions')

assert.deepEqual((await req('/info')).commission,{n:5,base:33060,feePara:330600})
assert.equal(db.prepare("SELECT count(*) n FROM events WHERE state='prihvacena'").get().n,0)
assert.equal(db.prepare("SELECT count(*) n FROM commission_entries WHERE order_id=1").get().n,1)
console.log('Commission, duplicate clicks, rejection and terminal state OK')

assert.equal(db.prepare('SELECT fee_para FROM pronto_commission WHERE base_rsd=7990').get().fee_para,79900)
assert.ok(calls.some(c=>c.chat_id==='1'&&c.text?.includes('Provizija 10% · 110 RSD')))
assert.ok(!calls.some(c=>c.chat_id==='2'&&c.text?.includes('Provizija')))
assert.equal((await req('/info')).orders.find(o=>o.id===status.id).feePara,null)
console.log('OK · 7990 RSD / 799 RSD, owner only, no rejected fee')
db.exec("UPDATE bot SET owner='1'")
await worker.scheduled({},env,{waitUntil:t=>tasks.push(t)})
await Promise.all(tasks)
const ownerTexts=calls.filter(c=>c.chat_id==='1').map(c=>c.text||'')
assert.ok(ownerTexts.some(t=>t.includes('Odbijena')&&t.includes('Provizija · 0 RSD')))
assert.ok(ownerTexts.some(t=>t.includes('Nova')&&t.includes('Čeka se odluka restorana.')))
assert.equal(ownerTexts.filter(t=>t.includes('Realizovana')&&t.includes('Provizija 10% · 799 RSD')).length,4)
assert.equal(db.prepare("SELECT count(*) n FROM events WHERE dest='owner' AND sent<>1").get().n,0)
await user(9,'/start '+bot.code)
assert.equal(db.prepare('SELECT owner FROM bot').get().owner,'1')
console.log('OK: private notification queue, zero and 10% fees, no owner reassignment')
