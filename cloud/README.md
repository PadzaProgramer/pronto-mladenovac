# Pronto · privatni Telegram pilot

Cloudflare Worker sa D1 bazom, nezavisan od računara, Windows testa i javnog GitHub Pages sajta. Korpa koristi server za prijem probne porudžbine. Cloudflare izvršava webhook za Telegram. SMS je isključen.

Prijava na / zahteva kod iz privatnog kanala. Vlasnik povezuje novog bota sa /newbot iz zvaničnog BotFathera i otvara jednokratni link. Restoran u privatnom razgovoru sa istim botom šalje /start restoran i potvrđuje svoj kontakt. Za test je dovoljan upareni restoran. Obaveštenja vlasniku čekaju njegovu prijavu. Na /prodavnica koristi test podatke. U novoj test korpi kontakt, adresa i slobodne napomene ostaju na uređaju. Probne porudžbine ne pripremati. Izbor realizacije potvrđuje samo status, bez dokaza o naplati.

Na nalogu restorana odaberi Prihvati pa vreme pripreme. Izbor termina je konačan. Nova porudžbina se može odbiti. Vlasnik prima promene statusa. Na / se vide poslednjih deset porudžbina. Ako Telegram ne prihvati zahtev, zakazani zadatak svakih pet minuta obrađuje zaostala obaveštenja. Moguće je ponavljanje poruke pri prekidu veze, ali tranzicija stanja se beleži jednom.

## Održavanje

Iz korena projekta sa Node 24 pokrenuti `node cloud/test.mjs`. Test kreira privremeni modul u /tmp/pronto-worker.mjs i koristi SQLite u memoriji i simuliran Telegram. Samostalna priprema modula je `node cloud/build.mjs`. Produkcijski podaci se ne koriste.

Worker koristi DB vezu ka izolovanoj D1 bazi sa cloud/schema.sql. Tajne CUSTOMER (zaseban ključ za test kupca), ACCESS, KEY (32 ili više nasumičnih ASCII znakova), HOOK i PHONE (međunarodne cifre bez znaka plus) ostaju u Cloudflare-u. Rotacija KEY zahteva prethodnu migraciju šifrovanog tokena, a promena HOOK ponovno podešavanje webhooka. Ne objavljivati pristupni kod, token ili link za uparivanje. Pre stvarnog puštanja proveriti ceo tok sa oba Telegram naloga, dogovoriti politiku čuvanja, zaštitu javne korpe, način potvrde plaćanja i rezervni kanal.

Za probu iz sačuvane korpe na GitHub Pages koristi privatni link sa parametrom korpa=1 i fragmentom test koji sadrži CUSTOMER. Pristup kupca ne daje administratorska prava. Stranica uklanja fragment i pamti pristup u istom pregledaču. Bez poziva prethodni javni tok ostaje aktivan.

## Vreme pripreme i poruka kupcu

Nakon schema.sql primeni 002-prep.sql, 003-commission.sql i 004-pronto-rate.sql redom jednom po bazi. Postojeće porudžbine nemaju naknadno upisano vreme pripreme. Prihvati prvo otvara izbor vremena. Tek izbor 30, 45, 60 ili 90 minuta zaključuje porudžbinu kao realizovanu i čuva procenu, računatu od trenutka izbora u zoni Europe/Belgrade. Procena se odnosi na završetak pripreme. Odbij prikazuje kupcu izvinjenje na sajtu. Pregledač obnavlja praćenje na istom uređaju do 24 sata. Slanje kupcu van sajta nije aktivno.

## Probni obračun

Pri izboru vremena D1 okidač u istoj transakciji beleži ukupni iznos sa dostavom u commission_entries. Primarni ključ je ID porudžbine. Istorijski testovi bez izabranog vremena ostaju van obračuna. Pronto ima fiksnu stopu od 10%. Ivan je odgovoran za sajt i reklamiranje restorana. Svaka stavka čuva stopu, a pogled pronto_commission iz osnovice u celim dinarima računa proviziju u parama. Privatni pregled prikazuje zbir i proviziju po porudžbini. Konačni status potvrđuje odluku restorana, bez provere isporuke ili uplate.

## Čekanje potvrde

Od prijema porudžbine na serveru kupac vidi odbrojavanje od tri minuta. Dok je status nova, privatni API vraća preostalo vreme i broj restorana iz PHONE. Ako odgovor izostane, kupac može da pokrene poziv. Zatvaranje korpe ne otkazuje porudžbinu. Obaveštenje je na stranici i prati se i nakon ponovnog otvaranja na istom uređaju. Po odgovoru restorana dugme za poziv se uklanja.
