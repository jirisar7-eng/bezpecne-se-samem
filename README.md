# Bezpečně se Samem 🚑

Trénink volání tísňových linek pro děti (112 / 155 / 150 / 158).
Dítě si projde celé volání — od vytočení čísla přes popsání situace
až po poslech dispečera — v klidu a bez stresu.

> ⚠️ **Jen trénink.** Aplikace nikam doopravdy nevolá. Když se něco
> stane doopravdy, volej **112**.

Bezpečně se Samem je práce studia Synthesis, součást projektu Táta má právo.

Vývoj probíhá s pomocí umělé inteligence — Muse (Sofie), ChatGPT a Google Gemini; Jiří každou verzi sám kontroluje, zkouší a rozhoduje, co se vydá.

## Funkce

- **23 situací:** nahoře 5 nejčastějších (požár 150, někdo se zranil 155,
  někdo nereaguje 155, ztratil jsem se 158, dopravní nehoda 155), zbytek
  za tlačítkem „Více témat scénářů (18)". U každé funguje i 112.
- **Kdy volat které číslo:** piktogramová mřížka situací podle linek
  150/155/158/112, ťuknutí dlaždici přečte nahlas.
- **Jak mluvit s Linkou bezpečí:** simulovaný rozhovor (116 111).
- **Vytáčení na číselníku** s kontrolou správného čísla.
- **Simulovaný hovor s dispečerem** — otázky a odpovědi se větví podle
  toho, co dítě vidí (vždycky jde říct i „Nevím"); špatná volba není
  prohra, dispečer dítě jemně vrátí na bezpečnou cestu. Obsah čeká na
  odbornou revizi.
  cvičné osobnosti podle linky: Hasič Tom (150), Zdravotnice Lucka (155),
  Policistka Ema (158), Operátor Sam (112).
- **AI dispečer (BYOAI i serverová cesta):** rodič může v nastavení
  zapnout poskytovatele vlastním klíčem (Groq je výchozí; dále Gemini,
  OpenRouter, Cloudflare, Z.ai, SambaNova, NVIDIA NIM, Cohere,
  OVHcloud a vlastní endpoint) — klíč zůstává jen v tomto zařízení.
  Přihlášený rodič může použít i serverovou cestu backendu, kde
  system prompt staví server a odpovědi procházejí validací.
  Bez klíče nebo při chybě se hovor tiše vrátí k předpřipravenému
  dispečerovi. Před odesláním k poskytovateli se z hovoru vyredigují
  osobní údaje (AI Privacy Guard); AI odpovídá jen v rámci protokolu
  scénáře (AI Safety Guard) a nikdy netvrdí, že pomoc je na cestě.
- **Hodnocení s hvězdičkami** (1–3), dovednosti a tipy na příště.
- **Odznaky za odvahu** (6 odznaků, per profil) — jen za trénink, bez
  časových limitů a trestů.
- **Krizová karta „Tahák"** — adresa, jméno a věk, přístup do domu,
  zdravotní poznámky (jen s povolením rodiče); tisknutelná na jednu
  stránku A4.
- **Záchranná brzda „Nevím, co říct"** v hovoru — nepočítá se jako chyba.
- **Bezpečnostní kroky** před voláním („Nejdřív bezpečí") a po hovoru.
- **Nastavení pro rodiče:** jméno a adresa dítěte, předčítání otázek
  dispečera (Web Speech API, cs-CZ), denní tip pro rodiče.
- **Kvíz „Nauč se svou adresu"** včetně nácviku „Najdi a řekni".
- **Více dětských profilů** (kluk / holka / dospělý), každý s avatarem,
  adresou a vlastním pokrokem; dospělý režim bez hvězdiček a maskota.
- **Hlasový vstup** — dítě může odpověď říct nahlas místo klikání
  (Chrome/Edge, opt-in, přepis se ukáže k potvrzení).
- **Piktogramy** u odpovědí ano / ne / nevím.
- **Tmavý režim** (včetně úplně černého), vlastní barvy per profil
  s kontrolou kontrastu WCAG 4,5:1, velikost textu.
- **Vlastní situace (pro rodiče):** vytvoření, úprava a smazání
  jednoduchého scénáře, uložené v `localStorage`, hratelné stejně
  jako vestavěné.
- **Účet rodiče (volitelný):** registrace e-mailem s ověřením adresy,
  passkey, Google přihlášení (je-li na serveru nastavené), role
  user/admin (RBAC). Děti účet nemají — jsou to profily pod rodičem.
  Aplikace funguje i bez účtu, jen lokálně. **Synchronizace mezi
  zařízeními existuje (od 1.18.22) jako opt-in:** přihlášený rodič
  s ověřeným e-mailem ji musí výslovně zapnout souhlasem
  `sync_storage`; bez účtu nebo bez souhlasu se nic na server
  neodesílá a data zůstávají jen v zařízení (viz „Soukromí").
- **Písničky se Samem a vybarvování** — vlastní písničky programu
  (stažitelné pro offline poslech) a omalovánky.
- **Slovenština** — nastavení jazyka čeština/slovenština pro celou
  aplikaci; překlad zatím neprošel revizí rodilým mluvčím a u podmínek
  rozhoduje české znění.
- **Android / APK 1.20.7 beta** (versionCode 12011): tenký WebView
  obal nad stejnou aplikací jako web/PWA (`bezpecne-se-samem-android`).
  Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívá se.
  V APK je hlasový vstup záměrně vypnutý a passkey/Google přihlášení
  nejsou dostupné; účet funguje e-mailem.
- **Responzivní rozložení** — telefon na výšku i na šířku, tablet
  i počítač; trénink vždy v jednom centrovaném sloupci, seznamy
  ve 2–3 sloupcích (`src/styles/responsive.css`). Aplikace pro iOS
  nebude — zařízení Apple používají webovou verzi.
- Klidný design bez časového tlaku — vhodný i pro děti s PAS a ADHD:
  předvídatelné rozložení, jedna otázka najednou, max. 3 odpovědi,
  žádné blikání.
- **„✕ Ukončit trénink"** — viditelné tlačítko v číselníku i v hovoru,
  zastaví předčítání a vrátí domů bez uložení nedokončeného testu.
- **Klidný režim** (v nastavení pro rodiče, výchozí zapnutý): žádné
  animace, předčítání jen na přání tlačítkem „Přečíst". Design je
  popsaný v `DESIGN.md`.

## PWA

Tato verze je instalovatelná progresivní webová aplikace (`vite-plugin-pwa`):
manifest `manifest.webmanifest`, service worker `sw.js` (Workbox, precache
celého app shellu — po první návštěvě funguje celá aplikace offline),
ikony 192/512 px + maskable + apple-touch-icon. Aktualizace service
workeru je ruční (`registerType: "prompt"`): banner „Je k dispozici nová
verze. Aktualizovat?" se ukáže jen na domovské obrazovce, nikdy během
tréninku; „Později" ho schová do příští návštěvy.

## Architektura

React 18 + Vite 5 + TypeScript, volitelný backend pro statistiky
a podněty (`backend/`, Node + Express + SQLite — aplikace funguje
i bez něj, jen lokálně). Každá obrazovka a funkce má vlastní malý
soubor (`src/components/`, `src/lib/`), scénáře po jednom
souboru (`src/data/scenarios/<id>.ts`). Stav a pokrok v `localStorage`
(`src/lib/storage.ts`, validace v `src/lib/storageValidator.ts`).
Service worker: Workbox přes `vite-plugin-pwa` (`vite.config.ts`).

```
src/
  main.tsx            vstupní bod
  App.tsx             přepínání obrazovek, stav aplikace, banner aktualizace PWA
  types.ts            typy (scénář, nastavení, pokrok, obrazovky)
  styles.css          základní (mobilní) styly, tokeny, tmavý režim
  styles/responsive.css  breakpointy 600 / 900 / 1200 px + orientace (1.14.0)
  data/scenarios/     scénáře (23), index.ts je spojuje
  data/version.ts     APP_VERSION (malý modul, ať verze netáhne changelog)
  data/changelog.ts   seznam změn pro Novinky (načítá se líně s obrazovkou)
  styles/fonts.css    self-hostované Nunito + Nunito Sans (woff2 subsety,
                      licence OFL v public/fonts/, regenerace scripts/gen-fonty.py)
  lib/storage.ts      localStorage (nastavení, pokrok, adresa)
  lib/storageValidator.ts  kontrola uložených dat při načtení
  lib/scenarioValidator.ts kontrola scénářů při načtení
  lib/ai.ts           volání Gemini (klíč v hlavičce x-goog-api-key)
  lib/privacyGuard.ts redakce osobních údajů před odesláním do Gemini
  lib/aiSafety.ts     validace AI odpovědí proti protokolu scénáře
  lib/personas.ts     cvičné osobnosti dispečera (150/155/158/112)
  lib/profiles.ts     profily dětí, pokrok per profil
  lib/badges.ts       odznaky za odvahu
  lib/theme.ts        tmavý režim a vlastní barvy
  lib/stt.ts          hlasový vstup (Web Speech API)
  lib/tts.ts          předčítání (Web Speech API)
  components/
    ScenarioList.tsx  výběr situace
    Dialer.tsx        číselník a kontrola čísla
    CallScreen.tsx    simulovaný hovor
    ScoreScreen.tsx   hodnocení
    SettingsScreen.tsx nastavení pro rodiče
    AddressQuiz.tsx   kvíz na adresu
    CustomList.tsx / CustomEditor.tsx  vlastní situace rodičů
    DownloadApkScreen.tsx stránka „APK 1.20.7 beta" (obal nad stejnou aplikací)
    ...
```

Ikony PWA (`public/icons/*.png`) se negenerují do Gitu — jsou binární.
Vygenerují se lokálně příkazem `python3 scripts/gen-icons.py` (PIL).

Sekundární obrazovky (nastavení, nápověda, učení, příběhy, písničky,
omalovánky, rodičovská část) se načítají líně (`React.lazy`
v `App.tsx`), takže hlavní bundle nese jen domov, trénink a navigaci;
v PWA jsou chunky v precache a v APK vložené, offline chování se
nemění. Písničky jsou překódované na LAME VBR ~131 kb/s bez vloženého
obalu (`scripts/optimalizuj-audio.sh`), původní ~192 kb/s soubory
zůstávají v balíčku vydání 1.20.2.

## Soukromí a datová mapa

| Data | Kam tečou | Kdy |
| --- | --- | --- |
| Pokrok, hvězdičky, odznaky, nastavení, profily, vlastní situace, krizová karta | localStorage v tomto prohlížeči; při zapnuté synchronizaci navíc backend (SQLite na serveru, dokumenty `profiles`/`progress`/`badges`/`custom_scenarios`/`settings`) | Lokálně vždy. Na server **jen** když je rodič přihlášený s ověřeným e-mailem a udělil souhlas `sync_storage` (opt-in, výchozí vypnuto); nikdy AI klíče, rodičovský PIN, session ani aktivní profil. Odvolání souhlasu sync dokumenty ze serveru okamžitě maže, export je přes `GET /api/sync/export` |
| API klíč rodiče (BYOAI) | Jen localStorage, v hlavičce zvolenému poskytovateli AI | Jen když rodič zapne AI dispečera |
| Historie hovoru (otázky a odpovědi dítěte) | Zvolenému poskytovateli AI (přímo, nebo přes serverovou cestu backendu), **po redakci osobních údajů** (AI Privacy Guard) | Jen když je AI dispečer zapnutý |
| Jméno, telefon a e-mail dítěte | Nikam — k poskytovateli AI se neposílají | Nikdy |
| Adresa dítěte z krizové karty | Přesná adresa (ulice + číslo, PSČ) se na serverové cestě rediguje a k poskytovateli nejde; na přímé BYOAI cestě platí redakce podle nastavení AI | Jen když je AI dispečer zapnutý; bez zapnutého AI se nikam neodesílá |
| Hlasový vstup (STT) | Audio může jít přes Web Speech API prohlížeče ke zpracování poskytovatelem prohlížeče | Jen když rodič STT zapne a dítě stiskne mikrofon; žádná nahrávka se neukládá |
| Předčítání (TTS) | Jen Web Speech API v zařízení | Když je předčítání zapnuté |
| Anonymní statistiky (typ události, id situace, verze aplikace) | Na backend (SQLite na serveru), retence nejvýš 2 roky | Jen když je rodič zapne v nastavení (**výchozí vypnuto**, opt-in od 1.18.8); po vypnutí se neodešle nic |
| Podnět rodiče (text, nepovinný kontakt) | Na backend | Jen když ho rodič sám odešle. **Bez souhlasu se zveřejněním (`publishConsent=false`, výchozí) je podnět soukromý a nikdy se veřejně neukáže**; veřejně jen podnět se souhlasem a po schválení administrátorem, vždy bez kontaktu. Schválený nejvýš 1 rok, zamítnutý do 30 dnů, kontakt se po vyřízení smaže |
| Účet rodiče (e-mail, hash hesla, passkey, souhlasy) | Na backend (SQLite na serveru) | Jen když si rodič účet založí; ověření e-mailu a reset hesla chodí přes SMTP serveru. Samotný účet synchronizaci nezapíná — zapne ji až samostatný souhlas `sync_storage` (řádek výše) |

Žádné reklamy. **Synchronizace dat mezi zařízeními existuje od
1.18.22, ale je opt-in:** výchozí stav je jen v zařízení; na server
se profily vč. krizové karty, pokrok, odznaky, vlastní situace
a nastavení (bez citlivých klíčů) ukládají až po přihlášení rodiče
s ověřeným e-mailem a jeho souhlasu `sync_storage`. Odvolání
souhlasu dokumenty ze serveru maže a smazání účtu maže i je.
S Android aplikací se nesynchronizuje (Android je zmrazený).
Backend (statistiky, podněty, tickety, účty rodičů s RBAC
a ověřením e-mailu, synchronizace, SMTP, serverová cesta AI) je
ve složce `backend/` — podrobně `backend/README.md`.
Podrobně viz `DESIGN.md` a podmínky užití v aplikaci.

## Požadavky a build

- Node.js **22.5+** (backend používá vestavěný `node:sqlite`), npm.
  Frontend sám běží i na starším Node, ale celý strom vč. backendu
  a CI se drží Node 22.5+.
- `npm install` — instalace závislostí.
- `npm run dev` — vývojový server (http://localhost:5173).
- `npm run build` — kontrola typů (`tsc -b`) + produkční build do `dist/`.
- `npm test` — testy v `tests/*.test.ts` (esbuild bundle + `node --test`).
- `npm run preview` — náhled produkčního buildu.

Testy běží lokálně (`npm test`); CI workflow je připravené v
`.github/workflows/test.yml`, ale GitHub App nemá oprávnění Workflows,
takže ho Jiří musí přidat ručně přes GitHub web — návod je
v `CI-NAVOD.md`. Dokud tam workflow není, **CI neběží** a nic se
o něm netvrdí. Workflow je připravené tak, aby prošlo i z čistého
repozitáře bez binárních souborů: testy existence obrázků
„Najdi nebezpečí" a mp3 písniček se v CI prostředí přeskočí s jasnou poznámkou
(`MZ_CI_BEZ_BINAREK=1`), ostatní testy běží celé.

Reprodukovatelný build z čistého repa, seznam binárních souborů mimo
repo a jak je získat z Release balíčku, kontrolní součty SHA256SUMS
a sjednocení verze popisuje `REPRODUKOVATELNY-BUILD.md`.

## Limity

- **CI zatím neběží** (workflow není v repozitáři, viz výše) — build
  a testy se pouští lokálně a chování v reálném prohlížeči (hlasový
  vstup, instalace PWA, aktualizace service workeru) je potřeba
  ověřit ručně.
- **Odborná revize zdravotnických scénářů čeká:** scénáře plyn,
  bezvědomí, krvácení, popáleniny a úrazy musí před publikací schválit
  kvalifikovaný odborník na první pomoc / tísňové volání.
- Aplikace není náhrada nácviku s dospělým — trénujte společně.

## Postup vydání

1. Změny se pushují na GitHub do repozitáře `jirisar7-eng/bezpecne-se-samem`
   (snapshot push přes GitHub API, bez lokálního Git repozitáře; na main
   s kontrolou diffu před pushem — samostatná pracovní větev v tomto
   prostředí technicky nejde).
2. Nasazení na server se řídí interním postupem, který není součástí
   repozitáře. Binární soubory (mp3/webp/png/pdf) do Gitu nepatří —
   do nasazovacího balíčku se dostanou při balení; seznam a postup
   viz `REPRODUKOVATELNY-BUILD.md`. **APK se nenabízí** (viz „Stav
   platforem").
3. Každá služba má vlastní verzi (od 15. 12. 2026, viz
   `docs/verze-sluzeb.md`): mění se jen verze měněné služby všude,
   kde žije, a manifest `verze-sluzeb.json` ve všech stromech.
   Verze aplikace žije v `package.json`, kořenovém `version.json`,
   `APP_VERSION` a záznamu v `CHANGELOG.md`. Kontrola verzí:
   `node scripts/kontrola-verze.mjs`.
   Patička s verzí se bere z `APP_VERSION`.
   Pozor (PWA-005): `dist/version.json` generovaný při buildu
   (verze + čas buildu, kontrola nové verze v aplikaci) je jiný
   soubor než kořenové `version.json` (verze + changelog vydání);
   sloučení by rozbilo externí čtenáře kořenového souboru.

## Stav platforem (1.20.7)

Samostatné verze služeb (od 15. 12. 2026). Stav k 17. 12. 2026: **produkce** aplikace/APK 1.20.6/12010, backend/web 1.20.10, Synthesis Control 1.20.17. **Lokálně připravený balíček vlny SYN-VLNA-2026-12-01** (Synthesis Updater, čeká na schválení Jiřího konkrétní verze, nenasazeno): aplikace/APK 1.20.7/12011; backend, web ani Control se tímto balíčkem nemění. Verdikt pro veřejnou betu **BLOCKED**; `freeCall` a `safetyExit` zůstávají vypnuté. Která kombinace spolu běží, říká manifest `verze-sluzeb.json`; podrobnosti v `docs/verze-sluzeb.md`.

- **Web, PWA, plain web i Android APK 1.20.7 beta** (versionCode
  12011) jsou jedna platforma — stejný obsah a chování, liší se jen
  rozložení. APK je tenký WebView obal nad stejnou aplikací
  (`bezpecne-se-samem-android`), ne starý nativní kód.
- **Stará APK 1.18.7 je stažená a nepoužívá se.** Známé vážné vady
  1.18.7 (audit na tabletu 11. 12. 2026): AND-004 slovenština
  způsobí ANR, AND-005 validátor AI odpovědí padá na Androidu,
  AND-006 chybí migrace uloženého AI modelu. Nový obal tyto vady
  nemá, protože běží stejný webový kód; živý test na zařízení
  a odborná revize přesto čekají, proto je APK beta/testovací.
  V APK je hlasový vstup záměrně vypnutý (bez RECORD_AUDIO)
  a passkey/Google přihlášení nejsou dostupné — účet e-mailem.
  Distribuce do obchodů (Uptodown/Aptoide/IzzyOnDroid) zatím ne.

## Historické tagy a commity (DOC-001/DOC-002)

Tagy na GitHubu se **nepřepisují**; místo toho platí tato evidence
(ověřeno přes GitHub konektor 13. 12. 2026, audit 1.18.20 část D):

- Verze **1.18.9–1.18.16 nemají vlastní commity** — jejich obsah
  přišel do `main` až v commitu 1.18.17 (`ea505f28`). Autoritou pro
  obsah verzí 1.18.9–1.18.16 jsou proto **nasazovací balíčky**
  jednotlivých verzí, ne Git historie.
- **Vadné tagy:** `v1.18.9`, `v1.18.10`, `v1.18.11`, `v1.18.12`,
  `v1.18.13` a `v1.18.16` všechny míří na commit 1.18.8
  (`d750aaaf`) a neoznačují kód své verze; `v1.18.14` a `v1.18.15`
  neexistují; `v1.18.8` míří na `b3035e6f`, ne na finální 1.18.8
  (`d750aaaf`). Tagy `v1.18.17`–`v1.18.20` míří správně.
- **Tagovací disciplína do budoucna:** tag `vX.Y.Z` se vytváří až
  po pushi finálního commitu dané verze a ověří se zpětným čtením,
  že míří na tento commit (exact SHA v zápisu vydání); jedna verze
  = jeden commit na `main` (nebo jasně označená řada) + jeden tag;
  když se verze vydává jen nasazovacím balíčkem bez commitu, tag se
  nevytváří a v changelogu se uvede, že autoritou je balíček a jeho
  SHA-256. Existující vadné tagy se nepřepisují ani nemažou bez
  výslovného rozhodnutí Jiřího.

## Licence

Kód projektu je vydaný pod licencí MIT — viz soubor `LICENSE`
(copyright 2026 Jiří Šár).

**Média a písničky:** licence MIT se na binární média automaticky
nevztahuje. Písničky vznikly v Suno AI z textů připravených pro
projekt na účtu Jiřího (`src/data/songs.ts`); ilustrace, obrázky,
tiskové listy (PDF) a loga sponzorů mají vlastní původ. V repozitáři
zatím **není** samostatný licenční soubor pro média a podmínky
použití výstupů Suno ani práva k ilustracím/logům nejsou v repu
doložené — stav je „nedořešeno" (nález DOC-011), ne „volné k použití".
Do vyjasnění se média mimo projekt nepoužívají a licence kódu se na
ně nerozšiřuje tvrzením v dokumentaci.

**Písmo:** Nunito a Nunito Sans jsou self-hostované woff2 subsety
z oficiálního repozitáře google/fonts pod licencí SIL Open Font
License 1.1 — plné znění je v `public/fonts/OFL-Nunito.txt`
a `public/fonts/OFL-NunitoSans.txt` (součást buildu i APK),
copyright a licence jsou zachované i v metadatech woff2 souborů.
