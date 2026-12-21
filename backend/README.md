# Bezpečně se Samem — backend (lokálně připravená 1.20.9, produkce 1.20.7)

Vlastní verze služby backend (samostatné verze služeb od 15. 12. 2026). Stav k 16. 12. 2026: **produkce** backend/web 1.20.7, Synthesis Control 1.20.8, aplikace/APK 1.20.4/12008. **Lokálně připravené a nenasazené** (etapy 1–7 a dnešní funkce, ke schválení): backend 1.20.9, Control 1.20.10, web 1.20.9, aplikace/APK 1.20.5/12009. Verdikt pro veřejnou betu **BLOCKED**; `freeCall` a `safetyExit` zůstávají vypnuté. Kombinaci a kompatibilitu říká manifest `verze-sluzeb.json`; `/api/version` vrací verzi backendu, verzi APK i verze všech služeb.

Malý backend aplikace Bezpečně se Samem: anonymní statistiky, podněty
rodičů, kontaktní tickety, účty rodičů (e-mail + heslo, passkey,
Google), souhlasy, opt-in synchronizace dat mezi zařízeními
a serverová cesta AI dispečera. Node + Express +
SQLite (vestavěný `node:sqlite`, žádná nativní závislost).

## Co se ukládá

- **Anonymní události:** typ (`visit`, `training_started`,
  `training_completed`, `apk_download`), volitelně id scénáře, verze
  aplikace. Žádná jména, adresy ani identifikátory zařízení.
  Řádky se drží 90 dnů, pak se agregují do denních souhrnů
  a řádky se mažou; veřejný souhrn prahuje malé skupiny (k=5)
  do „ostatní" (1.20.0).
- **Unikátní připojení za den:** z IP klienta se v paměti spočítá
  jednosměrný otisk `HMAC-SHA256(VISITOR_HASH_SECRET, datum + "|" + IP)`
  a uloží se jen otisk s datem; IP se nikam nezapisuje. Otisky se
  drží nejvýš 48 hodin, pak zůstane jen souhrnné číslo za den. Bez
  `VISITOR_HASH_SECRET` je měření vypnuté (`uniqueToday` i
  `uniqueLast7Days` jsou `null`).
- **Podněty rodičů:** text, nepovinný kontakt, `publishConsent`
  (souhlas se zveřejněním, výchozí `false`). **Soukromý podnět jde
  odeslat i bez `publishConsent` a bez souhlasu se nikdy veřejně
  neukáže** — ani po schválení. Veřejně se ukáže jen schválený
  podnět se souhlasem (`publishConsent=true`); stav je
  `pending` / `approved` / `rejected`, kontakt se ve veřejném
  výpisu nikdy nevrací a po vyřízení se maže.
- **Tickety (kontakt):** zpráva rodiče administrátorovi; správa jen
  pro administrátora. Vyřízený ticket se maže celý 12 měsíců
  po vyřízení (1.20.0).
- **E2E trezor (1.20.0, přepínač `vault` výchozí vypnutý):**
  server drží jen ciphertext záznamů a zabalený master klíč;
  frázi trezoru ani obsah server nikdy neuvidí. Vyžaduje
  samostatný souhlas `vault_storage`; odvolání trezor maže.
  Rozšířená synchronizace (`coloring`, `ui_state`) je za
  přepínačem `extendedSync`, taky výchozí vypnutým.
- **GDPR (1.20.0):** `POST /api/account/export` a
  `POST /api/account/delete` s opětovným ověřením heslem
  (u Google/passkey účtu session + opsání e-mailu); audit
  práv bez obsahu s pseudonymním otiskem, retence 3 roky.
- **Účty rodičů:** e-mail, hash hesla (scrypt), role `user` /
  `admin` (RBAC), stav ověření e-mailu, passkey přihlašovací údaje,
  souhlasy s časem a verzí podmínek. Děti účet nemají — jsou to
  profily pod účtem rodiče. Data tréninku zůstávají v zařízení,
  dokud rodič nezapne synchronizaci (níže).

