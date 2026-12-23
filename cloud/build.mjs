import {readFileSync,writeFileSync} from 'node:fs'
const read=f=>readFileSync(f,'utf8')
const app=read('app.js'),exp=read('experience.js'),server=read('orders/server.mjs')
const clip=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<0)throw Error(a);return s.slice(i,j)}
const checkout=read('orders/checkout.js').replace("if(location.hostname==='127.0.0.1')","if(true)").replace('Pošalji porudžbinu direktno piceriji. Sačekaj telefonsku potvrdu cene i vremena.','TEST · Bez pripreme hrane i naplate. Broj kupca se proverava samo u obrascu.').replace('Pošalji porudžbinu','Pošalji test porudžbinu').replace('Sačekaj da te picerija pozove i potvrdi cenu i vreme.','Ishod proveri u Telegramu. <a href="/">Pregled testa</a>').replace(' ili pozovi piceriju da proveriš prijem','')
const pages={'/':read('cloud/setup.html'),'/prodavnica':read('index.html').replace('<body>','<body><a style="position:fixed;z-index:9999;right:8px;bottom:85px;background:#8d211c;color:white;border-radius:24px;padding:8px 14px" href="/">TEST · Pregled</a>'),'/app.js':app+'\n;'+checkout.replace("if(a&&/","if(a&&!a.classList.contains('prontoCall')&&/"),'/customer.js':read('customer.js')}
for(const n of ['style.css','cart.css','experience.css','menu.js','experience.js'])pages['/'+n]=read(n)
writeFileSync('/tmp/pronto-worker.mjs',[
'const pages='+JSON.stringify(pages),read('menu.js'),clip(app,'menu.Dodaci=','const products='),clip(app,'const recipes=','function tags('),exp.slice(0,exp.indexOf('function tweaks(')),clip(exp,'function extraSum(','function unit('),clip(exp,'function mapLink(','function deliveryForm('),clip(server,'menu.Dezerti=','const hash='),clip(server,'function check(','export function service('),read('cloud/worker.mjs')].join('\n'))
