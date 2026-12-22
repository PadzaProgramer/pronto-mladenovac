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
function rememberAddress(f){
 let addr=''
 try{addr=localStorage.getItem('prontoStreet')||''}catch{}
 $('#address').insertAdjacentHTML('afterend','<label id="rememberRow"><input type="checkbox" id="remember"> Zapamti adresu na ovom uređaju</label>')
 $('#remember').checked=draft.remember??!!addr
 if(draft.street===undefined)f.elements.street.value=addr
 $('#remember').onchange=e=>{draft.remember=e.target.checked;if(!draft.remember)try{localStorage.removeItem('prontoStreet')}catch{}}
}
function saveAddress(f){if($('#remember').checked&&draft.method==='Dostava')try{localStorage.setItem('prontoStreet',f.elements.street.value)}catch{}}
function progressInfo(){
 const left=2001-total()
 return '<div class="progress">'+(left>0?'Još '+money(left)+' do besplatne dostave':'Besplatna dostava ✓')+'<progress max="2001" value="'+total()+'"></progress></div><div class="sides"></div>'
}
function wireSides(){
 menu.Dodaci.filter(r=>!cart.some(x=>x.n===r[0])).forEach(r=>$('.sides').append(button('＋ '+r[0]+' · '+money(r[1]),()=>{cart.push({n:r[0],q:1,s:0,note:''});basket()})))
}
const namedPics={Serbiana:72,Capricciosa:'capricciosa',Vegetariana:'vegetariana','Quattro stagioni':30,Galija:7,Rukola:17,'Šumadinka':46,'Slatka pica':15,Cezar:50,Bolognese:55}
const samplePics={Pice:[16,25,3,39],Doručak:[37],Paste:[35,23,58],Roštilj:[19,44,67],Piletina:[49],Salate:[50],Dezerti:[60,53,53],Pohovano:[0],Dodaci:[12,0]}
function picture(n){
 const cat=Object.keys(menu).find(c=>menu[c].some(r=>r[0]===n)),samples=samplePics[cat]
 const id=namedPics[n]??samples[menu[cat].findIndex(r=>r[0]===n)%samples.length]
 return '<div class="dish"><img loading="lazy" src="'+id+'.webp" alt="'+(namedPics[n]?n:'Primer iz ponude')+'">'+(namedPics[n]?'':'<small>Primer iz ponude</small>')+'</div>'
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
  if(category==='Pice')matches.sort(([a],[b])=>Number(recommended(b))-Number(recommended(a))||Number(!!namedPics[b])-Number(!!namedPics[a]))
  list.replaceChildren(...matches.map(row=>{
   const n=row[0],pizza=row.length===4,b=button('',()=>customize(row))
   if(!namedPics[n])b.className='example'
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
function filmState(active){
 const v=$('.film video')
 if(active&&!reduced)v.play().catch(()=>{})
 else v.pause()
 $('.film').style.animationPlayState=active?'running':'paused'
}
function startScene(){
 function hours(){
  const now=localTime(),day=new Date(now.slice(0,10)+'T12:00Z').getUTCDay(),time=now.slice(-5)
  const open=day!==1&&time>='08:00'&&time<'23:00'
  $('#hours').textContent=open?'Otvoreno do 23 h':day===1||day===0&&time>='23:00'?'Zatvoreno · otvaramo u utorak u 8 h':time<'08:00'?'Otvaramo danas u 8 h':'Otvaramo sutra u 8 h'
  $('#hours').classList.toggle('open',open)
 }
 hours();setInterval(hours,30000)
 if(!reduced)addEventListener('scroll',()=>{if(visible)$('.film video').style.translate='0 '+Math.min(scrollY*.09,65)+'px'},{passive:true})
}
function gallery(){
 const sets={Hrana:[9,12,23,50,17,19,53,7,44,15,55,35,49,70,60,30,6,47,4,22,51,58,69,36,40],Enterijer:[26,27,56,11,45,18],Bašta:[71,21,62,24],Proslave:[25,2,39,13,0,63,67,14]}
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
