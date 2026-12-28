const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const slides=[
['Serbiana',72,'Pelat, kačkavalj, pečurke, kulen, slanina, kajmak, susam i feferoni.',111,180,-5,-50],
['Capricciosa','capricciosa','Pelat, kačkavalj, šunka, pečurke, masline i susam.',115,117,-7.8,-8.4],
['Vegetariana','vegetariana','Pelat, posni kačkavalj, pečurke, paprika, paradajz, praziluk, susam, origano i masline.',115,117,-7.8,-8.4]]
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let index=0,paused=reduced,timer,lock=0,visible=true
const stage=$('.stage')
$('.seal').style.clipPath='polygon('+Array.from({length:48},(_,i)=>{let a=i*Math.PI/24,r=i%2?46:50;return (50+r*Math.cos(a))+'% '+(50+r*Math.sin(a))+'%'}).join(',')+')'
slides.forEach(s=>new Image().src=s[1]+'.webp')
function schedule(delay=5000){
 clearTimeout(timer)
 const state=paused||!visible||document.hidden||$('dialog[open]')?'paused':'running'
 if(state==='running')timer=setTimeout(()=>move(1,false),delay)
 $('.mast').style.setProperty('--scene-state',state)

 stage.setAttribute('aria-label',(paused?'Nastavi':'Pauziraj')+' automatsku smenu pica. Promeni picu prevlačenjem, točkićem ili strelicama.')
}
function paintPizza(img,[name,id,,w,h,x,y]){
 img.src=id+'.webp'
 img.alt=name
 img.style.cssText='width:'+w+'%;height:'+h+'%;left:'+x+'%;top:'+y+'%'
}
for(const [selector,delta] of [['.previous',-1],['.next',1]]){
 $(selector).onclick=()=>move(delta)
}
// Each pizza keeps its image as it travels through the three positions.
const discs=slides.map(item=>{
 const disc=document.createElement('div'),crop=document.createElement('div'),img=new Image()
 disc.className='pizzaDisc'
 img.draggable=false
 paintPizza(img,item)
 crop.append(img);disc.append(crop);$('.showcase').prepend(disc)
 return disc
})
let phase=0,target=0,frame
function positionPizzas(value){
 const narrow=innerWidth<=760
 const front=[0,0,1],left=narrow?[-54.5,-30.5,.45]:[-49.5,-27.5,.45],
 right=narrow?[54.5,-15.5,.45]:[50.5,-13.5,.45]
 const stops=[front,left,right,front]
 const bends=[[-48,15,.83],[0,-46,.22],[49,10,.83]]
 discs.forEach((disc,i)=>{
  const progress=((value-i)%3+3)%3,part=Math.floor(progress),t=progress-part,u=1-t
  const [x,y,scale]=stops[part].map((start,k)=>u*u*start+2*u*t*bends[part][k]+t*t*stops[part+1][k])
  disc.style.transform='translate('+x+'%,'+y+'%) scale('+scale+')'
  disc.style.zIndex=Math.round(scale*100)
  disc.style.opacity=Math.min(1,.39+scale*.65)
 })
}
function orbitPizzas(dir,arrive){
 cancelAnimationFrame(frame)
 target+=dir
 $('.choose').disabled=!!dir
 all('.portion button').forEach(b=>b.disabled=!!dir)
 const start=phase,begin=performance.now()
 function tick(now){
  const t=Math.max(0,Math.min(1,(now-begin)/1200))
  phase=t===1?target:start+(target-start)*t*t*(3-2*t)
  positionPizzas(phase)
  if(t<1)frame=requestAnimationFrame(tick)
  else arrive()
 }
 if(!dir||reduced){phase=target;positionPizzas(target);arrive()}
 else frame=requestAnimationFrame(tick)
}
addEventListener('resize',()=>positionPizzas(phase))
const tastingNotes={
 Serbiana:'Kremasti kajmak ublažava ljutinu kulena i feferona.',
 Capricciosa:'Klasična kombinacija šunke i pečuraka, sa maslinama i hrskavim susamom.',
 Vegetariana:'Paprika, paradajz i praziluk daju svežinu ovoj pici sa posnim kačkavaljem.'
}
let featuredSize=1
function choosePortion(next){
 featuredSize=next
 const row=menu.Pice.find(p=>p[0]===slides[index][0])
 all('.portion button').forEach((el,i)=>{
  el.setAttribute('aria-pressed',String(i===next))
  el.querySelector('strong').textContent=money(cost(row,i))
 })
}
function buildDetails(){
 sizes.forEach((size,i)=>{
  const b=document.createElement('button')
  b.type='button'
  b.innerHTML=size+'<strong></strong>'
  b.onclick=()=>{paused=true;schedule();choosePortion(i)}
  $('.portion').append(b)
 })
 const container=$('.pizzaDetails')
 for(const [name,,description] of slides){
  const panel=document.createElement('div')
  panel.innerHTML='<h1 class="pizzaName"></h1><p></p><p class="taste"></p><div class="pizzaTags">'+tags(name)+'</div>'
  panel.children[0].textContent=name
  panel.children[1].textContent=description
  panel.children[2].textContent=tastingNotes[name]
  container.append(panel)
 }
}
function showDetails(){
 const panels=$('.pizzaDetails').children
 const old=$('.pizzaDetails .current')
 if(old===panels[index])return
 if(old){
  old.classList.remove('current')
  for(const el of old.children)el.removeAttribute('id')
 }
 const current=panels[index]
 current.classList.add('current')
 choosePortion(1)
 ;['pizzaTitle','description','taste','heroTags'].forEach((id,i)=>current.children[i].id=id)
 for(const [selector,delta] of [['.previous',-1],['.next',1]]){
  const item=slides[(index+delta+slides.length)%slides.length]
  $(selector).setAttribute('aria-label','Prikaži picu '+item[0])
 }
 if(old&&!reduced)current.animate([{opacity:.4},{opacity:1}],{duration:180})
}
function move(dir,manual=true){
 clearTimeout(timer)
 orbitPizzas(dir,()=>{
  index=((target%slides.length)+slides.length)%slides.length
  showDetails()
  $('.choose').disabled=false
  all('.portion button').forEach(b=>b.disabled=false)
  schedule(manual?10000:5000)
 })
}

