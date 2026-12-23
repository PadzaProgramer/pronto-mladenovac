# Pronto · pilot direktnog prijema

Node 24, jedan proces i lokalni SQLite na trajnom disku. Bez dodatnih npm paketa.
GitHub Pages ostaje na postojećem toku. Server uz app.js isporučuje i checkout.js koji menja pregled i slanje korpe. Rezervacije proslava i poruke poslate van servera se ne evidentiraju.

## Lokalna provera

U korenu repozitorijuma pokreni sledeće komande u Bash okruženju.

```bash
node --test orders/test.mjs
export STAFF_KEY="$(openssl rand -hex 32)"
printf '%s\n' "$STAFF_KEY"
node orders/server.mjs
```

Prodavnica je na http://127.0.0.1:8787/ a panel na http://127.0.0.1:8787/prijem . Za panel unesi privremeni ključ iz terminala. Koristi izmišljene podatke. PORT menja port, PRONTODB bira lokaciju baze van javnog direktorijuma (podrazumevano ~/pronto.sqlite). Za test bez čuvanja koristi PRONTODB=:memory:.

## Telegram test

Zaseban test bot iz @BotFather bez webhooka i drugih procesa za getUpdates. Za Windows x64 koristi privatni paket sa START.bat ili pokreni node orders/telegram.mjs uz TELEGRAM_TOKEN i RESTAURANT_PHONE iz privatnog okruženja. Lokalni fajl restoran.txt je alternativa za broj. Ne objavljivati tajne, broj ni link vlasnika.

Vlasnik otvara jednokratni link. Restoran šalje /start restoran i potvrđuje sopstveni kontakt. Posle povezivanja oba naloga server sluša samo na 127.0.0.1, koristi privremenu bazu i ispisuje adresu prodavnice i ključ za /prijem. Restoran dobija sažetak nove porudžbine. Vlasnik dobija sve promene. Ishod unosi osoblje u panelu. Telegram poruke ostaju posle gašenja. SMS je u ovom režimu uvek isključen.

## Trajni server

TELEGRAM_ENABLED=yes zahteva TELEGRAM_TOKEN i OWNER_CHAT. RESTAURANT_CHAT je odvojeni, prethodno potvrđeni chat restorana. SMS_ENABLED=yes uz TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM i OWNER_PHONE omogućava rezervni SMS vlasniku samo za novi i konačni status posle neuspeha ili neizvesnog odgovora Telegrama. Izostanak čitanja poruke ne aktivira SMS. Pre aktivacije proveriti cenu i limite. Kod 429 se ponavlja uz odlaganje. Prihvaćen zahtev ne dokazuje čitanje ili naplatu.

Pre javne upotrebe obezbediti HTTPS, privatni pristup panelu, pojedinačne naloge, zaštitu od zloupotrebe i lažnih porudžbina, pravila čuvanja podataka i rezervne kopije. Proveriti prijem na telefonu. Posle promene strukture menu.js, experience.js ili app.js ponoviti testove.