## Účty a ověření e-mailu

- Registrace: účet se aktivuje až po ověření e-mailu odkazem
  z e-mailu (platnost 24 hodin, `POST /api/auth/verify-email`,
  znovu odeslat jde přes `POST /api/auth/resend-verification`).
  Po ověření se z bezpečnostních důvodů zruší dosavadní přihlášení.
- Administrátorskou roli může mít jen účet s ověřeným e-mailem.
  E-maily administrátorů se nastavují proměnnou `ADMIN_EMAILS`
  (jen v prostředí serveru, nikdy v repozitáři); roli jde měnit
  i přes `POST /api/admin/users/:id/role`.
- Reset hesla: `POST /api/auth/reset-request` + `/api/auth/reset`,
  odkaz platí 1 hodinu. Odpověď neprozradí, zda účet existuje.
- Passkey (WebAuthn): registrace jen pro přihlášeného rodiče
  s ověřeným e-mailem, přihlášení passkey bez hesla, seznam
  a smazání passkey v účtu.
- Google přihlášení: OAuth tok, zapnuté jen když je v prostředí
  serveru nastavený klient (`GET /api/auth/google/status` řekne
  klientovi, zda je dostupné).
- Připojení ChatGPT účtu: dokud poskytovatel přístup neschválí,
  vrací server pro autorizaci chybu 503 a klient tlačítko ukazuje
  zakázané s vysvětlením.
- Smazání účtu: `POST /api/account/delete` (přihlášený rodič).
- **Synchronizace dat mezi zařízeními (od 1.18.22, opt-in):**
  dokumenty `profiles` / `progress` / `badges` /
  `custom_scenarios` / `settings` v tabulce `sync_documents`,
  endpointy `/api/sync*`. Jen přihlášený rodič s ověřeným e-mailem
  a souhlasem `sync_storage` (samostatný od `server_ai`, přes
  `/api/consent`); bez souhlasu 403 a nic se neukládá. Cizí účet
  ani admin sync data nevidí (vždy `WHERE user_id`, admin endpoint
  pro sync není), payload se neloguje, citlivé klíče (AI klíče,
  PIN, session) validace odmítá. Odvolání souhlasu dokumenty
  okamžitě maže, výmaz účtu maže i je, export je
  `GET /api/sync/export` (dostupný i při vypnutém přepínači sync).
- **APK / Android:** aktuální APK se stahuje z vlastního serveru
  na `/download/bezpecne-se-samem.apk` ze samostatného download
  adresáře mimo dist (`APK_DOWNLOAD_DIR`, v produkci `/download`
  jen pro čtení). `/download/metadata.json` i `/api/version`
  nesou verzi, `versionCode`, velikost a SHA-256 generované
  z nasazeného souboru; bez souboru se APK nenabízí (`apkUrl`
  null, stažení 404). Stažení se počítá jen jako anonymní součet
  bez IP/User-Agentu/ID zařízení. Stará vadná APK 1.18.7 je stažená.

## API (výběr)