new IntersectionObserver(([e])=>{visible=e.isIntersecting;schedule()}).observe(stage)
document.onvisibilitychange=()=>schedule()

function toggleRotation(){paused=!paused;schedule()}
stage.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();toggleRotation()}}
stage.addEventListener('wheel',e=>{
 if(e.ctrlKey)return
 let d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
 if(!d)return
 if(e.deltaY>0&&index===slides.length-1&&Date.now()>lock&&Math.abs(e.deltaY)>Math.abs(e.deltaX))return
 e.preventDefault();if(Date.now()<lock)return
 lock=Date.now()+650;move(Math.sign(d))
},{passive:false})
function swipe(el,fn){let start;el.onpointerdown=e=>{start=e.clientX;el.setPointerCapture(e.pointerId)};el.onpointerup=e=>{if(Math.abs(start-e.clientX)>35)fn(Math.sign(start-e.clientX));else if(el===stage&&Math.abs(start-e.clientX)<8)toggleRotation();start=null};el.onpointercancel=()=>start=null}
swipe(stage,move)
function nav(open){$('nav').classList.toggle('open',open);$('.mobile').setAttribute('aria-expanded',open);$('.mobile').textContent=open?'×':'☰'}
document.addEventListener('click',e=>{if($('nav.open')&&!e.target.closest('header'))nav(false)})
$('.brand').onclick=()=>nav(false)
$('.mobile').onclick=()=>nav(!$('nav.open'));$('nav').onclick=()=>nav(false)
function button(name,fn){let b=document.createElement('button');b.textContent=name;b.onclick=fn;return b}
const buy=$('#buy'),zoom=$('#zoom')
let photos=[]
let photo=0
function show(i){photo=(i+photos.length)%photos.length;let [id,alt]=photos[photo];$('#zoom img').src=id+'.webp';$('#zoom img').alt=alt;$('#zoom span').textContent=(photo+1)+' / '+photos.length}

