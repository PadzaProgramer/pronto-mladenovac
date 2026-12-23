const enc=new TextEncoder()
const random=()=>crypto.randomUUID().replaceAll('-','')
const digest=async x=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(x)))))
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://padzaprogramer.github.io; media-src 'self' https://padzaprogramer.github.io; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}})
async function vault(key,str,lock){
 const k=await crypto.subtle.importKey('raw',enc.encode(key.slice(0,32)),'AES-GCM',false,['encrypt','decrypt'])
 if(lock){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,enc.encode(str))
  return btoa(String.fromCharCode(...iv,...new Uint8Array(bytes)))
 }
 const raw=Uint8Array.from(atob(str),x=>x.charCodeAt(0))
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(0,12)},k,raw.slice(12)))
}
async function telegram(token,method,data={}){
 const readOnly=['getMe','getWebhookInfo'].includes(method)
 const options=readOnly?{method:'GET',redirect:'manual',cache:'no-store'}:{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}
 const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,options)
 const result=await r.json().catch(()=>{throw Object.assign(new Error(),{telegramStatus:'HTTP '+r.status+' bez JSON odgovora'})})
 if(!result.ok)throw Object.assign(new Error(),{status:502,telegramStatus:result.error_code})
 return result.result
}
const sql=(env,q,...p)=>env.DB.prepare(q).bind(...p)
const config=env=>sql(env,'SELECT * FROM bot WHERE id=1').first()
const labels={nova:'Nova',prihvacena:'Prihvaćena',odbijena:'Odbijena',otkazana:'Otkazana',realizovana:'Realizovana'}
const buttons={prihvacena:'Prihvati',odbijena:'Odbij',otkazana:'Otkaži',realizovana:'Potvrdi realizaciju'}
function keyboard(id,state){
 return {inline_keyboard:[(next[state]||[]).filter(s=>state!=='nova'||s!=='otkazana').map(s=>({text:buttons[s],callback_data:id+'|'+s}))].filter(r=>r.length)}
}
async function drain(env){
 const jobs=await sql(env,`SELECT e.*,o.summary,o.total,o.state AS current_state FROM events e JOIN orders o ON o.id=e.oid
 WHERE e.sent=0 AND (e.dest='restaurant' OR EXISTS(SELECT 1 FROM bot WHERE owner IS NOT NULL)) AND e.due<=? AND NOT EXISTS(SELECT 1 FROM events p WHERE p.oid=e.oid AND p.dest=e.dest AND p.id<e.id AND p.sent=0)
 ORDER BY e.id LIMIT 8`,Date.now()).all()
 if(!jobs.results.length)return
 const b=await config(env),token=await vault(env.KEY,b.secret,false)
 await Promise.all(jobs.results.map(async j=>{
  const now=Date.now()
  const claim=await sql(env,'UPDATE events SET due=?,attempt=attempt+1 WHERE id=? AND sent=0 AND due<=? AND attempt=?',now+60000,j.id,now,j.attempt).run()
  if(!claim.meta.changes)return
  const staff=j.dest==='restaurant'
  const text='TEST · Pronto #'+j.oid+' · '+labels[j.state]+' · '+j.total+' RSD\n'+(staff?'NE PRIPREMATI HRANU\n'+j.summary:'Probna porudžbina preko sajta')
  try{
   if(!staff||j.current_state==='nova')await telegram(token,'sendMessage',{chat_id:b[j.dest],text,...(staff?{reply_markup:keyboard(j.oid,j.state)}:{})})
   await sql(env,'UPDATE events SET sent=1 WHERE id=?',j.id).run()
  }catch{if(j.attempt>=3)await sql(env,'UPDATE events SET sent=-1 WHERE id=?',j.id).run()}
 }))
}
async function hook(u,env,b,ctx){
 const token=await vault(env.KEY,b.secret,false)
 const call=(method,data)=>telegram(token,method,data)
 const c=u.callback_query,m=c?.message||u.message
 const sender=c?.from||m?.from
 if(!sender||sender.is_bot||m?.chat?.type!=='private'||sender.id!==m.chat.id)return
 const id=String(sender.id)
 const say=(text,reply_markup={remove_keyboard:true})=>call('sendMessage',{chat_id:id,text,reply_markup})
 if(c){
  let result='Akcija nije dostupna.'
  if(id===b.restaurant){
   const [oid,state]=String(c.data).split('|')
   const o=await sql(env,'SELECT id,state,total,summary FROM orders WHERE id=?',oid).first()
   if(o&&next[o.state]?.includes(state)){
    const r=await sql(env,'UPDATE orders SET state=? WHERE id=? AND state=?',state,o.id,o.state).run()
    if(r.meta.changes){
     result=labels[state]
     ctx.waitUntil(drain(env))
     await call('editMessageText',{chat_id:id,message_id:m.message_id,text:'TEST · Pronto #'+o.id+' · '+result+' · '+o.total+' RSD\nNE PRIPREMATI HRANU\n'+o.summary,reply_markup:keyboard(o.id,state)}).catch(()=>{})
    }
   }else result='Status je već promenjen.'
  }
  await call('answerCallbackQuery',{callback_query_id:c.id,text:result}).catch(()=>{})
 }else if(m.text==='/start '+b.code&&b.code&&Date.now()<b.expiry&&id!==b.restaurant){
  const r=await sql(env,'UPDATE bot SET owner=?,code=NULL WHERE id=1 AND owner IS NULL AND code=? AND restaurant IS NOT ?',id,b.code,id).run()
  if(r.meta.changes){ctx.waitUntil(drain(env));await say('Pronto TEST · Povezan je tvoj vlasnički nalog.')}
 }else if((m.text==='/start restoran'||m.text==='/restoran')&&id!==b.owner&&!b.restaurant){
  await say('Potvrdi broj restorana. Ovo je test bez pripreme hrane.',{keyboard:[[{text:'Potvrdi broj restorana',request_contact:true}]],resize_keyboard:true,one_time_keyboard:true})
 }else if(m.contact&&!b.restaurant&&id!==b.owner){
  if(m.forward_origin||m.contact.user_id!==sender.id||m.contact.phone_number.replace(/\D/g,'').replace(/^00/,'').replace(/^0/,'381')!==env.PHONE)return say('Broj nije potvrđen. Koristi nalog restorana.')
  const r=await sql(env,'UPDATE bot SET restaurant=? WHERE id=1 AND restaurant IS NULL AND owner IS NOT ?',id,id).run()
  if(r.meta.changes)await say('Pronto TEST · Restoran povezan. Ne pripremaj hranu.')
 }
}
async function route(req,env,ctx){
 const url=new URL(req.url),p=url.pathname
 const post=req.method==='POST'
 const body=async()=>{check(post&&req.headers.get('content-type')?.startsWith('application/json'),400);const s=await req.text();check(s.length<32768,413);return JSON.parse(s)}
 if(p==='/telegram'){
  check(req.headers.get('X-Telegram-Bot-Api-Secret-Token')===env.HOOK,403)
  const b=await config(env)
  if(b)await hook(await body(),env,b,ctx)
  return json(true)
 }
 if(p==='/')return new Response(pages[p],{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
 const customer=customerRequest(req)
 if(customer){
  if(req.method==='OPTIONS')return new Response(null,{status:204})
  check(post&&env.CUSTOMER&&req.headers.get('X-Pronto-Test')===env.CUSTOMER,403)
 }else if(post)check(req.headers.get('Origin')===url.origin,403)
 const session=await digest('pronto:'+env.ACCESS+env.KEY)
 const login=p==='/login'&&post
 if(login)check((await body()).value===env.ACCESS,401)
 else if(!customer)check((req.headers.get('Cookie')||'').split(';').some(x=>x.trim()==='__Host-pronto='+session),401)
 if(Object.hasOwn(pages,p))return new Response(pages[p],{headers:{...headers,'Content-Type':(p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html')+'; charset=utf-8'}})
 if(/^\/[\w.-]+\.(webp|jpg|mp4|png|svg|woff2)$/.test(p))return Response.redirect('https://padzaprogramer.github.io/pronto-mladenovac'+p,302)
 let b=await config(env)
 if(p==='/connect'){
  const input=String((await body()).value||'').replace(/[\u200b-\u200f\ufeff]/g,'').trim()
  const matches=input.match(/\b\d{5,}:[\w-]{25,}/g)||[]
  if(matches.length!==1)return json({error:'Potreban je jedan Telegram token iz BotFather poruke. Pristupni kod sajta ovde ne važi.'},400)
  const token=matches[0]
  const endpoint=url.origin+'/telegram'
  let me,current,stage='getMe'
  try{
   me=await telegram(token,'getMe')
   if(me.username?.toLowerCase()!=='prontomladenovacordersbot')return json({error:'Token pripada drugom botu. Izaberi @ProntoMladenovacOrdersBot.'},409)
   stage='getWebhookInfo'
   current=await telegram(token,stage)
  }catch(e){
   if([401,404].includes(e.telegramStatus))return json({error:'Telegram je odbio ovaj token. Proveri aktivan token u BotFatheru.'},422)
   return json({error:'Telegram nije potvrdio '+stage+' ('+(e.telegramStatus||(['TypeError','ReferenceError','TimeoutError','AbortError'].includes(e.name)?e.name:'veza'))+'). Pokušaj ponovo.'},502)
  }
  if(current.url&&current.url!==endpoint)return json({error:'Bot već koristi drugi servis. Napravi zasebnog test bota.'},409)
  if(b&&(await vault(env.KEY,b.secret,false))!==token)return json({error:'Drugi bot je već povezan.'},409)
  try{if(!b)await sql(env,'INSERT INTO bot(id,secret,username,code,expiry) VALUES(1,?,?,?,?)',await vault(env.KEY,token,true),me.username,random(),Date.now()+900000).run()}catch{return json({error:'Server nije sačuvao vezu sa botom.'},500)}
  try{await telegram(token,'setWebhook',{url:endpoint,secret_token:env.HOOK,allowed_updates:['message','callback_query'],drop_pending_updates:true})}
  catch{if(!b)await sql(env,'DELETE FROM bot WHERE id=1 AND owner IS NULL AND restaurant IS NULL').run();return json({error:'Telegram nije potvrdio vezu. Pokušaj ponovo.'},502)}
  b=await config(env)
 }
 if(login||p==='/connect'||p==='/info'){
  if(b&&!b.owner&&b.expiry<Date.now()){
   await sql(env,'UPDATE bot SET code=?,expiry=? WHERE id=1 AND owner IS NULL AND expiry<?',random(),Date.now()+900000,Date.now()).run()
   b=await config(env)
  }
  const orders=b?(await sql(env,'SELECT o.id,o.total,o.state,max(e.sent=-1) failed,max(e.sent=0) pending FROM orders o JOIN events e ON e.oid=o.id GROUP BY o.id ORDER BY o.id DESC LIMIT 10').all()).results:[]
  return json({bot:b?.username,owner:!!b?.owner,restaurant:!!b?.restaurant,code:b?.code,orders},200,login?{'Set-Cookie':'__Host-pronto='+session+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400'}:{})
 }
 if(p==='/api/status'){
  const {token}=await body()
  check(typeof token==='string'&&/^[a-f0-9-]{36}$/.test(token))
  const row=await sql(env,"SELECT o.id,o.state,e.sent FROM orders o JOIN events e ON o.id=e.oid WHERE o.token=? AND e.dest='restaurant' AND e.state='nova'",token).first()
  check(row,404)
  return json({id:row.id,state:row.state,label:labels[row.state],sent:row.sent})
 }
 if(p==='/api/order'){
  check(b?.restaurant,409)
  const payload=await body(),t=payload.token
  if(payload.testOnly){
   // Keep buyer identity and location entirely on the device in the pilot.
   payload.draft={method:payload.method,customer:'Test',phone:'0000000',street:'Test',building:'1',town:'Test'}
  }
  const o=normalize(payload)
  check(typeof t==='string'&&/^[a-f0-9-]{36}$/.test(t))
  const summary=[o.method,...o.items.map(x=>x.q+' × '+x.name+' '+x.opts.join(', '))].join('\n').slice(0,3200)
  const d=await digest(JSON.stringify([o.total,summary]))
  await sql(env,'INSERT OR IGNORE INTO orders(token,digest,total,summary,created) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM orders WHERE created>?)<10',t,d,o.total,summary,Date.now(),Date.now()-60000).run()
  const old=await sql(env,'SELECT id,digest FROM orders WHERE token=?',t).first()
  check(old,429);check(old.digest===d,409)
  ctx.waitUntil(drain(env))
  return json({id:old.id})
 }
 return json({},404)
}
function customerRequest(req){
 return req.headers.get('Origin')==='https://padzaprogramer.github.io'&&['/api/order','/api/status'].includes(new URL(req.url).pathname)
}
export default {
 async fetch(req,env,ctx){
  let res
  try{res=await route(req,env,ctx)}catch(e){res=json({},e.status||500)}
  if(customerRequest(req)){
   res.headers.set('Access-Control-Allow-Origin','https://padzaprogramer.github.io')
   res.headers.set('Access-Control-Allow-Headers','content-type,x-pronto-test')
   res.headers.set('Access-Control-Allow-Methods','POST,OPTIONS')
   res.headers.set('Access-Control-Max-Age','600')
   res.headers.set('Vary','Origin')
  }
  return res
 },
 async scheduled(_,env,ctx){ctx.waitUntil(drain(env))}
}