| Metoda | Cesta | Co dělá |
|---|---|---|
| GET | `/api/health` | `{ok:true}` |
| GET | `/api/version` | verze backendu a aplikace |
| POST | `/api/stats/event` | anonymní událost → 202 |
| GET | `/api/stats/summary` | veřejné souhrny vč. unikátních připojení |
| POST | `/api/feedback` | podnět `{text, contact?, publishConsent?}` → 201 |
| GET | `/api/feedback` | veřejně jen schválené podněty se souhlasem, bez kontaktu |
| POST | `/api/tickets` | kontaktní zpráva administrátorovi |
| POST | `/api/auth/register` | registrace rodiče (čeká na ověření e-mailu) |
| POST | `/api/auth/verify-email` | ověření e-mailu tokenem z odkazu |
| POST | `/api/auth/login` / `/api/auth/logout` | přihlášení / odhlášení (session cookie) |
| GET | `/api/auth/me` | přihlášený účet a role |
| POST | `/api/auth/reset-request` / `/api/auth/reset` | reset hesla e-mailem |
| POST | `/api/auth/passkey/*` | passkey registrace a přihlášení |
| GET | `/api/auth/google/status` / `/start` / `/callback` | Google přihlášení |
| GET/POST | `/api/consent` | souhlasy rodiče |
| POST | `/api/account/delete` | smazání účtu |
| GET | `/api/sync` | manifest sync dokumentů rodiče (bez payloadů) |
| GET | `/api/sync/export` | export sync dokumentů vč. payloadů |
| GET/PUT | `/api/sync/:docKey` | čtení/zápis sync dokumentu (optimistické zamykání, 409) |
| POST | `/api/ai/chat` | serverová cesta AI dispečera (přihlášený rodič, validace odpovědí) |
| GET | `/api/oauth/chatgpt/status` | stav připojení ChatGPT (zatím 503 u autorizace) |
| GET | `/api/admin/users` | seznam uživatelů — jen admin |
| POST | `/api/admin/users/:id/role` | změna role — jen admin |
| GET | `/api/feedback/pending`, `/api/tickets/pending` | čekající položky — jen admin |
| POST | `/api/feedback/:id/approve` / `/reject` | schválit / zamítnout podnět — jen admin |
| DELETE | `/api/feedback/:id`, `/api/tickets/:id` | smazat — jen admin |
| POST | `/api/admin/purge` | ruční spuštění retence — jen admin |
| GET | `/api/web-blocks?lang=&page=` | veřejně publikované úpravy statického webu lišící se od výchozího textu |
| GET | `/api/volunteer-admin/web-blocks` | bloky webu pro administraci (filtry lang/page/section/kind/status/q) |
| PATCH | `/api/volunteer-admin/web-blocks/draft` | koncept bloku (`web.content.write`) |
| POST | `/api/volunteer-admin/web-blocks/publish` / `/reject` / `/archive` / `/revert` | publikace/zamítnutí/archivace/vrácení revize (`web.content.publish`, nikdy autor) |
| GET | `/api/volunteer-admin/web-blocks/revisions?key=` / `/preview` | revize a náhled bloku/stránky s koncepty |

### Editovatelnost statického webu (schéma 14)

Každý prvek statických stránek prezentace CZ+SK (vč. `tisk/`) je
blok v `web_blocks` se stabilním klíčem `page:lang:selector:occurrence`
a CSS selektorem pro prohlížeč. Registr
`server/webBlocksRegistry.mjs` generuje
`scripts/generate-web-blocks.mjs` ze statického HTML (nadpisy,
odstavce, odkazy/tlačítka, obrázky src+alt, navigace, patička, meta
title/description); seed při startu je idempotentní
(`INSERT OR IGNORE`), takže bez publikované úpravy web běží beze
změny. Čtení v administraci vyžaduje `content.read` +
`web.content.write`/`publish` (`app.*` nestačí). Právní stránky
(podmínky, ochrana osobních údajů, cookies, provozovatel,
e-smlouva dobrovolníka) smí upravovat a publikovat jen role admin
s potvrzením `legalAck=true` a aktuální `termsVersion`; adresa
chráněná před boty (`data-a`) v registru ani databázi není. Audit
nikdy neobsahuje hodnoty bloků.

Admin endpointy přijímají buď přihlášeného administrátora (role
`admin`), nebo hlavičku `x-admin-token` pro správu z příkazové
řádky. Bez nastaveného `ADMIN_TOKEN` je tokenová správa vypnutá
(503). Zápisy mají rate limit v paměti; přihlašování a ověřování
mají přísnější limity.

## Odesílání e-mailů (SMTP)

Vlastní SMTP klient bez závislosti (`server/mail.mjs`): implicitní
TLS i STARTTLS, AUTH LOGIN i PLAIN. Posílá ověření e-mailu, reset
hesla a upozornění administrátorovi na nový ticket/podnět.