$('#zoom div button').onclick=()=>show(photo-1);$('#zoom div button:last-child').onclick=()=>show(photo+1);swipe($('#zoom img'),d=>show(photo+d))
document.onkeydown=e=>{if(e.key==='Escape')nav(false);if($('.reel')||buy.open||e.target.matches('input,select'))return;let d=({ArrowLeft:-1,ArrowRight:1})[e.key];if(d){if(zoom.open)show(photo+d);else if(visible)move(d)}}

const recipes={
Margarita:'origano, susam',
Funghi:'pečurke, susam, origano, masline',
Vezuvio:'šunka, origano, susam',
Capricciosa:'šunka, pečurke, masline, susam',
Tuna:'tunjevina, pečurke, origano, susam, masline',
Vegetariana:'pečurke, paprika, paradajz, praziluk, susam, origano, masline',
'Quattro stagioni':'suvi vrat, pečurke, pavlaka, jaja, susam, masline',
Alfi:'pečurke, kulen, susam, origano, pečenica, feta sir, masline',
Specijal:'suvi vrat, čajna, pečurke, susam, masline',
Serbiana:'pečurke, kulen, slanina, kajmak, susam, feferoni',
Carbonare:'pečurke, šunka, neutralna pavlaka, slanina, susam, masline',
Galija:'šunka, pečurke, jaja, masline, susam',
Šumadinka:'pečurke, pršuta, slanina, kajmak, origano, masline, susam',
Rukola:'susam, pečurke, pršuta, rukola, masline',
'Quattro Formaggi':'gorgonzola, čedar, parmezan, masline, origano, susam',
Chicken:'susam, pečurke, piletina, ajsberg salata, masline',
'Satelit (preklopljena)':'pečurke, pečenica, šunka, suvi vrat, čajna, kulen, slanina, kajmak, origano, korice punjene kačkavaljem, pavlaka, masline, susam'
}
function ingredients(n){return recipes[n]?'Pelat, '+(['Tuna','Vegetariana'].includes(n)?'posni ':'')+'kačkavalj, '+recipes[n]+'.':'Sastav nije naveden u jelovniku. Proveri sa picerijom.'}
function tags(n){
 let r=recipes[n]
 if(!r)return '<span class="alert">Proveri alergene sa picerijom</span>'
 let allergens=['pšenica (gluten)','susam',...(['Tuna','Vegetariana'].includes(n)?['proveri sastav posnog sira']:['mleko'])]
 if(r.includes('jaja'))allergens.push('jaja')
 if(n==='Tuna')allergens.push('riba')
 return (r.includes('kulen')?'<span class="heat">'+(n==='Serbiana'?'🌶 Ljuto · feferoni i kulen':'🌶 Pikantno · kulen')+'</span>':'')+'<span class="alert">Mogući alergeni · '+allergens.join(', ')+'</span>'
}
const sizes=['Mala','Srednja','Velika'],panel=$('#panel'),money=v=>v.toLocaleString('de-DE')+' RSD'
menu.Dodaci=[['Pomfrit 150 g',280],['Domaća lepinja',80],['Kajmak 100 g',400]]
const products=Object.values(menu).flat(),cost=(row,i)=>Number(String(row[i+1]).replace('.',''))
let cart=[],draft={method:'Dostava'},lastFocus
cart=readItems('pronto-v2')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function rowOf(x){return products.find(p=>p[0]===x.n)}
function subtotal(x){return unit(x)*x.q}
function total(){return cart.reduce((a,x)=>a+subtotal(x),0)}
function sync(){
 try{localStorage.setItem('pronto-v2',JSON.stringify(cart))}catch{}
 let count=cart.reduce((a,x)=>a+x.q,0)
 $('.count').textContent=count;$('#float').hidden=!count;$('#float').textContent='Korpa ('+count+')  ·  '+money(total())
}
function openPanel(title,body){
 nav(false);panel.innerHTML='<div class="label">Pronto • Mladenovac</div><h2 tabindex="-1" id="panelTitle">'+title+'</h2>'+body
 if(!buy.open)buy.showModal()
 buy.scrollTop=0;$('#panelTitle').focus({preventScroll:true});schedule()
}
function stepper(q){return '<div class="step"><button aria-label="Smanji količinu" '+(q===1?'disabled':'')+'>−</button><b>'+q+'</b><button aria-label="Povećaj količinu" '+(q===99?'disabled':'')+'>+</button></div>'}
function wire(el,q,update){el.firstChild.onclick=()=>update(q-1);el.lastChild.onclick=()=>update(q+1)}
function customize(row,edit=-1,initialSize=1){
 const n=row[0],pizza=row.length===4,old=cart[edit]
 let size=old?.s??(pizza?initialSize:0),qty=old?.q||1
 openPanel(n,picture(n)+(pizza?'<p>'+ingredients(n)+'</p>':'')+tags(n)+'<p class="fine">Ako imaš alergiju, pre poručivanja proveri sastav i moguće tragove alergena sa picerijom na <a href="tel:+38169697930">069 697 930</a>.</p>'+
 (pizza?'<b>Veličina</b><div id="sizes">'+sizes.map((s,i)=>'<button>'+s+'<small>'+money(cost(row,i))+'</small></button>').join('')+'</div>':'')+
 tweaks(n,old)+ '<div class="between"><b>Količina</b><div id="qty"></div></div><label>Napomena za kuhinju<input maxlength="110" id="note" placeholder="Npr. bez maslina" value="'+esc(old?.note)+'"></label><button class="pill" id="add"></button>')
 function refresh(){
 all('#sizes button').forEach((b,i)=>{b.setAttribute('aria-pressed',size===i);b.onclick=()=>{size=i;refresh()}})
 $('#qty').innerHTML=stepper(qty);wire($('#qty .step'),qty,v=>{qty=v;refresh()})
 $('#add').textContent=(old?'Sačuvaj':'Dodaj u korpu')+' · '+money((cost(row,size)+extraSum(selected()))*qty)
 }
 all('.tweak input').forEach(b=>b.onchange=refresh);refresh()
 $('#add').onclick=()=>{
 const x={n,opts:selected(),s:size,q:qty,note:$('#note').value.trim()}
 const match=cart.find(y=>y.n===n&&JSON.stringify(y.opts||[])===JSON.stringify(x.opts)&&y.s===size&&y.note===x.note&&y!==old&&y.q+qty<=99)
 if(old)cart.splice(edit,1)
 if(match)match.q+=qty;else cart.splice(old?edit:cart.length,0,x)
 basket();if(!reduced)$('#panel article').animate([{opacity:.4,translate:'0 10px'},{opacity:1,translate:'none'}],300)
 }
}
function label(x){return (x.n==='Palačinke (2 kom.)'?'Pohovane palačinke (2 kom.)':x.n)+(rowOf(x).length===4?' · '+sizes[x.s].toLowerCase():'')}

