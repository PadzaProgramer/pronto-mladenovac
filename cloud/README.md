# Pronto · privatni Telegram pilot

## Test sa jednim nalogom

U zajedničkom režimu restaurant i owner u tabeli bot upućuju na isti potvrđeni Telegram nalog. Tajna PHONE je uklonjena. Kupac nema dugme za poziv iz potvrde. Poruka RESTORAN sadrži komande, a VLASNIK prikazuje obaveštenja i proviziju. Za zaseban restoran potrebno je prvo ukloniti vezu restaurant u tabeli bot uz očuvanje owner, podesiti novu tajnu PHONE i potvrditi kontakt novog naloga.

Cloudflare Worker sa D1 bazom, nezavisan od računara, Windows testa i javnog GitHub Pages sajta. Korpa koristi server za prijem probne porudžbine. Cloudflare izvršava webhook za Telegram. SMS je isključen.

Prijava na / zahteva kod iz privatnog kanala. Vlasnik povezuje novog bota sa /newbot iz zvaničnog BotFathera i otvara jednokratni link. Restoran u privatnom razgovoru sa istim botom šalje /start restoran i potvrđuje svoj kontakt. Za test je dovoljan upareni restoran. Obaveštenja vlasniku čekaju njegovu prijavu. Na /prodavnica koristi test podatke. Podrazumevano kontakt, adresa i slobodne napomene ostaju na uređaju. Kupac može izričito da uključi slanje unetih podataka na pregledu. Probne porudžbine ne pripremati. Izbor realizacije potvrđuje samo status, bez dokaza o naplati.

Na nalogu restorana odaberi Prihvati pa vreme pripreme. Izbor termina je konačan. Nova porudžbina se može odbiti. Vlasnik prima promene statusa. Na / se vide poslednjih deset porudžbina. Ako Telegram ne prihvati zahtev, zakazani zadatak svakog minuta obrađuje zaostala obaveštenja. Moguće je ponavljanje poruke pri prekidu veze, ali tranzicija stanja se beleži jednom.

## Održavanje

Iz korena projekta sa Node 24 pokrenuti `node cloud/test.mjs`. Test kreira privremeni modul u /tmp/pronto-worker.mjs i koristi SQLite u memoriji i simuliran Telegram. Samostalna priprema modula je `node cloud/build.mjs`. Produkcijski podaci se ne koriste.

Worker koristi DB vezu ka izolovanoj D1 bazi sa cloud/schema.sql. Tajne CUSTOMER (zaseban ključ za test kupca), ACCESS, KEY (32 ili više nasumičnih ASCII znakova), i HOOK ostaju u Cloudflare-u. Rotacija KEY zahteva prethodnu migraciju šifrovanog tokena, a promena HOOK ponovno podešavanje webhooka. Ne objavljivati pristupni kod, token ili link za uparivanje. Pre stvarnog puštanja proveriti ceo tok sa oba Telegram naloga, dogovoriti politiku čuvanja, zaštitu javne korpe, način potvrde plaćanja i rezervni kanal.

Za probu iz sačuvane korpe na GitHub Pages koristi privatni link sa parametrom korpa=1 i fragmentom test koji sadrži CUSTOMER. Pristup kupca ne daje administratorska prava. Stranica uklanja fragment i pamti pristup u istom pregledaču. Bez poziva prethodni javni tok ostaje aktivan.

## Vreme pripreme i poruka kupcu

Nakon schema.sql primeni 002-prep.sql, 003-commission.sql, 004-pronto-rate.sql, 005-protection.sql i 006-disclosure.sql redom jednom po bazi. Postojeće porudžbine nemaju naknadno upisano vreme pripreme. Prihvati prvo otvara izbor vremena. Tek izbor 30, 45, 60 ili 90 minuta zaključuje porudžbinu kao realizovanu i čuva procenu, računatu od trenutka izbora u zoni Europe/Belgrade. Procena se odnosi na završetak pripreme. Odbij prikazuje kupcu izvinjenje na sajtu. Pregledač obnavlja praćenje na istom uređaju do 24 sata. Slanje kupcu van sajta nije aktivno.

## Probni obračun

