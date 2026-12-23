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

## Obaveštenja vlasniku

Oba kanala su podrazumevano isključena. Postavke uneti u upravljač tajni procesa van repozitorijuma. Za Telegram pokrenuti privatni razgovor sa botom preko Start. TELEGRAM_TOKEN i OWNER_CHAT su token bota i ID privatnog razgovora. TELEGRAM_ENABLED=yes uključuje sve statuse. SMS_ENABLED=yes uključuje novu porudžbinu i završni ishod preko Twilio. Potrebni su TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM i OWNER_PHONE u međunarodnom formatu. Pre uključivanja proveriti pošiljaoca, dozvole za zemlju, cenu i limit potrošnje. Stari isključeni događaji se ne šalju retroaktivno.

Panel osvežava najviše 200 porudžbina na pet sekundi sa prioritetom aktivnih. Potvrda naplate je izjava osoblja i može se razlikovati od okvirnog iznosa. Bez integracije sa kasom nema nezavisnog dokaza. Kontakt i napomene se uklanjaju iz zapisa pri zatvaranju. Broj, stavke, iznosi, istorija i stanja slanja ostaju u bazi. Status accepted znači da je servis prihvatio zahtev. Kod 429 se ponavlja uz odlaganje, neizvestan ishod zahteva ručnu proveru kod servisa zbog rizika duplog slanja.

## Pre javne upotrebe

Obezbediti HTTPS i privatni pristup panelu, pojedinačne naloge osoblja, ograničenja po izvoru i zaštitu od lažnih porudžbina pre plaćenog SMS-a. Definisati čuvanje podataka, rezervne kopije i brisanje nezatvorenih starih naloga za dostavu. Testirati stvarne kanale uz odobrenje i proveriti prijem na telefonu. Ne koristiti GitHub Pages kao server za API. Pri promeni strukture menu.js, experience.js ili app.js ponoviti testove jer server koristi definicije cena i dodataka iz tih datoteka.
