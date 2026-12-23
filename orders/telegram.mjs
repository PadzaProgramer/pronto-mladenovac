import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {service} from './server.mjs'

export function pairing(phone,code,env,api){
 const start=Date.now()
 const digits=s=>String(s).replace(/[^0-9]/g,'').replace(/^00/,'').replace(/^0/,'381')
 if(!/^3816\d{7,8}$/.test(digits(phone)))throw Error('phone')
 const waiting=new Set()
 return async m=>{
  const id=m?.chat?.id
  if(!id||m.chat.type!=='private'||m.from?.id!==id||m.from.is_bot||Date.now()-start>900000)return
  const say=(text,reply_markup={remove_keyboard:true})=>api('sendMessage',{chat_id:id,text,reply_markup})
  if(m.text==='/start '+code&&!env.OWNER_CHAT&&id!==env.RESTAURANT_CHAT){
   await say('Pronto TEST · Povezan vlasnički nalog.')
   env.OWNER_CHAT=id
  }else if(m.text==='/start restoran'&&!env.RESTAURANT_CHAT&&id!==env.OWNER_CHAT){
   waiting.add(id)
   await say('Potvrdi broj restorana sa svog Telegram naloga.',{keyboard:[[{text:'Potvrdi broj restorana',request_contact:true}]],resize_keyboard:true,one_time_keyboard:true})
  }else if(m.contact&&waiting.has(id)&&id!==env.OWNER_CHAT&&!env.RESTAURANT_CHAT){
   if(m.contact.user_id!==id||m.forward_origin||digits(m.contact.phone_number)!==digits(phone))return say('Broj nije potvrđen. Ponovi /start restoran sa naloga restorana.')
   await say('Pronto TEST · Restoran je povezan. Ne pripremaj stvarnu hranu.')
   env.RESTAURANT_CHAT=id
  }
 }
}
async function main(){
 const token=process.env.TELEGRAM_TOKEN?.trim()
 delete process.env.TELEGRAM_TOKEN
 if(!/^\d+:[\w-]{25,}$/.test(token))throw Error('token')
 const phone=process.env.RESTAURANT_PHONE||readFileSync(new URL('../restoran.txt',import.meta.url),'utf8').trim()
 const env={TELEGRAM_TOKEN:token,TELEGRAM_ENABLED:'yes',TEST_MODE:true,STAFF_KEY:randomBytes(24).toString('hex')}
 async function api(method,data={}){
  const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(26000)})
  const result=await r.json()
  if(!result.ok)throw Error('telegram')
  return result.result
 }
 const bot=await api('getMe')
 if((await api('getWebhookInfo')).url)throw Error('webhook')
 const code=randomBytes(12).toString('hex')
 const pair=pairing(phone,code,env,api)
 console.log('1. Samo vlasnik otvara ovaj privatni link i bira Start (ne prosledjuj):\nhttps://t.me/'+bot.username+'?start='+code)
 console.log('2. Na Telegramu restorana otvori @'+bot.username+' i posalji /start restoran pa potvrdi svoj broj. Rok je 15 minuta.')
 let offset=0
 const end=Date.now()+900000
 while(!env.OWNER_CHAT||!env.RESTAURANT_CHAT){
  if(Date.now()>end)throw Error('timeout')
  for(const u of await api('getUpdates',{offset,timeout:15,allowed_updates:['message']})){
   await pair(u.message)
   offset=u.update_id+1
  }
 }
 await api('getUpdates',{offset,timeout:0})
 const {server,drain}=service(':memory:',env)
 server.listen(0,'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+server.address().port
  console.log('TEST je spreman. SMS iskljucen. Ostavi prozor otvoren.\nPorudzbina '+url+'\nPanel '+url+'/prijem\nKljuc za panel '+env.STAFF_KEY)
  if(process.platform==='win32')spawn('explorer.exe',[url],{stdio:'ignore'}).on('error',()=>{})
  setInterval(drain,750)
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{
 console.error(e.message==='webhook'?'Bot je zauzet. Koristi zasebnog test bota.':e.message==='timeout'?'Isteklo je vreme. Pokreni ponovo.':'Povezivanje nije uspelo. Proveri token novog bota, internet i broj restorana.')
 process.exitCode=1
})