function basket(){
 sync()
 if(!cart.length){openPanel('Tvoja korpa','<p>Korpa je prazna. Izaberi nešto iz naše kuhinje.</p><button class="pill more">Otvori jelovnik</button>'+repeatButton());wireRepeat()}
 else{
 openPanel('Tvoja korpa',cart.map(x=>'<article>'+picture(x.n)+'<div class="between"><b>'+label(x)+'</b><b>'+money(subtotal(x))+'</b></div>'+(detailsOf(x)?'<p>'+esc(detailsOf(x))+'</p>':'')+'<div class="between">'+stepper(x.q)+'<button class="edit">Izmeni</button><button class="remove">Ukloni</button></div></article>').join('')+
 progressInfo()+ '<button class="more">＋ Dodaj još iz jelovnika</button><div class="between"><b>Artikli</b><b>'+money(total())+'</b></div><p class="fine">Dostava 200 RSD, besplatna preko 2.000 RSD. Preuzimanje je bez doplate. Cene su okvirne.</p><button class="pill" id="checkout">Nastavi na podatke →</button>')
 all('#panel article').forEach((a,i)=>{
 wire(a.querySelector('.step'),cart[i].q,v=>{let top=buy.scrollTop;cart[i].q=v;basket();buy.scrollTop=top})
 a.querySelector('.remove').onclick=()=>{cart.splice(i,1);basket()}
 a.querySelector('.edit').onclick=()=>customize(rowOf(cart[i]),i)
 })
 $('#checkout').onclick=checkout;wireSides()
 }
 $('.more').onclick=()=>{buy.close();location.hash='meni';$('#meni').scrollIntoView()}
}
function checkout(){
 openPanel('Podaci za porudžbinu','<button class="back">← Nazad u korpu</button><form><div class="method"><button type="button">Dostava</button><button type="button">Preuzimanje</button></div>'+
 '<label>Ime<input name="customer" autocomplete="name" required maxlength="60" pattern=".*\\S.*"></label><label>Telefon<input type="tel" name="phone" autocomplete="tel" required maxlength="22" placeholder="06x xxx xxxx"></label>'+deliveryForm()+'<div id="totals"></div><p class="fine">Pregledaj porudžbinu pre slanja. Picerija potvrđuje prijem, cenu i vreme.</p><button class="pill">Pregledaj porudžbinu →</button></form><button class=returnCart>Nazad u korpu</button>')
 $('.back').onclick=basket
 document.querySelector('.returnCart').onclick=basket
 const f=document.querySelector('form'),phone=f.elements.phone
 for(let input of all('form input[name],form textarea[name]')){input.value=draft[input.name]||'';input.oninput=()=>{input.setCustomValidity('');draft[input.name]=input.value}}
 rememberAddress(f)
 function method(m){
 draft.method=m;let delivery=m==='Dostava'
 $('#address').hidden=$('#address').disabled=!delivery
 $('#pickupNote').hidden=f.elements.extra.disabled=delivery
 all('.method button').forEach(b=>{b.setAttribute('aria-pressed',m===b.textContent);b.onclick=()=>method(b.textContent)})
 $('#totals').innerHTML='<div class="between">Artikli <b>'+money(total())+'</b></div><div class="between">'+m+'<b>'+money(fee())+'</b></div><div class="between"><b>Ukupno (okvirno)</b><b>'+money(total()+fee())+'</b></div>'
 }
 method(draft.method)
 f.onsubmit=e=>{
 e.preventDefault()
 for(const [key,value] of new FormData(f))draft[key]=value.trim()
 if(draft.method==='Dostava'){
  for(const key of ['street','building','town']){
   const field=f.elements[key]
   if(!draft[key]){field.setCustomValidity('Popuni ovo polje.');field.reportValidity();return}
  }
  if(draft.pin&&!mapLink(draft.pin)){
   f.elements.pin.setCustomValidity($('#pinError').textContent)
   f.elements.pin.reportValidity()
   return
  }
 }
 if(!/^\+?[0-9]{7,15}$/.test(phone.value.replace(/[\s()-]/g,''))){phone.setCustomValidity('Unesi ispravan broj telefona.');phone.reportValidity();return}
 saveAddress(f);review()
 }
}
function fee(){return draft.method==='Dostava'&&total()<=2000?200:0}
function review(){
 const delivery=draft.method==='Dostava'
 const lines=cart.map(x=>'<article class="reviewItem"><div><h3>'+esc(x.n)+'</h3><small>'+(rowOf(x).length===4?sizes[x.s]+' · ':'')+money(unit(x))+' / kom.</small></div><strong></strong>'+(detailsOf(x)?'<small class="itemNote">'+esc(detailsOf(x))+'</small>':'')+stepper(x.q)+'</article>').join('')
 const pin=delivery?mapLink(draft.pin):''
 const linesForDriver=contactLines()
 const contact=linesForDriver.map(esc).join('<br>')+(pin?'<br><a class="reviewPin" href="'+esc(pin)+'" target="_blank" rel="noopener noreferrer">Otvori lokaciju na Google mapama ↗</a>':'')
 openPanel('Pregled','<button class="back">← Izmeni podatke</button><section class="receipt">'+lines+'<div id="bill" aria-live="polite"></div></section><div class="contact"><b>'+draft.method+'</b><br>'+contact+'</div><p>Porudžbina još nije poslata. Pošalji poruku u odabranoj aplikaciji i sačekaj potvrdu picerije.</p><a class="pill" id="wa" target="_blank" rel="noopener noreferrer">Otvori WhatsApp ↗</a><div class="between"><a id="sms">Pošalji SMS</a><button id="copy">Kopiraj porudžbinu</button></div><p class="fine">Ako broj nije dostupan na WhatsApp-u, koristi SMS. Slanje SMS-a se može naplaćivati.</p>')
 $('.back').onclick=checkout
 let message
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
  message=['Pronto • '+draft.method,...cart.map(x=>x.q+' × '+label(x)+(detailsOf(x)?' ('+detailsOf(x)+')':'')+' — '+money(subtotal(x))),draft.method+' — '+money(fee()),'Okvirno ukupno '+money(total()+fee()),'',...linesForDriver,pin?'Google Maps · '+pin:'','Molim vas da potvrdite cenu i vreme.'].filter(Boolean).join('\n')
  $('#wa').href='https://wa.me/38169697930?text='+encodeURIComponent(message)
  $('#sms').href='sms:+38169697930'+(/iPhone|iPad/i.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(message)
  $('#copy').textContent='Kopiraj porudžbinu'
  $('#manualCopy')?.remove()
 }
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(message);$('#copy').textContent='Kopirano ✓'}catch{
  const field=$('#manualCopy')||document.createElement('textarea')
  field.id='manualCopy';field.readOnly=true;field.value=message;field.setAttribute('aria-label','Tekst porudžbine');panel.append(field);field.select()
 }}
 all('#wa,#sms,#copy').forEach(el=>el.addEventListener('click',saveItems));recalculate()
}
function initShop(){
 menu.Dezerti=menu.Dezerti.slice(0,3).concat([menu.Pice.find(r=>r[0]==='Slatka pica')])
 visualMenu();gallery();startScene()







 $('.choose').onclick=()=>customize(menu.Pice.find(p=>p[0]===slides[index][0]),-1,featuredSize)
 $('.order').onclick=$('#float').onclick=basket
 for(let d of [buy,zoom]){d.querySelector('.close').onclick=()=>d.close();d.onclose=()=>schedule(10000);d.onclick=e=>{if(e.target===d&&!d.matches(':hover'))d.close()}}
 sync()
}
initShop();buildDetails();move(0,false);