Pri izboru vremena D1 okidač u istoj transakciji beleži ukupni iznos sa dostavom u commission_entries. Primarni ključ je ID porudžbine. Istorijski testovi bez izabranog vremena ostaju van obračuna. Pronto ima fiksnu stopu od 10%. Ivan je odgovoran za sajt i reklamiranje restorana. Svaka stavka čuva stopu, a pogled pronto_commission iz osnovice u celim dinarima računa proviziju u parama. Privatni pregled prikazuje zbir i proviziju po porudžbini. Konačni status potvrđuje odluku restorana, bez provere isporuke ili uplate.

## Zaštita u Telegram pilotu

D1 čuva kontakt i slobodne napomene šifrovano. Pre izbora termina restoran dobija artikle iz kataloga, količine, fiksne opcije, ukupnu cenu i način isporuke. Za dostavu vidi samo zonu Mladenovac ili Druga zona. Izbor vremena knjiži proviziju. Pre prikaza kontakta Worker proverava i realizovanu porudžbinu i pripadajuću stavku provizije. Kada restoran odbije ili kupac otkaže, okidač briše šifrovani kontakt. Zadatak svakog minuta uklanja preostale šifrovane kontakte starije od 24 sata. To ne uklanja već poslate Telegram poruke.

Posle tri minuta čekanja provera statusa ili prvi naredni minutni zadatak pokreće slanje vlasniku i restoranu. Kupac može jednom da pošalje dodatni podsetnik. Posle pet minuta može otkazati porudžbinu koja još čeka. Vreme proverava server. Direktan poziv iz potvrde je dostupan tek nakon izbora vremena. Javni kontakt sajta ostaje zaseban.

Anketa je vezana za token odbijene porudžbine. Jedan od tri odgovora može biti upisan jednom. Kupac može da joj se vrati iz korpe u istom pregledaču ako su sačuvani lokalni podaci. Prijava realizacije šalje privatno upozorenje vlasniku i ne knjiži proviziju.

## Praćenje

Komanda /rizik u privatnom razgovoru vlasnika sa botom prikazuje poslednjih 30 dana od uvođenja zaštite. Izveštaj stiže i uz odbijanje. Neuspešne porudžbine su odbijene, otkazane ili bez odgovora bar pet minuta. Porudžbine koje čekaju kraće ne ulaze u imenilac. Kašnjenja se prikazuju odvojeno i mogu uključivati naknadno prihvaćene porudžbine.

Probni pragovi za Pronto uključuju žuti signal od 10% i crveni od 20% uz najmanje deset ishoda. Poseban signal nastaje ako je najmanje pet odluka za iznose od 3.000 RSD naviše, bar 40% njih su odbijanja i ta stopa je viša nego kod manjih porudžbina. Prijava kupca da je odbijena porudžbina ostvarena odmah pokreće proveru. Sve brojke u ovoj bazi odnose se na testove.

## Potvrda izmene poruke

Od migracije 006 privatni pregled prikazuje prvu potvrđenu izmenu poruke koja sadrži kontakt. Worker proverava razgovor, identifikator poruke i vraćeni tekst. Tabela contact_disclosures sadrži samo brojeve porudžbine i poruke, Telegramovo vreme izmene (telegram_edit_ms, preciznost jedne sekunde ako je dostupno) i vreme prijema odgovora (confirmed_ms, milisekunde). Prikaz koristi vreme u Beogradu. Potvrda ne dokazuje čitanje poruke. Za prethodne porudžbine nema retroaktivne potvrde. Oznaka synthetic u protection razlikuje probni kontakt od podataka unetih u obrazac.

## Privatni izveštaji

Posle migracije 006 primeniti 007-reports.sql za indekse po datumu. U privatnom razgovoru vlasnika sa botom komanda /izvestaj vraća zbir za danas, tekuću nedelju od ponedeljka i tekući mesec. /dan, /nedelja i /mesec otvaraju pojedinačni prikaz. Prethodni i Sledeći listaju isti tip perioda, Tekući se vraća na današnji period, a Osveži ponovo čita bazu. Promena tipa perioda uvek otvara tekući period.

Obračunski dan prati Europe/Belgrade. Realizovano, promet i provizija se računaju prema vremenu knjiženja pri izboru termina, sa dostavom. Odbijene se broje prema vremenu događaja odbijanja. Otkazivanja, porudžbine na čekanju i rani test bez knjiženja ne ulaze u promet. Isti vlasnički identitet je obavezan za komande i za svako dugme.
