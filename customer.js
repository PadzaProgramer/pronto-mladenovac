;(()=>{
 const hosted=location.hostname==='pronto-telegram-test.pronto-e53.workers.dev'
 const storage='pronto-customer-test'
 let key=''
 function activate(){
  const invite=new URLSearchParams(location.hash.slice(1)).get('test')
  if(invite&&/^[0-9a-f]{32}$/.test(invite)){
   key=invite
   try{localStorage.setItem(storage,key)}catch{}
   history.replaceState(null,'',location.pathname+location.search)
  }else try{key=localStorage.getItem(storage)||''}catch{}
 }
 activate()
 if(!hosted&&!key){window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#test='))location.reload()});return}
 async function request(path,data){
  const headers={'Content-Type':'application/json'}
  if(!hosted)headers['X-Pronto-Test']=key
  const res=await fetch((hosted?'':'https://pronto-telegram-test.pronto-e53.workers.dev')+'/api/'+path,{
   method:'POST',headers,credentials:hosted?'same-origin':'omit',referrerPolicy:'no-referrer',
   body:JSON.stringify(data),signal:AbortSignal.timeout(16000)})
  if(!res.ok)throw Object.assign(Error(),{status:res.status})
  return res.json()
 }
 const waiting='pronto-waiting-v2'
 const watches=new Map()
 const timeoutText='Još čekamo odgovor restorana. Možeš da pošalješ podsetnik, a nakon 5 minuta možeš da otkažeš porudžbinu.'
 function actionButton(label,fn){
  const b=document.createElement('button')
  b.textContent=label;b.type='button'
  b.style.cssText='display:block;width:100%;border:none;background:#224738;color:white;padding:13px 14px;border-radius:999px;margin:10px 0;font:600 15px/1.4 system-ui;cursor:pointer'
  b.onclick=fn
  return b
 }
 function outcome(box,data,token){
  if(data.state==='realizovana'){
   const link=callLink(data.phone)
   if(link)box.append(link)
  }
  if(data.state!=='odbijena')return
  const thanks='Hvala, tvoj odgovor je zabeležen.'
  const survey=document.createElement('section')
  box.append(survey)
  if(data.answer){survey.textContent=thanks;return}
  survey.textContent='Da li te je restoran kontaktirao nakon odbijanja? Možeš odgovoriti i kasnije iz korpe.'
  const status=document.createElement('p')
  status.setAttribute('role','status')
  for(const [answer,label] of [['fulfilled','Da, porudžbina je realizovana'],['contact','Da, ali nije realizovana'],['none','Ne']]){
   survey.append(actionButton(label,async()=>{
    survey.querySelectorAll('button').forEach(b=>b.disabled=true)
    try{await request('feedback',{token,answer});survey.textContent=thanks}
    catch(e){
     if(e.status===409){survey.textContent='Odgovor je već zabeležen ili anketa nije dostupna.';return}
     status.textContent='Slanje nije uspelo. Pokušaj ponovo.'
     survey.querySelectorAll('button').forEach(b=>b.disabled=false)
    }
   }))
  }
  survey.append(status)
 }
 function callLink(number){
  if(!/^\+381\d{8,9}$/.test(number))return null
  const link=document.createElement('a')
  link.className='pill prontoCall'
  link.href='tel:'+number
  link.textContent='Pozovi restoran · '+number.replace(/^\+381(\d\d)(\d{3})(\d+)$/,'0$1 $2 $3')
  link.style.cssText='display:flex;justify-content:center;align-items:center;min-height:48px;width:100%;margin:14px 0 4px;padding:12px 8px;border-radius:999px;background:#a92c18;color:white;font:700 15px/1.35 system-ui;text-decoration:none;text-align:center;box-sizing:border-box'
  return link
 }
 function watch(id,token,at){
  if(watches.has(token))return
  let timer,ticker,stopped=false,waitingNow=true,deadline=at+180000,reminded=false,received=false,manual=false,busy=false
  const notice=document.createElement('aside')
  notice.setAttribute('role','status')
  notice.style.cssText='position:fixed;z-index:12000;left:50%;transform:translateX(-50%);top:12px;width:min(92vw,480px);padding:18px;box-sizing:border-box;border-radius:20px;background:#fff7e5;color:#282019;box-shadow:0 8px 32px #0003;font:16px/1.45 system-ui'
  function current(){
   const el=$('#orderProgress')
   return buy.open&&el?.dataset.order===String(id)?el:null
  }
  function remember(){
   try{localStorage.setItem(waiting+token,JSON.stringify({id,at:deadline-180000}))}catch{}
  }
  function tick(){
   if(stopped||!waitingNow||document.hidden)return
   const left=Math.max(0,Math.ceil((deadline-Date.now())/1000))
   if(current()){
    const box=$('#prontoPending')
    if(!box)return
    box.hidden=false
    $('#waitClock').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
    $('#waitBar').style.width=(left/1.8)+'%'
    $('#waitBefore').hidden=!left
    const after=$('#waitAfter')
    after.hidden=!!left
    if(!left){
     const seconds=Math.max(0,Math.ceil((deadline+120000-Date.now())/1000))
     if(!after.children.length){
      after.textContent=timeoutText
      const note=document.createElement('p')
      async function act(path){
       if(busy)return
       busy=true
       try{
        const response=await request(path,{token})
        if(response.reminded)manual=true
        note.textContent=path==='cancel'?'Porudžbina je otkazana.':'Podsetnik je zabeležen.'
       }catch(e){note.textContent=e.status===409?'Proveravamo trenutni status…':'Slanje nije uspelo. Pokušaj ponovo.'}
       finally{busy=false;resume()}
      }
      const remind=actionButton('Pošalji podsetnik',()=>act('remind'))
      remind.id='remindOrder'
      const cancel=actionButton('Otkaži porudžbinu',()=>{if(confirm('Želiš da otkažeš porudžbinu #'+id+'?'))act('cancel')})
      cancel.id='cancelOrder';cancel.style.background='#9c311d'
      after.append(remind,cancel,note)
     }
     const r=$('#remindOrder'),c=$('#cancelOrder')
     r.disabled=manual||busy;r.textContent=manual?'Podsetnik je zabeležen':'Pošalji podsetnik'
     c.disabled=!!seconds||busy
     c.style.opacity=seconds?'.65':'1'
     c.textContent=seconds?'Otkazivanje za '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'Otkaži porudžbinu'
    }
   }else if(!left&&!reminded){
    reminded=true
    show({state:'timeout'},timeoutText)
   }
  }
  function show(data,text){
   const el=current()
   if(el){
    if(el.textContent!==text)el.textContent=text
    el.style.color=data.state==='odbijena'?'#932816':['prihvacena','realizovana'].includes(data.state)?'#205632':''
    if(!waitingNow){
     $('#prontoPending').hidden=true
     $('#okOrder').hidden=false;outcome($('#outcome'),data,token)
    }
    notice.remove()
    return true
   }
   if(data.state==='nova'||document.hidden)return false
   if(notice.dataset.state===data.state)return !notice.isConnected
   notice.dataset.state=data.state
   const ack=document.createElement('button')
   ack.textContent='U redu'
   ack.style.cssText='display:block;background:#254a38;color:white;border:0;border-radius:999px;margin-top:12px;padding:10px 18px;font:inherit;cursor:pointer'
   ack.onclick=()=>{notice.remove();if(data.state!=='timeout'&&data.state!=='prihvacena')finish()}
   notice.replaceChildren('Porudžbina #'+id+' · '+text)
   if(data.state==='timeout')notice.append(actionButton('Otvori porudžbinu',()=>receipt(id,token)))
   else outcome(notice,data,token)
   notice.append(ack)
   ;(buy.open?buy:document.body).append(notice)
   return false
  }
  function moveNotice(){if(notice.isConnected&&notice.parentNode===buy)document.body.append(notice)}
  buy.addEventListener('close',moveNotice)
  function finish(){
   stopped=true;clearInterval(ticker)
   buy.removeEventListener('close',moveNotice)
   clearTimeout(timer)
   watches.delete(token)
   document.removeEventListener('visibilitychange',resume)
   try{localStorage.removeItem(waiting+token)}catch{}
  }
  let working=false
  function resume(){if(!document.hidden&&!working&&!stopped){clearTimeout(timer);poll()}}
  async function poll(){
   working=true
   let delay=5000
   try{
    const data=await request('status',{token})
    if(stopped)return
    if(data.id!==id)return finish()
    received=true
    waitingNow=data.state==='nova'&&data.sent!==-1
    if(waitingNow){
     if(Number.isFinite(data.waitMs))deadline=Math.min(deadline,Date.now()+data.waitMs)
     manual=manual||data.reminded
     remember()
     tick()
    }else clearInterval(ticker)
    const text=data.state==='nova'?(data.sent===1?'Porudžbina je poslata. Čekamo odgovor restorana.':data.sent===-1?'Slanje restoranu nije uspelo. Porudžbina je sačuvana.':'Šaljemo porudžbinu restoranu…'):'Status porudžbine · '+data.label
    const visible=show(data,text)
    if(['odbijena','otkazana','realizovana'].includes(data.state)||data.sent===-1){
     if(visible&&!document.hidden)finish()
     else if(!document.hidden)document.removeEventListener('visibilitychange',resume)
     return
    }
    if(data.state==='prihvacena')delay=20000
   }catch(e){
    if(stopped)return
    if(e.status===404)return finish()
    show({state:'nova'},'Porudžbina je sačuvana. Čeka se osvežavanje statusa.')
    delay=15000
   }finally{working=false}
   if(!document.hidden)timer=setTimeout(poll,delay)
  }
  ticker=setInterval(()=>{if(received||current())tick()},1000)
  if(current()&&deadline>Date.now())tick()
  watches.set(token,()=>{notice.remove();finish()})
  document.addEventListener('visibilitychange',resume)
  poll()
 }
 function receipt(id,token,initial={}){
  let saved={}
  try{saved=JSON.parse(localStorage.getItem(waiting+token))||{}}catch{}
  const at=saved.at??(Date.now()-(180000-(initial.waitMs??180000)))

  watches.get(token)?.()
  openPanel('Porudžbina #'+id,`
   <p id="orderProgress" role="status">Porudžbina je zabeležena. Proveravamo status…</p>
   <section id="prontoPending" style="background:#f8e7c6;border-radius:22px;padding:18px;margin:16px 0" hidden>
    <div id="waitBefore">
     <strong style="font-size:18px;line-height:1.35;color:#732112">Ne zatvaraj ovaj ekran dok restoran ne potvrdi porudžbinu.</strong>
     <p>Ovde ćeš videti odgovor restorana i vreme pripreme.</p>
     <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:700;color:#204737">
      <span>Do podsetnika</span>
      <span id="waitClock" role="timer" aria-live="off" style="font-size:28px;font-variant-numeric:tabular-nums">3:00</span>
     </div>
     <div style="background:#e0ca9f;border-radius:12px;overflow:hidden;height:6px;margin:6px 0 14px"><div id="waitBar" style="height:100%;background:#205642;border-radius:12px"></div></div>
     <p>Ako za <b>3 minuta</b> ne dobiješ odgovor, poslaćemo podsetnik restoranu. Posle 5 minuta možeš da otkažeš porudžbinu.</p>
    </div>
    <div id="waitAfter" role="alert" style="font-weight:700;line-height:1.5;color:#732112" hidden></div>
   </section>
   <div id="outcome"></div><p class="fine">Test bez pripreme hrane i naplate.</p>
   <button id="okOrder" class="pill" hidden>U redu</button>`)
  $('#okOrder').onclick=()=>buy.close()
  $('#orderProgress').dataset.order=String(id)
  try{localStorage.setItem(waiting+token,JSON.stringify({id,at}))}catch{}
  watch(id,token,at)
 }
 try{
  for(const k of Object.keys(localStorage).filter(k=>k.startsWith(waiting))){
   const {id,at}=JSON.parse(localStorage.getItem(k))
   if(Number.isSafeInteger(id)&&Date.now()-at<86400000)watch(id,k.slice(waiting.length),at)
   else localStorage.removeItem(k)
  }
 }catch{}
 const originalBasket=basket
 basket=function(){
  originalBasket()
  try{
   const last=JSON.parse(localStorage.getItem('pronto-receipt-v1'))
   const history=[]
   for(const k of Object.keys(localStorage).filter(k=>k.startsWith('pronto-history-'))){
    const item=JSON.parse(localStorage.getItem(k))
    if(Date.now()-item.time<30*86400000)history.push(item)
    else localStorage.removeItem(k)
   }
   if(last&&!history.some(x=>x.id===last.id))history.push(last)
   for(const item of history.sort((a,b)=>b.id-a.id)){
    if(!Number.isSafeInteger(item?.id)||!item.token)continue
    const b=actionButton('Prati porudžbinu #'+item.id,()=>receipt(item.id,item.token))
    panel.append(b)
   }
  }catch{}
 }
 $('.order').onclick=$('#float').onclick=basket
function directReview(){
 const delivery=draft.method==='Dostava'
 const lines=cart.map(x=>'<article class="reviewItem"><div><h3>'+esc(x.n)+'</h3><small>'+(rowOf(x).length===4?sizes[x.s]+' · ':'')+money(unit(x))+' / kom.</small></div><strong></strong>'+(detailsOf(x)?'<small class="itemNote">'+esc(detailsOf(x))+'</small>':'')+stepper(x.q)+'</article>').join('')
 const pin=delivery?mapLink(draft.pin):''
 const linesForDriver=contactLines()
 const contact=linesForDriver.map(esc).join('<br>')+(pin?'<br><a class="reviewPin" href="'+esc(pin)+'" target="_blank" rel="noopener noreferrer">Otvori lokaciju na Google mapama ↗</a>':'')
 openPanel('Pregled','<button class="back">← Izmeni podatke</button><section class="receipt">'+lines+'<div id="bill" aria-live="polite"></div></section><div class="contact"><b>'+draft.method+'</b><br>'+contact+'</div><p>Test · Restoran prima artikle i iznos na Telegramu. Bez naplate i pripreme hrane. Podrazumevano koristimo izmišljene podatke.</p><label style="display:flex;gap:10px;align-items:flex-start;margin:16px 0"><input type="checkbox" id="shareOrder" style="width:22px;flex:none">Koristi unete podatke za test. Restoran odmah vidi zonu, a ime, telefon, adresu i napomene tek nakon izbora vremena pripreme.</label><button id="submitOrder" class="pill">Pošalji porudžbinu</button><p role="status" id="orderInfo"></p>')
 $('.back').onclick=checkout
 $('#submitOrder').onclick=async()=>{
  const share=$('#shareOrder').checked
  const body=JSON.stringify({testOnly:!share,...(share?{draft}:{}),cart:cart.map(({n,q,s,opts,note})=>({n,q,s,opts,...(share?{note}:{})})),method:draft.method,total:total()+fee()})
  const info=$('#orderInfo')
  const controls=all('#panel button,.close')
  const locked=controls.map(b=>b.disabled)
  controls.forEach(b=>b.disabled=true)
  buy.oncancel=e=>e.preventDefault()
  info.textContent='Slanje…'
  try{
   const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body)))).join('-')
   const storageKey='pronto-order-'+fingerprint
   const token=sessionStorage.getItem(storageKey)||crypto.randomUUID()
   sessionStorage.setItem(storageKey,token)
   const initial=await request('order',{...JSON.parse(body),token})
   const {id}=initial
   if(!Number.isSafeInteger(id))throw Error()
   try{localStorage.setItem('pronto-receipt-v1',JSON.stringify({id,token}));localStorage.setItem('pronto-history-'+id,JSON.stringify({id,token,time:Date.now()}))}catch{}
   sessionStorage.removeItem(storageKey)
   saveItems();cart=[];sync();receipt(id,token,initial)
  }catch(e){
   info.textContent=({401:'Ponovo otvori privatni test.',403:'Otvori važeći link za test.',413:'Skrati napomene ili smanji broj stavki.',409:'Proveri vezu restorana sa Telegramom.',422:'Cene su promenjene. Osveži stranicu.',429:'Sačekaj minut pa pokušaj ponovo.'})[e.status]||'Prijem nije potvrđen. Pokušaj ponovo bez izmene korpe.'
  }
  finally{buy.oncancel=null;controls.forEach((b,i)=>b.disabled=locked[i])}
 }
 function recalculate(){
  sync()
  all('.reviewItem').forEach((el,i)=>{
   const x=cart[i],step=el.querySelector('.step')
   el.querySelector('strong').textContent=money(subtotal(x))
   step.querySelector('b').textContent=x.q
   step.firstChild.disabled=x.q<=1
   step.lastChild.disabled=x.q>=99
   step.setAttribute('role','group')
   step.setAttribute('aria-label',label(x))
   wire(step,x.q,value=>{x.q=value;recalculate()})
  })
  const shipping=fee(),sum=total()
  const status=delivery?(shipping?'Dostava · '+money(shipping):'Besplatna dostava'):'Preuzimanje bez doplate'
  $('#bill').innerHTML='<div class="between">Artikli <b>'+money(sum)+'</b></div><div class="shipping '+(shipping?'paid':'free')+'">'+status+(shipping?'<small>Besplatna za porudžbine preko 2.000 RSD</small>':' · 0 RSD')+'</div><div class="between grand"><b>Ukupno <small>(okvirno)</small></b><strong>'+money(sum+shipping)+'</strong></div>'
 }
 recalculate()
}
review = directReview


 if(cart.length&&new URLSearchParams(location.search).has('korpa'))basket()
})()
