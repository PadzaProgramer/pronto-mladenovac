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
const buttons={prihvacena:'Prihvati',odbijena:'Odbij'}
const durations=[30,45,60,90]
function keyboard(id,state){
 const button=(text,action,style)=>({text,callback_data:id+'|'+action,style})
 if(state==='choose'){
  const times=durations.map(t=>button(t+' min','prep'+t,'success'))
  return {inline_keyboard:[times.slice(0,2),times.slice(2),[button('Nazad','back','primary')]]}
 }
 return {inline_keyboard:state==='nova'?[[button(buttons.prihvacena,'prihvacena','success'),button(buttons.odbijena,'odbijena','danger')]]:[]}
}
const clock=at=>new Intl.DateTimeFormat('sr-Latn-RS',{timeZone:'Europe/Belgrade',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at)
function estimate(min,accepted){
 return min&&accepted?'Priprema '+min+' min · Spremno oko '+clock(accepted+min*60000):''
}
const apology='Izvinjavamo se, trenutno ne možemo da prihvatimo vašu porudžbinu. Hvala vam na razumevanju. Picerija Pronto'
function ownerMessage(j){
 const lines=['TEST · Pronto #'+j.oid+' · '+labels[j.state]+' · '+clock(j.at),'Porudžbina sa sajta · '+j.total.toLocaleString('sr-Latn-RS')+' RSD']
 if(j.state==='nova')lines.push('Čeka se odluka restorana.')
 else if(j.state==='realizovana'&&j.fee_para!=null){
  lines.push(estimate(j.prep_minutes,j.at),'Provizija '+j.rate_percent+'% · '+(j.fee_para/100).toLocaleString('sr-Latn-RS')+' RSD')
 }else if(j.state==='odbijena'||j.state==='otkazana')lines.push('Provizija · 0 RSD')
 else if(j.state==='realizovana')lines.push('Provizija · 0 RSD (raniji test bez izabranog termina)')
 lines.push('📊 /izvestaj')
 return lines.join('\n')
}
async function deliverPending(env){
 for(let i=0;i<3;i++){
  if(!await drain(env))break
  if(i<2)await new Promise(resolve=>setTimeout(resolve,1100))
 }
}
async function drain(env){
 const jobs=await sql(env,`SELECT e.*,c.fee_para,c.rate_percent,o.prep_minutes,o.summary,o.total,o.state AS current_state FROM events e JOIN orders o ON o.id=e.oid LEFT JOIN pronto_commission c ON c.order_id=o.id
 WHERE e.sent=0 AND (e.dest='restaurant' OR EXISTS(SELECT 1 FROM bot WHERE owner IS NOT NULL)) AND e.due<=? AND NOT EXISTS(SELECT 1 FROM events p WHERE p.oid=e.oid AND p.dest=e.dest AND p.id<e.id AND p.sent=0)
 ORDER BY e.id LIMIT 8`,Date.now()).all()
 if(!jobs.results.length)return
 const b=await config(env),token=await vault(env.KEY,b.secret,false)
 await Promise.all(jobs.results.map(async j=>{
  const now=Date.now()
  const claim=await sql(env,'UPDATE events SET due=?,attempt=attempt+1 WHERE id=? AND sent=0 AND due<=? AND attempt=?',now+60000,j.id,now,j.attempt).run()
  if(!claim.meta.changes)return
  const staff=j.dest==='restaurant'
  let text=staff?'TEST · Pronto #'+j.oid+' · '+labels[j.state]+' · '+j.total+' RSD\nNE PRIPREMATI HRANU\n'+j.summary+'\n'+locked:ownerMessage(j)
  try{
   const pending=['late','manual','nova'].includes(j.state)
   const prefix='TEST · Pronto #'+j.oid+' · NE PRIPREMATI HRANU\n'
   if(j.state==='late')text=prefix+(staff?'Prošla su 3 minuta. Odgovorite na porudžbinu.\n'+j.total+' RSD · '+j.summary:'Restoran kasni sa odgovorom. Prošla su 3 minuta.')
   if(j.state==='manual')text=prefix+'Kupac je poslao podsetnik.\n'+j.total+' RSD · '+j.summary
   if(j.state==='review')text=prefix+'Kupac navodi da je porudžbina realizovana nakon odbijanja. Proveri slučaj · '+j.total+' RSD. Provizija nije knjižena.'
   if(j.state==='otkazana'&&staff)text=prefix+'Kupac je otkazao porudžbinu.'
   if(j.state==='odbijena'&&!staff)text+='\n'+await report(env)
   if(b.owner===b.restaurant)text=(staff?'🍕 RESTORAN':'📊 VLASNIK')+'\n'+text
   if(!(pending&&(staff||j.state==='late')&&j.current_state!=='nova'))await telegram(token,'sendMessage',{chat_id:b[j.dest],text,...(staff&&pending?{reply_markup:keyboard(j.oid,'nova')}:{})})
   await sql(env,'UPDATE events SET sent=1 WHERE id=?',j.id).run()
  }catch{if(j.attempt>=3)await sql(env,'UPDATE events SET sent=-1 WHERE id=?',j.id).run()}
 }))
 return true
}
const dayMs=86400000
const belgradeDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Belgrade',year:'numeric',month:'2-digit',day:'2-digit'})
const belgradeHour=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Belgrade',hour:'2-digit',hourCycle:'h23'})
// Calendar dates use UTC placeholders. In Belgrade the offset at 00 UTC is
// still the local midnight offset, including both clock-change Sundays.
const localMidnight=d=>d-Number(belgradeHour.format(d))*3600000
const dateCaption=d=>new Date(d).toISOString().slice(0,10).split('-').reverse().join('.')+'.'
const periodTitles={dan:'Dan',nedelja:'Nedelja',mesec:'Mesec'}
function periodRange(kind,day){
 const d=new Date(day)
 if(kind==='mesec'){
  const month=n=>Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1)
  return [month(0),month(1),month(-1)]
 }
 const span=kind==='nedelja'?7:1
 const start=span===7?day-((d.getUTCDay()+6)%7)*dayMs:day
 return [start,start+span*dayMs,start-span*dayMs]
}
async function salesReport(env,kind='sve',anchor='sad'){
 const now=Date.now(),today=Date.parse(belgradeDate.format(now))
 const day=anchor==='sad'?today:Math.min(today,Number(anchor)*dayMs)
 const list=kind==='sve'?Object.keys(periodTitles):[kind]
 const ranges=list.map(k=>periodRange(k,day))
 const values=ranges.map(([start,end])=>[localMidnight(start),Math.min(now+1,localMidnight(end))])
 const query=`WITH periods(k,a,b) AS (VALUES ${values.map((_,i)=>'('+i+',?,?)').join(',')})
 SELECT k,
 (SELECT COUNT(*) FROM commission_entries WHERE booked_at>=a AND booked_at<b) accepted,
 (SELECT COUNT(*) FROM events WHERE dest='owner' AND state='odbijena' AND at>=a AND at<b) refused,
 (SELECT COALESCE(SUM(base_rsd),0) FROM pronto_commission WHERE booked_at>=a AND booked_at<b) turnover,
 (SELECT COALESCE(SUM(fee_para),0) FROM pronto_commission WHERE booked_at>=a AND booked_at<b) fees
 FROM periods ORDER BY k`
 const {results}=await sql(env,query,...values.flat()).all()
 const money=n=>n.toLocaleString('sr-Latn-RS')+' RSD'
 const lines=['📊 Pronto · TEST · Vlasnički izveštaj']
 for(const r of results){
  const [start,end]=ranges[r.k]
  lines.push('',periodTitles[list[r.k]]+' · '+dateCaption(start)+(end-start>dayMs?' – '+dateCaption(end-dayMs):''),
   'Realizovano '+r.accepted+' · Odbijeno '+r.refused,
   'Promet '+money(r.turnover),'Tvoja provizija '+money(r.fees/100))
 }
 lines.push('','Ažurirano '+dateCaption(today)+' u '+clock(now)+' · Beograd')
 const button=(text,k,d)=>({text,callback_data:'sales|'+k+'|'+(d==null?'sad':d/dayMs)})
 const rows=[Object.entries(periodTitles).map(([k,t])=>button((kind===k?'✓ ':'')+t,k))]
 if(kind!=='sve'){
  const [start,end,prev]=ranges[0]
  const nav=[button('‹ Prethodni',kind,prev),button('Tekući',kind)]
  if(end<=today)nav.push(button('Sledeći ›',kind,end))
  rows.push(nav)
 }
 rows.push([button('↻ Osveži',kind,anchor==='sad'?null:day),...(kind==='sve'?[]:[button('Sva tri perioda','sve')])])
 return {text:lines.join('\n'),reply_markup:{inline_keyboard:rows}}
}
async function hook(u,env,b,ctx){
 const token=await vault(env.KEY,b.secret,false)
 const call=(method,data)=>telegram(token,method,data)
 const c=u.callback_query,m=c?.message||u.message
 const sender=c?.from||m?.from
 if(!sender||sender.is_bot||m?.chat?.type!=='private'||sender.id!==m.chat.id)return
 const id=String(sender.id)
 const say=(text,reply_markup={remove_keyboard:true})=>call('sendMessage',{chat_id:id,text,reply_markup})
 if(c&&String(c.data).startsWith('sales|')){
  const match=/^sales\|(dan|nedelja|mesec|sve)\|(sad|[0-9]{1,5})$/.exec(c.data)
  if(id!==b.owner||!match)return call('answerCallbackQuery',{callback_query_id:c.id,text:'Samo za vlasnika.'})
  const payload=await salesReport(env,match[1],match[2])
  if(payload.text!==m.text)await call('editMessageText',{chat_id:id,message_id:m.message_id,...payload})
  return call('answerCallbackQuery',{callback_query_id:c.id,text:'Izveštaj je ažuran.'})
 }
 if(id===b.owner&&!c){
  const command=/^\/(izvestaj|izveštaj|dan|nedelja|mesec)(?:@prontomladenovacordersbot)?$/i.exec((m.text||'').trim())
  if(command){
   const k=command[1].toLowerCase()
   const payload=await salesReport(env,k.startsWith('izve')?'sve':k)
   return say(payload.text,payload.reply_markup)
  }
 }
 if(id===b.owner&&m.text==='/rizik'&&!c)return say(await report(env))
 if(c){
  let result='Akcija nije dostupna.'
  if(id===b.restaurant){
   const [oid,action]=String(c.data).split('|')
   const o=await sql(env,'SELECT id,state,total,summary,prep_minutes FROM orders WHERE id=?',oid).first()
   const minutes=durations.find(n=>action==='prep'+n)
   const state=minutes?'realizovana':action
   if(o){
    let display=o.state
    result='Status je već promenjen.'
    if(o.state==='nova'&&['prihvacena','back'].includes(action)){
     display=action==='back'?'nova':'choose'
     result=display==='choose'?'Izaberite vreme pripreme':'Izaberite odgovor'
    }else if(o.state==='nova'&&(minutes||action==='odbijena')){
     const r=await sql(env,'UPDATE orders SET state=?,prep_minutes=COALESCE(?,prep_minutes) WHERE id=? AND state=?',state,minutes||null,o.id,o.state).run()
     if(r.meta.changes){
      result=labels[state]
      ctx.waitUntil(drain(env))
     }
     display=null
    }
    const current=await sql(env,"SELECT o.state,o.prep_minutes,e.at FROM orders o LEFT JOIN events e ON e.oid=o.id AND e.state=o.state AND e.dest='owner' WHERE o.id=?",o.id).first()
    if(!display||current.state!==o.state)display=current.state
    const detail=display==='choose'?'Izaberite vreme pripreme. Izborom vremena konačno potvrđujete porudžbinu.':estimate(current.prep_minutes,current.at)
    const contact=current.state==='realizovana'?await privateDetails(env,o.id):''
    const text=[b.owner===b.restaurant?'🍕 RESTORAN':'','TEST · Pronto #'+o.id+' · '+labels[current.state]+' · '+o.total+' RSD','NE PRIPREMATI HRANU',o.summary,detail,current.state==='nova'?locked:contact].filter(Boolean).join('\n')
    if(m.text!==text||display==='choose'||action==='back'){
     try{
      const edit=await call('editMessageText',{chat_id:id,message_id:m.message_id,text,reply_markup:keyboard(o.id,display)})
      const confirmed=Date.now()
      if(contact){
       if(!Number.isSafeInteger(edit?.message_id)||edit.message_id!==m.message_id||
          String(edit.chat?.id)!==id||edit.text!==text)throw Error('Unverified edit')
       const edited=Number.isSafeInteger(edit.edit_date)&&edit.edit_date>0?edit.edit_date*1000:null
       const record=()=>sql(env,`INSERT INTO contact_disclosures(order_id,message_id,telegram_edit_ms,confirmed_ms)
        VALUES(?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET message_id=excluded.message_id,
        telegram_edit_ms=excluded.telegram_edit_ms,confirmed_ms=excluded.confirmed_ms
        WHERE excluded.confirmed_ms<contact_disclosures.confirmed_ms`,o.id,edit.message_id,edited,confirmed).run()
       try{await record()}catch{await record()}
      }
     }
     catch{result='Proverite status i pokušajte ponovo.'}
    }
   }
  }
  await call('answerCallbackQuery',{callback_query_id:c.id,text:result}).catch(()=>{})
 }else if(m.text==='/start '+b.code&&b.code&&Date.now()<b.expiry&&id!==b.restaurant){
  const r=await sql(env,'UPDATE bot SET owner=?,code=NULL WHERE id=1 AND owner IS NULL AND code=? AND restaurant IS NOT ?',id,b.code,id).run()
  if(r.meta.changes){await say('Pronto TEST · Povezan je tvoj vlasnički nalog.');ctx.waitUntil(deliverPending(env))}
 }else if((m.text==='/start restoran'||m.text==='/restoran')&&id!==b.owner&&!b.restaurant&&env.PHONE){
  await say('Potvrdi broj restorana. Ovo je test bez pripreme hrane.',{keyboard:[[{text:'Potvrdi broj restorana',request_contact:true}]],resize_keyboard:true,one_time_keyboard:true})
 }else if(m.contact&&!b.restaurant&&env.PHONE&&id!==b.owner){
  if(m.forward_origin||m.contact.user_id!==sender.id||m.contact.phone_number.replace(/\D/g,'').replace(/^00/,'').replace(/^0/,'381')!==env.PHONE)return say('Broj nije potvrđen. Koristi nalog restorana.')
  const r=await sql(env,'UPDATE bot SET restaurant=? WHERE id=1 AND restaurant IS NULL AND owner IS NOT ?',id,id).run()
  if(r.meta.changes)await say('Pronto TEST · Restoran povezan. Ne pripremaj hranu.')
 }
}
const locked='🔒 Kontakt i napomene dostupni tek po izboru vremena.'
async function privateDetails(env,id){
 const row=await sql(env,`SELECT p.sealed FROM protection p JOIN pronto_commission c ON c.order_id=p.oid JOIN orders o ON o.id=p.oid WHERE o.state='realizovana' AND p.oid=? AND p.sealed IS NOT NULL`,id).first()
 return row?await vault(env.KEY,row.sealed,false):''
}
async function report(env){
 const now=Date.now()
 const r=await sql(env,`SELECT count(*) n, count(*) FILTER(WHERE state='realizovana') ok,
 count(*) FILTER(WHERE state='odbijena') refused,
 count(*) FILTER(WHERE state='otkazana') cancelled,
 count(*) FILTER(WHERE state='nova' AND created<=?) ignored,
 count(*) FILTER(WHERE state='nova' AND created>?) waiting,
 count(*) FILTER(WHERE total>=3000 AND state='odbijena') big,
 count(*) FILTER(WHERE total>=3000 AND state IN ('realizovana','odbijena')) largeN,
 count(*) FILTER(WHERE answer='fulfilled') flagged,
 count(*) FILTER(WHERE EXISTS (SELECT 1 FROM events e WHERE e.oid=o.id AND e.state='late')) slow
 FROM orders o JOIN protection p ON p.oid=o.id WHERE created>=?`,now-300000,now-300000,now-30*86400000).first()
 const n=r.n-r.waiting,loss=r.refused+r.ignored+r.cancelled
 const rate=n?Math.round(100*loss/n):0
 const elevated=r.largeN>=5&&r.big/r.largeN>=0.4&&r.big/r.largeN>(r.refused-r.big)/Math.max(1,r.ok+r.refused-r.largeN)
 const risk=r.flagged||elevated||n>=10&&rate>=20?'🔴 Za proveru':n<10?'Mali uzorak':rate>=10?'🟡 Pratiti':'🟢 Nizak rizik'
 return ['TEST · Pronto · poslednjih 30 dana od uvođenja zaštite',risk,'Ukupno '+r.n+' · Prihvaćeno '+r.ok+' · Odbijeno '+r.refused,'Čeka se '+r.waiting+' · Bez odgovora ≥5 min '+r.ignored+' · Otkazano '+r.cancelled,'Kašnjenja ≥3 min '+r.slow+' · Neuspešno '+loss+'/'+n+' ('+rate+'%)','Odbijeno ≥3.000 RSD: '+r.big+'/'+r.largeN+' odluka','Kupci prijavili realizaciju posle odbijanja: '+r.flagged,'Signal za proveru, bez automatske naplate.'].join('\n')
}
async function overdue(env){
 await sql(env,`INSERT OR IGNORE INTO events(oid,state,dest,at)
 SELECT o.id,'late',d.dest,? FROM orders o JOIN protection p ON p.oid=o.id CROSS JOIN (SELECT 'owner' dest UNION ALL SELECT 'restaurant') d
 WHERE o.state='nova' AND o.created<=? AND o.created>?`,Date.now(),Date.now()-180000,Date.now()-86400000).run()
}
function waitInfo(row,env,b){
 if(row.state==='realizovana'&&env.PHONE&&b.restaurant!==b.owner)return {phone:'+'+env.PHONE}
 if(row.state!=='nova')return {answer:row.answer}
 const age=Date.now()-row.created
 return {waitMs:Math.max(0,180000-age),cancelMs:Math.max(0,300000-age),reminded:!!row.reminded}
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
  const orders=b?(await sql(env,'SELECT o.id,o.total,o.state,o.prep_minutes,(SELECT fee_para FROM pronto_commission WHERE order_id=o.id) AS feePara,d.confirmed_ms,d.telegram_edit_ms,p.synthetic,max(e.sent=-1) failed,max(e.sent=0) pending FROM orders o JOIN events e ON e.oid=o.id LEFT JOIN contact_disclosures d ON d.order_id=o.id LEFT JOIN protection p ON p.oid=o.id GROUP BY o.id ORDER BY o.id DESC LIMIT 10').all()).results:[]
  if(b?.owner&&orders.some(o=>o.pending)&&login)ctx.waitUntil(deliverPending(env))
  const commission=await sql(env,'SELECT count(*) AS n,coalesce(sum(base_rsd),0) AS base,coalesce(sum(fee_para),0) AS feePara FROM pronto_commission').first()
  return json({commission,bot:b?.username,owner:!!b?.owner,restaurant:!!b?.restaurant,dual:!!b?.owner&&b.owner===b.restaurant,code:b?.code,orders},200,login?{'Set-Cookie':'__Host-pronto='+session+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400'}:{})
 }
 if(['/api/status','/api/remind','/api/cancel','/api/feedback'].includes(p)){
  const {token,answer}=await body()
  check(typeof token==='string'&&/^[a-f0-9-]{36}$/.test(token))
  if(p!=='/api/status'){
   const now=Date.now()
   let r
   if(p==='/api/remind')r=await sql(env,"INSERT OR IGNORE INTO events(oid,state,dest,at) SELECT id,'manual','restaurant',? FROM orders JOIN protection ON oid=id WHERE token=? AND state='nova' AND created<=?",now,token,now-180000).run()
   if(p==='/api/cancel')r=await sql(env,"UPDATE orders SET state='otkazana' WHERE token=? AND state='nova' AND created<=?",token,now-300000).run()
   if(p==='/api/feedback'){
    check(['fulfilled','contact','none'].includes(answer),400)
    r=await sql(env,"UPDATE protection SET answer=?,answered=? WHERE answer IS NULL AND oid=(SELECT id FROM orders WHERE token=? AND state='odbijena')",answer,now,token).run()
   }
   check(r.meta.changes,409)
   ctx.waitUntil(deliverPending(env))
  }
  const row=await sql(env,"SELECT o.id,o.state,o.created,o.prep_minutes,a.at,e.sent,p.answer,EXISTS(SELECT 1 FROM events m WHERE m.oid=o.id AND m.state='manual') reminded FROM orders o LEFT JOIN protection p ON p.oid=o.id JOIN events e ON o.id=e.oid LEFT JOIN events a ON a.oid=o.id AND a.state=o.state AND a.dest='owner' WHERE o.token=? AND e.dest='restaurant' AND e.state='nova'",token).first()
  check(row,404)
  if(row.state==='nova'&&Date.now()-row.created>=180000&&!await sql(env,"SELECT 1 FROM events WHERE oid=? AND state='late'",row.id).first()){
   await overdue(env);ctx.waitUntil(drain(env))
  }
  const message=row.state==='odbijena'?apology:estimate(row.prep_minutes,row.at)
  return json({...waitInfo(row,env,b),id:row.id,state:row.state,label:[row.state==='realizovana'&&row.prep_minutes?'Prihvaćena':labels[row.state],message].filter(Boolean).join(' · '),message,minutes:row.prep_minutes,readyAt:row.prep_minutes&&row.at?row.at+row.prep_minutes*60000:null,sent:row.sent})
 }
 if(p==='/api/order'){
  check(b?.restaurant,409)
  const payload=await body(),t=payload.token
  if(payload.testOnly){
   // Keep buyer identity and location entirely on the device in the pilot.
   payload.draft={method:payload.method,customer:'Test kupac',phone:'0000000000',street:'Test ulica',building:'1',town:'Mladenovac',courier:'Test bez dostave'}
  }
  const o=normalize(payload)
  check(typeof t==='string'&&/^[a-f0-9-]{36}$/.test(t))
  const c=o.contact
  const zone=o.method==='Dostava'?(c.town.toLowerCase()==='mladenovac'?' · Mladenovac':' · Druga zona'):''
  const details=[c.customer,c.phone,[c.street,c.building,c.town].filter(Boolean).join(' '),c.floor&&'Sprat '+c.floor,c.flat&&'Stan '+c.flat,c.pin,c.call&&'Pozovi pri dolasku',c.courier,c.extra,...o.items.map(x=>x.note&&x.name+' · '+x.note)].filter(Boolean).join('\n')
  check(details.length<=2200,413)
  const sealed=await vault(env.KEY,details,true)
  const summary=[o.method+zone,...o.items.map(x=>x.q+' × '+x.name+' '+x.opts.join(', '))].join('\n')
  check(summary.length+details.length<3650,413)
  const d=await digest(JSON.stringify([o.total,summary,await digest(env.KEY+details)]))
  await env.DB.batch([sql(env,'INSERT OR IGNORE INTO orders(token,digest,total,summary,created) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM orders WHERE created>?)<10',t,d,o.total,summary,Date.now(),Date.now()-60000),
   sql(env,"INSERT OR IGNORE INTO protection(oid,sealed,synthetic) SELECT id,?,? FROM orders WHERE token=? AND digest=? AND state='nova'",sealed,payload.testOnly?1:0,t,d)])
  const old=await sql(env,'SELECT id,digest,created,state FROM orders WHERE token=?',t).first()
  check(old,429);check(old.digest===d,409)
  ctx.waitUntil(drain(env))
  return json({id:old.id,...waitInfo(old,env,b)})
 }
 return json({},404)
}
function customerRequest(req){
 return req.headers.get('Origin')==='https://padzaprogramer.github.io'&&['/api/order','/api/status','/api/remind','/api/cancel','/api/feedback'].includes(new URL(req.url).pathname)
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
 async scheduled(_,env,ctx){
  await overdue(env)
  await sql(env,'UPDATE protection SET sealed=NULL WHERE sealed IS NOT NULL AND oid IN (SELECT id FROM orders WHERE created<?)',Date.now()-86400000).run()
  ctx.waitUntil(deliverPending(env))
 }
}
