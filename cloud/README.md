# Pronto · privatni Telegram pilot

Cloudflare Worker sa D1 bazom, nezavisan od računara, Windows testa i javnog GitHub Pages sajta. Korpa koristi server za prijem probne porudžbine. Cloudflare izvršava webhook za Telegram. SMS je isključen.

Prijava na / zahteva kod iz privatnog kanala. Vlasnik povezuje novog bota sa /newbot iz zvaničnog BotFathera i otvara jednokratni link. Restoran u privatnom razgovoru sa istim botom šalje /start restoran i potvrđuje svoj kontakt. Pre uparivanja obe uloge, API odbija porudžbine. Na /prodavnica koristi test podatke. Ime, adresa i broj kupca prolaze proveru i ne ulaze u bazu niti u obaveštenja. Probne porudžbine ne pripremati. Izbor realizacije potvrđuje samo status, bez dokaza o naplati.

Na nalogu restorana odaberi Prihvati pa Potvrdi realizaciju ili Otkaži. Nova porudžbina se može odbiti. Vlasnik prima promene statusa. Na / se vide poslednjih deset porudžbina. Ako Telegram ne prihvati zahtev, zakazani zadatak svakih pet minuta obrađuje zaostala obaveštenja. Moguće je ponavljanje poruke pri prekidu veze, ali tranzicija stanja se beleži jednom.

## Održavanje

Iz korena projekta sa Node 24 pokrenuti `node cloud/test.mjs`. Test kreira privremeni modul u /tmp/pronto-worker.mjs i koristi SQLite u memoriji i simuliran Telegram. Samostalna priprema modula je `node cloud/build.mjs`. Produkcijski podaci se ne koriste.

Worker koristi DB vezu ka izolovanoj D1 bazi sa cloud/schema.sql. Tajne ACCESS, KEY (32 ili više nasumičnih ASCII znakova), HOOK i PHONE (međunarodne cifre bez znaka plus) ostaju u Cloudflare-u. Rotacija KEY zahteva prethodnu migraciju šifrovanog tokena, a promena HOOK ponovno podešavanje webhooka. Ne objavljivati pristupni kod, token ili link za uparivanje. Pre stvarnog puštanja proveriti ceo tok sa oba Telegram naloga, dogovoriti politiku čuvanja, zaštitu javne korpe, način potvrde plaćanja i rezervni kanal.
