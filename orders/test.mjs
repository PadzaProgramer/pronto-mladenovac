import {service} from './server.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const key='t'.repeat(30)
const env={STAFF_KEY:key,SMS_ENABLED:'yes',TELEGRAM_ENABLED:'yes',OWNER_CHAT:'test',OWNER_PHONE:'test'}
const requests=[]
const {server,drain,db}=service(':memory:',env,async(url,req)=>{
 requests.push([url,req.body.get('Body')||req.body.get('text')])
 return Response.json({ok:true,sid:'test'})
})
server.listen(0,'127.0.0.1')
await new Promise(resolve=>server.once('listening',resolve))
const post=async(path,data,auth=key)=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(data)})
const order={token:crypto.randomUUID(),cart:[{n:'Serbiana',s:1,opts:['Jaje'],q:1}],draft:{customer:'Primer',phone:'0600000000',method:'Dostava',street:'Primer',town:'Test',building:'2',pin:'44,20'},total:1360}
test.after(()=>{server.close();db.close()})
test('Privatnost panela',async()=>{
 for(const [path,data] of [['list',undefined],['status',{id:1,state:'odbijena'}]])assert.equal((await post(path,data,'x')).status,401)
})
test('Neispravne stavke, iznos i mapa',async()=>{
 for(const change of [{total:1},{cart:[]},{cart:[{n:'Serbiana',q:-1,s:0}]},{draft:{...order.draft,pin:'javascript:alert(1)'}}])assert.ok((await post('order',{...order,...change})).status>=400)
})
test('Paralelno ponavljanje i konflikt',async()=>{
 const results=await Promise.all(Array.from({length:8},async()=> (await post('order',order)).json()))
 for(const r of results)assert.equal(r.id,1)
 assert.equal((await post('order',{...order,draft:{...order.draft,building:'3'}})).status,409)
})
test('Ishod i naplata',async()=>{
 for(const [state,paid,status] of [['realizovana',100,409],['prihvacena',null,200],['realizovana',0,400],['realizovana',1300,200],['otkazana',null,409]]){
  assert.equal((await post('status',{id:1,state,paid})).status,status)
 }
 while(await drain()){}
 assert.equal(requests.length,3)
 assert.equal(requests.filter(([url])=>url.includes('twilio')).length,0)
 assert.ok(requests.every(([,body])=>!body.match(/Primer|0600000000/)))
 assert.ok(requests.at(-1)[1].includes('naplaceno 1300'))
 assert.equal((await (await post('list')).json())[0].paid,1300)
})
test('Odbijanje, otkazivanje i besplatna dostava',async()=>{
 for(const state of ['odbijena','otkazana']){
  const {id}=await (await post('order',{...order,token:crypto.randomUUID(),cart:[{n:'Serbiana',q:2,s:1}],total:2200})).json()
  assert.equal((await post('status',{id,state})).status,200)
 }
 while(await drain()){}
 assert.equal(requests.length,7)
})
test('Ograničenje servisa i neizvestan ishod slanja',async()=>{
 const mock=service(':memory:',env,async url=>{if(url.includes('twilio'))throw Error();return new Response('',{status:429})})
 mock.db.exec("INSERT INTO events VALUES(1,1,'nova',1,123);INSERT INTO jobs VALUES(1,'sms','pending',0,1),(1,'telegram','pending',0,1)")
 while(await mock.drain()){}
 assert.deepEqual(mock.db.prepare('SELECT status FROM jobs ORDER BY channel').all().map(x=>x.status),['uncertain','pending'])
 mock.db.close()
})
import {pairing} from './telegram.mjs'
test('Privatni nalog i potvrda kontakta restorana',async()=>{
 const config={}
 const pair=pairing('0660000000','abc',config,async()=>{})
 const msg=(id,text,phone,user_id=id)=>({from:{id},chat:{type:'private',id},text,contact:phone?{phone_number:phone,user_id}:undefined})
 await pair(msg(1,'/start abc'))
 await pair(msg(2,'/start abc'))
 assert.equal(config.OWNER_CHAT,1)
 await pair(msg(2,'/start restoran'))
 await pair(msg(2,null,'381660000000',3))
 await pair({...msg(2,null,'381660000000'),forward_origin:{}})
 await pair(msg(2,null,'381661111111'))
 assert.equal(config.RESTAURANT_CHAT,undefined)
 await pair(msg(2,null,'+381660000000'))
 assert.equal(config.RESTAURANT_CHAT,2)
})
test('Telegram za oba naloga, SMS samo pri grešci i van testa',async()=>{
 for(const [fail,mode,count] of [[false,true,0],[true,true,0],[false,false,0],[true,false,1]]){
  const calls=[]
  const pilot=service(':memory:',{...env,RESTAURANT_CHAT:222,TEST_MODE:mode},async(url,req)=>{
   const chat=req.body.get('chat_id')
   calls.push(chat)
   return fail&&chat==='test'?new Response('',{status:403}):Response.json({ok:true,sid:'sms'})
  })
  pilot.server.listen(0,'127.0.0.1')
  await new Promise(resolve=>pilot.server.once('listening',resolve))
  const result=await fetch('http://127.0.0.1:'+pilot.server.address().port+'/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(order)})
  assert.ok(result.ok)
  while(await pilot.drain()){}
  assert.ok(calls.includes('test')&&calls.includes('222'))
  assert.equal(calls.filter(x=>!x).length,count)
  pilot.server.close();pilot.db.close()
 }
})
