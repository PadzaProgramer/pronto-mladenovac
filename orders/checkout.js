function directReview(){
 const delivery=draft.method==='Dostava'
 const lines=cart.map(x=>'<article class="reviewItem"><div><h3>'+esc(x.n)+'</h3><small>'+(rowOf(x).length===4?sizes[x.s]+' · ':'')+money(unit(x))+' / kom.</small></div><strong></strong>'+(detailsOf(x)?'<small class="itemNote">'+esc(detailsOf(x))+'</small>':'')+stepper(x.q)+'</article>').join('')
 const pin=delivery?mapLink(draft.pin):''
 const linesForDriver=contactLines()
 const contact=linesForDriver.map(esc).join('<br>')+(pin?'<br><a class="reviewPin" href="'+esc(pin)+'" target="_blank" rel="noopener noreferrer">Otvori lokaciju na Google mapama ↗</a>':'')
 openPanel('Pregled','<button class="back">← Izmeni podatke</button><section class="receipt">'+lines+'<div id="bill" aria-live="polite"></div></section><div class="contact"><b>'+draft.method+'</b><br>'+contact+'</div><p>Pošalji porudžbinu direktno piceriji. Sačekaj telefonsku potvrdu cene i vremena.</p><button id="submitOrder" class="pill">Pošalji porudžbinu</button><p role="status" id="orderInfo"></p>')
 $('.back').onclick=checkout
 $('#submitOrder').onclick=async()=>{
  const body=JSON.stringify({cart,draft,total:total()+fee()})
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
   const r=await fetch('/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...JSON.parse(body),token}),signal:AbortSignal.timeout(12000)})
   if(!r.ok){if([400,422].includes(r.status)){info.textContent='Proveri podatke i cene u korpi.';return}throw Error()}
   const {id}=await r.json()
   if(!Number.isSafeInteger(id))throw Error()
   sessionStorage.removeItem(storageKey)
   saveItems();cart=[];sync()
   openPanel('Porudžbina #'+id,'<p>Porudžbina je zabeležena. Sačekaj da te picerija pozove i potvrdi cenu i vreme.</p><button class="pill" id="okOrder">U redu</button>')
   $('#okOrder').onclick=()=>buy.close()
  }catch{info.textContent='Prijem nije potvrđen. Pokušaj ponovo bez izmene korpe ili pozovi piceriju da proveriš prijem.'}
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

// The local pilot must not open real external ordering or telephone links.
if(location.hostname==='127.0.0.1'){
 document.addEventListener('click',e=>{
  const a=e.target.closest('a')
  if(a&&/^(tel:|sms:|https:\/\/wa\.me\/)/i.test(a.href)){
   e.preventDefault();e.stopImmediatePropagation()
   alert('Test koristi samo korpu i Telegram.')
  }
 },true)
}
