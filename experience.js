const extras={'Šunka':150,'Kulen':290,'Slanina':280,'Jaje':60,'Kačkavalj 100 g':300,'Masline 100 g':300}
function choices(n){return recipes[n]?ingredients(n).slice(0,-1).split(', ').map(s=>'Izostavi · '+s.toLowerCase()).concat(Object.keys(extras)):[]}
function tweaks(n,old){
 if(!recipes[n])return ''
 return '<details class="tweak"><summary>Izostavi sastojke ili dodaj priloge</summary><small>Izmene važe po pici. Za alergene proveri sa kuhinjom. Alergeni u dodacima uključuju jaja i mleko. Kulen je pikantan.</small>'+choices(n).map(s=>'<label><input type="checkbox" value="'+s+'" '+(old?.opts?.includes(s)?'checked':'')+'>'+s+(extras[s]?' + '+money(extras[s]):'')+'</label>').join('')+'</details>'
}
function selected(){return all('.tweak input:checked').map(b=>b.value)}
function extraSum(opts=[]){return opts.reduce((a,v)=>a+(extras[v]||0),0)}
function unit(x){return cost(rowOf(x),x.s)+extraSum(x.opts)}
function detailsOf(x){return [...(x.opts||[]).map(o=>extras[o]?'Dodatak · '+o.toLowerCase():o),x.note].filter(Boolean).join(', ')}
function readItems(key){
 try{return JSON.parse(localStorage.getItem(key)||'[]').filter(x=>x&&products.some(p=>p[0]===x.n&&Number.isInteger(x.s)&&x.s>=0&&x.s<p.length-1)&&Number.isInteger(x.q)&&x.q>0&&x.q<=99&&typeof x.note==='string'&&(!('opts' in x)||Array.isArray(x.opts)&&x.opts.every(o=>choices(x.n).includes(o))))}catch{return []}
}
function saveItems(){try{localStorage.setItem('lastItems',JSON.stringify(cart.map(x=>({...x,note:''}))))}catch{}}
function repeatButton(){return readItems('lastItems').length?'<button class="moreAgain">Poruči ponovo · poslednji nacrt</button>':''}
function wireRepeat(){if($('.moreAgain'))$('.moreAgain').onclick=()=>{cart=readItems('lastItems');basket()}}
const addressFields=['street','building','town','flat','floor','pin']
function mapLink(raw){
 const text=raw.trim()
 const coords=text.match(/^([+-]?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*([+-]?\d{1,3}(?:\.\d+)?)$/)
 if(coords&&Math.abs(+coords[1])<=90&&Math.abs(+coords[2])<=180)
  return 'https://www.google.com/maps/search/?api=1&query='+coords[1]+','+coords[2]
 try{
  const u=new URL(text)
  if(u.protocol!=='https:'||u.username||u.password||u.port)return ''
  const host=u.hostname,path=u.pathname
  if(host==='maps.app.goo.gl'&&/^\/[\w-]+\/?$/.test(path))return u.href
  if(host==='goo.gl'&&/^\/maps\/[\w-]+\/?$/.test(path))return u.href
  if(/^(www\.)?google\.(com|rs)$/.test(host)&&/^\/maps(\/|$)/.test(path)&&(path.length>6||u.search))return u.href
  if(/^maps\.google\.(com|rs)$/.test(host)&&(path.length>1||u.search))return u.href
 }catch{}
 return ''
}
function deliveryForm(){
 return `<fieldset id="address">
 <legend>Adresa za dostavu</legend>
 <div class="addressGrid">
 <label>Ulica<input name="street" required autocomplete="address-line1" maxlength="120" placeholder="Naziv ulice"></label>
 <label>Broj objekta<input name="building" required maxlength="16" placeholder="12A ili bb"></label>
 <label>Mesto<input name="town" required autocomplete="address-level2" maxlength="70" placeholder="Mladenovac"></label>
 <div class="unitFields">
 <label>Stan<input name="flat" maxlength="12" placeholder="Npr. 8"></label>
 <label>Sprat<input name="floor" maxlength="16" placeholder="Npr. 2"></label>
 </div></div>
 <small>Stan i sprat popuni samo ako živiš u zgradi.</small>
 <div class="pinBox">
 <label for="pin"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>Google Maps pin <span>(opciono)</span></label>
 <input id="pin" name="pin" inputmode="url" autocomplete="off" spellcheck="false" maxlength="2048" placeholder="Nalepi link ili koordinate" aria-describedby="pinHint pinError">
 <small id="pinHint">Na mapi zadrži prst na ulazu, izaberi „Deli“, pa kopiraj link.</small>
 <small hidden id="pinError">Unesi Google Maps link ili koordinate, npr. 44.44635, 20.69292.</small>
 <a id="pinPreview" href="https://www.google.com/maps/" target="_blank" rel="noopener noreferrer">Otvori Google mape ↗</a>
 </div>
 <label id="rememberRow"><input type="checkbox" id="remember">Zapamti adresu i pin na ovom uređaju</label>
 <label for="courier">Uputstvo za dostavljača (opciono)</label>
 <textarea id="courier" name="courier" rows="2" maxlength="250" placeholder="Npr. drugi ulaz, iza apoteke"></textarea>
 <label class="callRow"><input type="checkbox" id="callOnArrival">Pozovi me kada stigneš ispred objekta</label>
 </fieldset>
 <label id="pickupNote" hidden>Napomena za preuzimanje (opciono)<input name="extra" maxlength="120" placeholder="Npr. dolazim u 19 h"></label>`
}
function rememberAddress(f){
 let saved=null,legacy=''
 try{
  legacy=localStorage.getItem('prontoStreet')||''
  saved=JSON.parse(localStorage.getItem('prontoAddress')||'null')
 }catch{}
 const fields=f.elements
 for(const key of addressFields){
  if(draft[key]===undefined&&typeof saved?.[key]==='string')fields[key].value=saved[key]
 }
 if(legacy&&!saved&&draft.street===undefined){
  const parts=legacy.trim().match(/^(.+?)\s+(\d+[\w/-]*|bb)(?:,\s*(.+))?$/i)
  fields.street.value=parts?.[1]||legacy
  fields.building.value=parts?.[2]||''
  fields.town.value=parts?.[3]||''
 }
 $('#remember').checked=draft.remember??!!(saved||legacy)
 $('#remember').onchange=e=>{
  draft.remember=e.target.checked
  if(!draft.remember)try{
   localStorage.removeItem('prontoStreet')
   localStorage.removeItem('prontoAddress')
  }catch{}
 }
 $('#callOnArrival').checked=!!draft.call
 $('#callOnArrival').onchange=e=>draft.call=e.target.checked
 const pin=fields.pin,preview=$('#pinPreview')
 function updatePin(){
  const link=mapLink(pin.value),invalid=!!pin.value.trim()&&!link
  $('#pinError').hidden=!invalid
  pin.setAttribute('aria-invalid',String(invalid))
  preview.href=link||'https://www.google.com/maps/'
  preview.textContent=link?'Proveri lokaciju na mapi ↗':'Otvori Google mape ↗'
 }
 pin.addEventListener('input',updatePin)
 updatePin()
}
function saveAddress(f){
 if($('#remember').checked&&draft.method==='Dostava')try{
  localStorage.setItem('prontoAddress',JSON.stringify(Object.fromEntries(addressFields.map(k=>[k,draft[k]]))))
  localStorage.removeItem('prontoStreet')
 }catch{}
}
function contactLines(){
 const lines=[draft.customer,draft.phone]
 if(draft.method==='Preuzimanje')return [...lines,draft.extra?'Napomena · '+draft.extra:''].filter(Boolean)
 lines.push(draft.street+' '+draft.building+', '+draft.town)
 const unit=[draft.flat?'Stan '+draft.flat:'',draft.floor?'Sprat '+draft.floor:''].filter(Boolean)
 if(unit.length)lines.push(unit.join(' · '))
 if(draft.courier)lines.push('Za dostavljača · '+draft.courier)
 if(draft.call)lines.push('Pozovi me kada stigneš ispred objekta.')
 return lines
}
function progressInfo(){
 const left=2001-total()
 return '<div class="progress">'+(left>0?'Još '+money(left)+' do besplatne dostave':'Besplatna dostava ✓')+'<progress max="2001" value="'+total()+'"></progress></div><div class="sides"></div>'
}
function wireSides(){
 menu.Dodaci.filter(r=>!cart.some(x=>x.n===r[0])).forEach(r=>$('.sides').append(button('＋ '+r[0]+' · '+money(r[1]),()=>{cart.push({n:r[0],q:1,s:0,note:''});basket()})))
}
const namedPics={Serbiana:72,Capricciosa:'capricciosa',Vegetariana:'vegetariana','Quattro stagioni':30,Galija:7,Rukola:17,'Slatka pica':15,Cezar:50,Bolognese:55}
function picture(n){
 const id=namedPics[n]
 return id?'<div class="dish"><img loading="lazy" src="'+id+'.webp" alt="'+n+'"></div>':''
}
function visualMenu(){
 const q=$('#tools input'),filter=$('#tools select'),list=$('#list')
 let category='Pice'
 const norm=s=>s.toLowerCase().replaceAll('đ','dj').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 const recommended=n=>slides.some(s=>s[0]===n)
 function draw(){
  all('#tabs button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===category))
  filter.hidden=!!category&&category!=='Pice'
  const rows=category?menu[category]:[...new Set(Object.values(menu).flat())]
  const matches=rows.filter(([n])=>{
   if(!norm(n+' '+(recipes[n]?ingredients(n):'')).includes(norm(q.value.trim())))return false
   if(!filter.selectedIndex)return true
   if(!recipes[n])return false
   return [true,recommended(n),recipes[n].includes('kulen'),['Tuna','Vegetariana'].includes(n),!recipes[n].includes('jaja'),n!=='Tuna',!recipes[n].includes('pečurke')][filter.selectedIndex]
  })
  matches.sort(([a],[b])=>Number(recommended(b))-Number(recommended(a))||Number(!!namedPics[b])-Number(!!namedPics[a]))
  list.replaceChildren(...matches.map(row=>{
   const n=row[0],pizza=row.length===4,b=button('',()=>customize(row))
   if(!namedPics[n])b.className='textOnly'
   b.innerHTML=picture(n)+'<div class="dishBody"><b>'+n+'</b>'+(recommended(n)?'<em>Preporuka</em>':'')+(['Vegetariana','Tuna'].includes(n)?'<em>Posni sir</em>':'')+(pizza?'<p>'+ingredients(n)+'</p>':'')+'<div>'+tags(n)+'</div><strong>'+(pizza?'od ':'')+money(cost(row,0))+' <i>＋ Dodaj u korpu</i></strong></div>'
   return b
  }))
  if(!matches.length)list.textContent='Nema rezultata. Promeni pretragu ili filter.'
 }
 function reset(cat){q.value='';filter.selectedIndex=0;category=cat;draw()}
 for(const cat of Object.keys(menu))$('#tabs').append(button(cat,()=>reset(cat)))
 q.oninput=()=>{category=q.value.trim()?'':'Pice';draw()}
 filter.onchange=()=>{category=q.value.trim()?'':'Pice';draw();if(filter.selectedIndex>=4)$('.warning').open=true}
 $('#reset').onclick=()=>reset('Pice')
 draw()
}
function startScene(){
 function hours(){
  const now=localTime(),day=new Date(now.slice(0,10)+'T12:00Z').getUTCDay(),time=now.slice(-5)
  const open=day!==1&&time>='08:00'&&time<'23:00'
  $('#hours').textContent=open?'Otvoreno do 23 h':day===1||day===0&&time>='23:00'?'Zatvoreno · otvaramo u utorak u 8 h':time<'08:00'?'Otvaramo danas u 8 h':'Otvaramo sutra u 8 h'
  $('#hours').classList.toggle('open',open)
 }
 hours();setInterval(hours,30000)

}
function gallery(){
 const sets={Hrana:[9,12,23,50,17,19,53,7,44,15,55,35,49,70,60,30,6,47,4,22,51,58,69,36,40,56,11,45,18],Enterijer:[26,27],Bašta:[71,21,62,24],Proslave:[25,2,39,13,0,63,67,14]}
 const entries=Object.entries(sets).flatMap(([cat,ids])=>ids.map(id=>[id,cat+' · Pronto']))
 const first=[26,12,71,25,56,9,21,53,2,27,50,63]
 const observer=new IntersectionObserver(items=>items.forEach(e=>{if(e.isIntersecting){observer.unobserve(e.target);if(!reduced)e.target.animate([{opacity:.3,translate:'0 16px'},{opacity:1,translate:'none'}],440)}}))
 function render(cat){
  all('#albums button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===cat))
  photos=cat==='Sve'?[...first.map(id=>entries.find(x=>x[0]===id)),...entries.filter(x=>!first.includes(x[0]))]:entries.filter(x=>sets[cat].includes(x[0]))
  observer.disconnect();$('#grid').replaceChildren()
  function append(){
   const start=$('#grid').children.length
   photos.slice(start,start+12).forEach(([id,alt],i)=>{
    const b=button('',()=>{show(start+i);zoom.showModal();schedule()})
    b.innerHTML='<img loading="lazy" src="'+id+'.webp" alt="'+alt+'">'
    $('#grid').append(b);observer.observe(b)
   })
   $('#expand').hidden=$('#grid').children.length>=photos.length
  }
  append();$('#expand').onclick=append
  $('#clips').hidden=cat!=='Sve'&&cat!=='Bašta'
  all('#clips a').forEach(a=>a.hidden=cat==='Bašta')
 }
 $('#clips').innerHTML='<video muted playsinline loop controls preload="none" poster="71.webp" src="basta.mp4"></video>'+[['DLXUQjNMwsf','Pice za proslavu'],['DCsMAYfsz01','Na putu do tebe']].map(([id,title])=>'<a target="_blank" rel="noopener" href="https://www.instagram.com/reel/'+id+'/"><img loading="lazy" src="'+(id==='DLXUQjNMwsf'?25:16)+'.webp" alt=""><b>▶ '+title+'<small>Instagram ↗</small></b></a>').join('')
 for(const link of all('#clips a')){
  link.onclick=e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey)return
   e.preventDefault()
   const frame=document.createElement('iframe'),dialog=document.createElement('dialog')
   dialog.className='reel'
   const direct=link.cloneNode(false)
   direct.textContent='Pogledaj na Instagramu ↗'
   frame.title=link.querySelector('b').firstChild.textContent
   frame.src=link.href+'embed/'
   frame.allow='fullscreen'
   const close=button('Zatvori ×',()=>dialog.close())
   dialog.append(close,direct,frame);document.body.append(dialog)
   dialog.onclose=()=>{dialog.remove();schedule()}
   dialog.showModal();schedule()
  }
 }
 const v=$('#clips video')
 if(!reduced)new IntersectionObserver(([e])=>{if(e.isIntersecting)v.play().catch(()=>{});else v.pause()},{threshold:.4}).observe(v)
 for(const c of ['Sve',...Object.keys(sets)])$('#albums').append(button(c,()=>render(c)))
 render('Sve')
}
