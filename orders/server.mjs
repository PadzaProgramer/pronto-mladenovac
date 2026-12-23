import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { createHash, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'

const read = name => readFileSync(new URL('../'+name,import.meta.url))
const menu = runInNewContext(read('menu.js')+';menu')
const experience = read('experience.js').toString()
const app = read('app.js').toString()
const {choices,extraSum,mapLink} = runInNewContext([
 app.slice(app.indexOf('const recipes='),app.indexOf('function tags(')),
 experience.slice(0,experience.indexOf('function tweaks(')),
 experience.slice( experience.indexOf('function extraSum('),experience.indexOf('function unit(')),
 experience.slice(experience.indexOf('function mapLink('),experience.indexOf('function deliveryForm(')),
 '({choices,extraSum,mapLink})'
].join('\n'))
menu.Dezerti=menu.Dezerti.slice(0,3)
const rows=Object.values(menu).flat()
const next={nova:['prihvacena','odbijena','otkazana'],prihvacena:['realizovana','otkazana']}
const hash=x=>createHash('sha256').update(x).digest()
function check(ok,status=400){if(!ok)throw Object.assign(new Error(),{status})}
function normalize({cart,draft,total}){
 check(Array.isArray(cart)&&cart.length&&cart.length<=50&&draft)
 let sum=0
 const items=cart.map(({n,s,q,opts=[],note=''})=>{
  const row=rows.find(r=>r[0]===n)
  check(row&&Number.isInteger(s)&&s>=0&&s<row.length-1&&Number.isInteger(q)&&q>0&&q<=99)
  check(Array.isArray(opts)&&new Set(opts).size===opts.length&&opts.every(o=>choices(n).includes(o)))
  check(typeof note==='string'&&note.length<=110)
  const price=(Number(String(row[s+1]).replace('.',''))+extraSum(opts))*q
  sum+=price
  return {name:n+(row.length===4?' '+['mala','srednja','velika'][s]:''),q,opts,note,price}
 })
 const method=draft.method, delivery=method==='Dostava'
 check(delivery||method==='Preuzimanje')
 const contact={}
 for(const key of ['customer','phone',...(delivery?['street','building','town','floor','flat','courier','pin']:['extra'])]){
  const v=draft[key]??''
  check(typeof v==='string'&&v.length<=(key==='pin'?2048:500))
  if(v.trim())contact[key]=v.trim()
 }
 check(contact.customer&&/^\+?\d{7,15}$/.test(contact.phone?.replace(/[\s()-]/g,'')||''))
 if(delivery){
  check(contact.street&&contact.building&&contact.town)
  if(contact.pin)check(contact.pin=mapLink(contact.pin))
  contact.call=!!draft.call
 }
 const shipping=delivery&&sum<=2000?200:0
 check(total===sum+shipping&&total>0,422)
 return {method,items,contact,shipping,total}
}
export function service(file,env={},send=fetch){
 const db=new DatabaseSync(file)
 db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, token TEXT UNIQUE, digest TEXT, data TEXT, state TEXT, paid INTEGER, created INTEGER);
 CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, oid INTEGER, state TEXT, at INTEGER, amount INTEGER, UNIQUE(oid,state));
 CREATE TABLE IF NOT EXISTS jobs(event INTEGER, channel TEXT, status TEXT, tries INTEGER DEFAULT 0, due INTEGER, PRIMARY KEY(event,channel));
 UPDATE jobs SET status='uncertain' WHERE status='sending';`)
 const sql=s=>db.prepare(s)
 function transaction(fn){
  db.exec('BEGIN IMMEDIATE')
  try{const result=fn(); db.exec('COMMIT');return result}
  catch(e){db.exec('ROLLBACK');throw e}
 }
 function log(id,state,amount){
  const now=Date.now()
  const event=sql('INSERT INTO events(oid,state,at,amount) VALUES(?,?,?,?)').run(id,state,now,amount).lastInsertRowid
  for(const channel of ['telegram','restoran']){
   if(channel==='restoran'&&(!env.RESTAURANT_CHAT||state!=='nova'))continue
   const enabled=env.TELEGRAM_ENABLED==='yes'
   sql('INSERT INTO jobs(event,channel,status,due) VALUES(?,?,?,?)').run(event,channel,enabled?'pending':'off',now)
  }
 }
 function create(payload){
  const {token}=payload
  check(typeof token==='string'&&/^[a-f0-9-]{36}$/.test(token))
  const data=JSON.stringify(normalize(payload)), digest=hash(data).toString('hex')
  return transaction(()=>{
   const old=sql('SELECT id,digest FROM orders WHERE token=?').get(token)
   if(old){check(old.digest===digest,409);return {id:old.id}}
   check(sql('SELECT count(*) n FROM orders WHERE created>?').get(Date.now()-60000).n<30,429)
   const id=sql("INSERT INTO orders(token,digest,data,state,created) VALUES(?,?,?,'nova',?)").run(token,digest,data,Date.now()).lastInsertRowid
   log(id,'nova',payload.total)
   return {id}
  })
 }
 function update({id,state,paid}){
  return transaction(()=>{
   const row=sql('SELECT * FROM orders WHERE id=?').get(id)
   check(row,404)
   check(next[row.state]?.includes(state),409)
   const done=state==='realizovana'
   if(done)check(Number.isSafeInteger(paid)&&paid>0&&paid<=1000000)
   const data=JSON.parse(row.data)
   if(!next[state]){
    delete data.contact
    for(const item of data.items)delete item.note
   }
   sql('UPDATE orders SET state=?, paid=?, data=? WHERE id=?').run(state,done?paid:null,JSON.stringify(data),id)
   log(id,state,done?paid:JSON.parse(row.data).total)
   return {id,state}
  })
 }
 async function drain(){
  const job=sql(`SELECT j.*,e.oid,e.state,e.amount,e.at FROM jobs j JOIN events e ON j.event=e.id
   WHERE status='pending' AND due<=? AND NOT EXISTS
   (SELECT 1 FROM jobs b JOIN events a ON a.id=b.event WHERE a.oid=e.oid AND b.channel=j.channel
    AND b.event<j.event AND b.status IN ('pending','sending')) ORDER BY event LIMIT 1`).get(Date.now())
  if(!job)return
  const {event,channel,oid,state,amount,tries}=job
  sql("UPDATE jobs SET status='sending' WHERE event=? AND channel=?").run(event,channel)
  let status='uncertain'
  try{
   const time=new Date(job.at).toLocaleString('sv-SE',{timeZone:'Europe/Belgrade'})
   let text=(env.TEST_MODE?'TEST - NE PRIPREMATI | ':'')+'Pronto | sajt #'+oid+' | '+state+' | '+(state==='realizovana'?'naplaceno ':'iznos ')+amount+' RSD | '+time
   if(channel==='restoran'){
    const row=sql('SELECT state,data FROM orders WHERE id=?').get(oid)
    if(row.state!=='nova'){
     sql("UPDATE jobs SET status='skipped' WHERE event=? AND channel=?").run(event,channel)
     return true
    }
    const order=JSON.parse(row.data)
    text+='\n'+order.method+'\n'+order.items.map(x=>x.q+' x '+x.name).join('\n')+'\nDetalji i ishod u panelu Prijem.'
   }
   const sms=channel==='sms'
   if(sms&&(env.SMS_ENABLED!=='yes'||env.TEST_MODE)){
    sql("UPDATE jobs SET status='off' WHERE event=? AND channel=?").run(event,channel)
    return true
   }
   const url=sms?'https://api.twilio.com/2010-04-01/Accounts/'+env.TWILIO_SID+'/Messages.json':'https://api.telegram.org/bot'+env.TELEGRAM_TOKEN+'/sendMessage'
   const res=await send(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:sms?{Authorization:'Basic '+Buffer.from(env.TWILIO_SID+':'+env.TWILIO_TOKEN).toString('base64')}:{},
    body:new URLSearchParams(sms?{To:env.OWNER_PHONE,From:env.TWILIO_FROM,Body:text}:{chat_id:channel==='restoran'?env.RESTAURANT_CHAT:env.OWNER_CHAT,text})})
   if(res.status===429)status=tries<3?'pending':'failed'
   else if(res.ok){
    const data=await res.json()
    status=(sms?data.sid&& !['failed','undelivered'].includes(data.status):data.ok)?'accepted':'failed'
   }else if(res.status<500)status='failed'
  }catch{}
  transaction(()=>{
   if(channel==='telegram'&&['failed','uncertain'].includes(status)&&env.SMS_ENABLED==='yes'&&!env.TEST_MODE&&state!=='prihvacena'){
    sql("INSERT OR IGNORE INTO jobs(event,channel,status,due) VALUES(?,'sms','pending',?)").run(event,Date.now())
   }
   sql('UPDATE jobs SET status=?,tries=tries+1,due=? WHERE event=? AND channel=?').run(status,Date.now()+60000*2**tries,event,channel)
  })
  return true
 }
 const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  const json=(obj,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
  try{
   const path=req.url.split('?')[0]
   if(path.startsWith('/api/')){
    if(path!=='/api/order')check(env.STAFF_KEY?.length>=24&&timingSafeEqual(hash(req.headers.authorization||''),hash('Bearer '+env.STAFF_KEY)),401)
    if(path==='/api/list'&&req.method==='GET'){
     const orders=sql("SELECT * FROM orders ORDER BY state IN ('nova','prihvacena') DESC,id DESC LIMIT 200").all()
     return json(orders.map(({id,state,data,paid,created})=>({id,state,paid,created,...JSON.parse(data),next:next[state]||[],
      history:sql('SELECT e.state,e.at,j.channel,j.status FROM events e JOIN jobs j ON e.id=j.event WHERE oid=? ORDER BY e.id').all(id)})))
    }
    check(req.method==='POST'&&req.headers['content-type']==='application/json',405)
    let raw=''
    req.setEncoding('utf8')
    for await(const chunk of req){raw+=chunk;check(raw.length<32768,413)}
    const payload=JSON.parse(raw)
    if(path==='/api/order')return json(create(payload))
    if(path==='/api/status')return json(update(payload))
    check(false,404)
   }
   const name=path==='/'?'index.html':path==='/prijem'?'orders/staff.html':path.slice(1)
   check(['index.html','orders/staff.html','app.js','experience.js','menu.js','style.css','experience.css','cart.css'].includes(name)||/^[\w.-]+\.(webp|jpg|png|svg|mp4|woff2)$/.test(name),404)
   if(env.TEST_MODE&&/\.(webp|jpg|png|svg|mp4|woff2)$/.test(name)){
    res.writeHead(302,{Location:'https://padzaprogramer.github.io/pronto-mladenovac/'+name})
    return res.end()
   }
   if(env.TEST_MODE&&name==='index.html'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    res.end(read(name).toString().replace('<body>','<body><div style="background:#831a12;color:white;text-align:center;padding:12px">TEST · Samo korpa · Bez stvarne pripreme hrane</div>'))
    return
   }
   const bytes=name==='app.js'?Buffer.concat([read(name),Buffer.from('\n;\n'),read('orders/checkout.js')]):read(name)
   res.setHeader('Content-Type',({html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',mp4:'video/mp4',svg:'image/svg+xml',woff2:'font/woff2',jpg:'image/jpeg'})[name.split('.').pop()]||'image/'+name.split('.').pop())
   res.end(bytes)
  }catch(e){json({error:true},e.status||(e.code==='ENOENT'?404:e instanceof SyntaxError||e instanceof TypeError?400:500))}
 })
 return {server,drain,db}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077)
 const env=process.env
 check(env.STAFF_KEY?.length>=24)
 if(env.SMS_ENABLED==='yes')check(env.OWNER_PHONE&&env.TWILIO_SID&&env.TWILIO_TOKEN&&env.TWILIO_FROM)
 if(env.TELEGRAM_ENABLED==='yes')check(env.OWNER_CHAT&&env.TELEGRAM_TOKEN)
 const {server,drain}=service(env.PRONTODB||homedir()+'/pronto.sqlite',env)
 server.listen(Number(env.PORT||8787),'127.0.0.1')
 setInterval(drain,1000)
}