function localTime(){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Belgrade',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]))
 return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute
}
function reservation(){
 openPanel('Proslava',`<form id="partyForm">
 <p>Upit za rezervaciju stolova</p>
 <div class="pair"><div class="dateBox"><label for="dayField">Datum</label><div class="dateRow"><input id="dayField" type="text" name="day" inputmode="numeric" placeholder="dd.mm.gggg." maxlength="11" required autocomplete="off"><button type="button" id="calendarBtn" aria-label="Izaberi datum" aria-expanded="false" aria-controls="calendar"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/></svg></button></div></div>
 <label>Vreme<input type="time" name="time" min="08:00" max="22:59" required></label></div>
 <div id="calendar" hidden></div><small>Utorak – nedelja, 08–23 h</small>
 <div class="pair"><label>Broj gostiju<input type="number" name="guests" min="1" step="1" required placeholder="Npr. 12"></label>
 <label>Povod<select name="occasion"><option>Rođendan</option><option>Porodična proslava</option><option>Poslovna proslava</option><option>Okupljanje</option><option>Drugo</option></select></label></div>
 <div class="pair"><label>Prostor<select name="venue"><option>Svejedno</option><option>Sala</option><option>Bašta</option></select></label><label>Želja za meni<select name="group"><option>Po dogovoru</option><option>Pice za društvo</option><option>Roštilj i salate</option><option>Posni meni</option></select></label></div>
 <label>Ime i prezime<input required name="person" autocomplete="name" maxlength="80"></label>
 <label>Telefon<input type="tel" required name="phone" autocomplete="tel" maxlength="22" placeholder="06x xxx xxxx"></label>
 <label>Napomena (opciono)<textarea name="notes" rows="2" maxlength="350" placeholder="Npr. spojeni stolovi ili mesto u bašti"></textarea></label>
 <p class="fine">Rezervacija važi tek kada je picerija potvrdi.</p>
 <button class="pill">Pregledaj upit →</button></form>
 <section id="partyReview" hidden><button class="back">← Izmeni upit</button><pre></pre>
 <p>Upit još nije poslat. Pošalji poruku u odabranoj aplikaciji i sačekaj potvrdu termina.</p>
 <a class="pill" target="_blank" rel="noopener noreferrer">Otvori WhatsApp ↗</a>
 <div class="between"><a class="textMsg">Pošalji SMS</a><button class="copyMsg">Kopiraj upit</button></div></section>`)
 const f=$('#partyForm'),r=$('#partyReview'),fields=f.elements
 installCalendar(fields.day)
 const fail=(field,msg)=>{field.setCustomValidity(msg);field.reportValidity()}
 f.oninput=()=>{for(const x of fields)x.setCustomValidity('')}
 f.onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(f))
  const parts=data.day.match(/^(\d{1,2})[.](\d{1,2})[.](\d{4})[.]?$/)
  if(!parts)return fail(fields.day,'Unesi datum u obliku dd.mm.gggg.')
  data.day=[parts[3],parts[2].padStart(2,'0'),parts[1].padStart(2,'0')].join('-')
  const day=new Date(data.day+'T12:00:00Z')
  if(!Number.isFinite(day.valueOf())||day.toISOString().slice(0,10)!==data.day)return fail(fields.day,'Proveri dan i mesec.')
  if(data.day+'T'+data.time<=localTime())return fail(fields.day,'Odaberi budući termin.')
  if(day.getUTCDay()===1)return fail(fields.day,'Ponedeljkom ne radimo. Izaberi drugi datum.')
  if(!data.person.trim())return fail(fields.person,'Unesi svoje ime.')
  if(!/^\+?[0-9]{7,15}$/.test(data.phone.replace(/[\s()-]/g,'')))return fail(fields.phone,'Unesi ispravan broj telefona.')
  const msg=['Upit za rezervaciju stolova u Prontu',data.occasion,'Datum i vreme: '+data.day.split('-').reverse().join('.')+'. u '+data.time,'Broj gostiju: '+data.guests,'Željeni prostor: '+data.venue,'Predlog menija: '+data.group,data.person.trim(),data.phone,data.notes.trim(),'Da li imate slobodne stolove za ovaj termin?'].filter(Boolean).join('\n')
  r.querySelector('pre').textContent=msg
  r.querySelector('a.pill').href='https://wa.me/38169697930?text='+encodeURIComponent(msg)
  r.querySelector('.textMsg').href='sms:+38169697930'+(/iPhone|iPad/i.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(msg)
  const copy=r.querySelector('.copyMsg')
  copy.textContent='Kopiraj upit'
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(msg);copy.textContent='Kopirano ✓'}catch{getSelection().selectAllChildren(r.querySelector('pre'));copy.textContent='Kopiraj označeni tekst'}}
  f.hidden=true;r.hidden=false;buy.scrollTop=0;r.querySelector('.back').focus()
 }
 r.querySelector('.back').onclick=()=>{r.hidden=true;f.hidden=false;fields.day.focus();buy.scrollTop=0}
}
all('.reserve').forEach(b=>b.onclick=reservation)
function installCalendar(input){
 const box=$('#calendar'),toggle=$('#calendarBtn'),today=localTime().slice(0,10)
 const months='Januar Februar Mart April Maj Jun Jul Avgust Septembar Oktobar Novembar Decembar'.split(' ')
 let cursor=new Date(today.slice(0,7)+'-01T12:00:00Z')
 const display=iso=>iso.split('-').reverse().join('.')+'.'
 function visible(v){box.hidden=!v;toggle.setAttribute('aria-expanded',v)}
 function draw(){
  const y=cursor.getUTCFullYear(),m=cursor.getUTCMonth()
  box.innerHTML='<div class="calHead"><button type="button" aria-label="Prethodni mesec">‹</button><b aria-live="polite">'+months[m]+' '+y+'</b><button type="button" aria-label="Sledeći mesec">›</button></div><div class="days"></div>'
  const [prev,next]=box.querySelectorAll('button')
  prev.disabled=cursor.toISOString().slice(0,7)<=today.slice(0,7)
  for(const [b,delta] of [[prev,-1],[next,1]])b.onclick=()=>{cursor.setUTCMonth(m+delta);draw();box.querySelectorAll('button')[delta===1?1:0].focus({preventScroll:true})}
  const grid=box.querySelector('.days')
  grid.innerHTML='Pon Uto Sre Čet Pet Sub Ned'.split(' ').map(x=>'<span>'+x+'</span>').join('')
  for(let i=1;i<=new Date(Date.UTC(y,m+1,0)).getUTCDate();i++){
   const date=new Date(Date.UTC(y,m,i)),iso=date.toISOString().slice(0,10)
   const b=button(i,()=>{input.value=display(iso);input.setCustomValidity('');visible(false);toggle.focus({preventScroll:true})})
   b.type='button';b.disabled=iso<today||date.getUTCDay()===1
   b.setAttribute('aria-label',display(iso));b.setAttribute('aria-pressed',input.value===display(iso))
   if(i===1)b.style.gridColumn=(date.getUTCDay()+6)%7+1
   grid.append(b)
  }
 }
 toggle.onclick=()=>{if(box.hidden){draw();visible(true)}else visible(false)}
 input.addEventListener('input',()=>{
  visible(false)
  if(/^\d{8}$/.test(input.value))input.value=input.value.replace(/^(\d{2})(\d{2})(\d{4})$/,'$1.$2.$3.')
 })
 input.onfocus=()=>visible(false)
 box.closest('form').addEventListener('focusin',e=>{if(!box.contains(e.target)&&!toggle.contains(e.target))visible(false)})
}
// Keep validation messages independent of the browser language.
document.addEventListener('invalid',e=>{
 const el=e.target,v=el.validity
 if(!v||v.customError)return
 el.setCustomValidity(v.valueMissing?'Popuni ovo polje.':el.name==='time'?'Izaberi vreme između 08 i 23 h.':el.name==='guests'?'Unesi ceo broj gostiju veći od nule.':'Proveri uneti podatak.')
},true)
document.addEventListener('input',e=>e.target.setCustomValidity?.(''),true)