Bez `SMTP_HOST` + `SMTP_FROM` v prostředí serveru je odesílání
vypnuté a vše běží dál; částečná konfigurace ho také vypne
a při startu vypíše varování bez hodnot. Když má poštovní server
vlastní (self-signed) certifikát, nastaví se `SMTP_TLS_CA_FILE`
na cestu k PEM souboru s tímto certifikátem — server si ho připne
a ověřování TLS zůstává zapnuté (žádné vypínání ověření).
Selhání odeslání nikdy neshodí API request; hesla ani tokeny se
nelogují. Konkrétní hodnoty patří jen do prostředí serveru, nikdy
do repozitáře.

## Požadavky

Node.js **22.5+** (vestavěný `node:sqlite`; `engines` v
`package.json`). Starší Node backend nespustí.

## Spuštění lokálně

```sh
cp .env.example .env   # vyplň ADMIN_TOKEN: openssl rand -hex 32
npm install
npm start              # poslouchá na 127.0.0.1:3001
npm test               # testy API (node:test, dočasná databáze)
npm run backup         # záloha databáze (VACUUM INTO)
```

## Přepínače funkcí a Synthesis Control (QA-001, 1.19.2)

Backend Feature Resolver je autorita účinného stavu: funkce platí,
jen když ji povolují místní přepínače i Synthesis Control.
`GET /api/features` vrací účinné přepínače a metadata resolveru
(režim, čas ověření, stáří, TTL); vypnutou funkci přímé API odmítne
`403 feature_disabled` (podněty, registrace vč. založení účtu přes
Google, synchronizace čtení/zápis, serverová AI). Export sync dat
zůstává dostupný (přenositelnost).

- `CONTROL_BASE_URL`: adresy Controlu oddělené čárkou. Výchozí
  `http://synthesis-control:8787` (interní Docker síť), záloha
  `https://control.tatovacesta.cz`. Prázdná hodnota konzultaci
  výslovně vypne **jen v testu/vývoji** (režim local-only).
  V produkci (`NODE_ENV=production`) prázdná hodnota citlivé
  funkce (registrace, serverová AI, SAFETY_EXIT) fail-closed
  vypne a zaloguje varování — v produkci proměnnou buď nastav,
  nebo ji úplně odstraň (výchozí adresy).
- `CONTROL_CACHE_MS` (výchozí 30000): cache čerstvé odpovědi.
- `CONTROL_STALE_TTL_MS` (výchozí 300000): jak dlouho při výpadku
  platí poslední ověřená konfigurace. Po expiraci jsou citlivé
  funkce (registrace, serverová AI, SAFETY_EXIT) vypnuté
  (fail-closed); necitlivé drží poslední ověřené vypnutí.
  Neúplná/neplatná odpověď Controlu se nepřijímá.

## Záloha a obnova

**Nikdy nekopírovat přímo .db soubor** — databáze běží ve WAL
režimu a kopie může minout poslední transakce. Záloha je
`VACUUM INTO` (online backup, běží i za chodu serveru):

```sh
npm run backup                        # data/maly-zachranar-YYYY-MM-DD.db
npm run backup -- /cesta/k/zaloze.db  # vlastní cesta
node scripts/backup.mjs --restore /cesta/k/zaloze.db data/maly-zachranar.db --force
```

Obnova živé databáze jen při zastaveném serveru. Test zálohy
a obnovy je součástí `npm test`.

## Nasazení

Nasazení dělá správce serveru ručně podle interního postupu, který
není součástí repozitáře. Balíček backendu nesmí obsahovat `.env`,
databázi ani interní nasazovací dokumenty.

## Licence

Kód backendu je součástí projektu pod licencí MIT (kořenový
`LICENSE` repozitáře, copyright 2026 Jiří Šár); média a písničky
mají vlastní, zatím nedoložený licenční stav — viz README aplikace,
sekce Licence (DOC-011).
