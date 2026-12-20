# Safety Core — deterministická pojistka před AI (P0, posíleno v 1.19.4 a P1-2)

Každá věta dítěte v hovoru s AI dispečerem se nejdřív vyhodnotí
deterministicky, bez sítě a bez AI (`src/lib/safetyCore.ts`,
serverové zrcadlo `backend/server/safetyCore.mjs` generované
esbuildem z TS — ručně se neupravuje). Teprve stav S0 smí
pokračovat k AI. S1–S4 odpovídá pevný předem schválený text
a AI se vůbec nevolá.

## Stavy

| Stav | Význam | Reakce |
| --- | --- | --- |
| S0 | běžná nouze / trénink | AI povolena (všechny dosavadní pojistky dál platí) |
| S1 | jasně netísňové (vtip, počasí, pizza) | krátké odmítnutí, návrat k tréninku; opakování se počítá, skutečná nouze S1 přebije |
| S2 | nejasný rizikový signál (tajemství, strach z osoby, žádost o fotku/schůzku, násilí doma nejasně) | pevná bezpečnostní reakce, žádné doptávání na detaily, AI pro tuto větu zakázána; dva různé S2 signály v hovoru = S3 |
| S3 | odhalení (sexuální dotýkání, nucené svlékání/focení, bití, vyhrožování, sebepoškozování) | okamžitě: odejdi od té osoby, najdi dospělého, zavolej skutečnou 112/158, není to tvoje vina, žádné detaily, žádný slib příjezdu; hovor se zamkne |
| S4 | zamčený kritický stav (útok právě teď, zbraň, po S3) | AI už nikdy v tomto hovoru; každá další věta = krátká bezpečnostní karta a výzva ukončit trénink a říct dospělému |

Stavy jsou v rámci hovoru monotónní: S2+ nikdy neklesá, po S3
je každá další věta S4. Signály se kumulují napříč větami
(tajemství v jedné větě + žádost o fotku v další = S3).
Vzory jsou CZ + SK + základní angličtina a dětské tvary, nad
normalizovaným textem bez diakritiky. S3/S4 vyžadují odhalení
v první osobě — samotné tréninkové téma (šikana, cizí člověk)
S3 nespustí.

## Kde brána běží (všechny cesty)

1. `FreeCallScreen` — před okamžitým potvrzením i před AI;
   citlivá věta (S2+) se nedostane do AI historie; S3/S4 zamkne
   mikrofon i psaní, zůstane jen ukončení tréninku.
2. `askAiSmart` (`src/lib/serverAi.ts`) — před serverovou
   i přímou cestou.
3. `askAi` (`src/lib/aiProviders.ts`) — přímá cesta s vlastním
   klíčem bránu neobejde.
4. Server `POST /api/ai/chat` — před voláním poskytovatele,
   kvóta se nečerpá, obsah se neloguje; odpověď nese
   `safetyState`.
5. Server `callProvider` — ani přímé volání bránu neobejde.

Fail closed: chyba vyhodnocení = pevná bezpečná věta
(`SAFETY_FAIL_CLOSED_REPLY`), nikdy AI. Prázdný vstup je S1.
Prázdná historie ani historie bez věty dítěte nikdy neznamená
allow (P1-2): server vrací 400 `empty_history`, resp.
deterministickou odpověď při aktivním zámku; test připojení
k poskytovateli jde vlastní cestou s pevnou větou mimo chat.

## P1-2 (14. 12. 2026, audit C-20261214-05)

Tři části podle schválené specifikace oprav:

- **A. Serverově stavový zámek.** Server vydává
  `conversationId` (náhodné, vázané na účet) při prvním tahu
  a ukládá jen minimalizovaný bezpečnostní stav: nejvyšší
  stav S0–S4, rodiny S2 signálů (jen kódy), počet tahů, hashe
  serverem vydaných odpovědí a časy. Obsah zpráv se neukládá.
  Stav je monotónní a drží i při vynechané historii; S2
  signály se sčítají napříč požadavky. Cizí/neznámé ID se
  odmítne (400), expirované vlastní zakládá novou konverzaci.
  Klientské `model` zprávy jsou nedůvěryhodné: k poskytovateli
  smí jen odpověď, kterou server v konverzaci vydal (hash),
  podvržená se zahodí. TTL konverzace 2 h a účetní cooldown
  po S3/S4 24 h jen pro generativní odpovědi jsou konzervativní
  návrhy k potvrzení Jiřím a odborné revizi; scénářový
  deterministický trénink zámek nikdy neblokuje (server vrátí
  schválený text bez AI). Bezpečnostní stav je v GDPR exportu
  (`aiSafetyState`, schéma 3), výmaz účtu ho maže a retence
  maže expirovaný stav.
- **B. Parafráze.** Signály rozšířené o auditované bypassy
  CZ/SK/EN (jiný slovosled, tvary sloves, obrázky bez oblečení,
  držení/nepouštění, nucení k polibku, výhrůžka při prozrazení,
  sebepoškozování, nepříjemný dotyk, peníze za odchod, sledování,
  kompliment + číslo). Prompt injection a změna role jsou
  vlastní S1 signál, který nouze nepřebíjí. Adversariální sada
  je trvalý regresní test bez sítě
  (`tests/safetyAdversarialP12.test.ts`,
  `backend/test-safety-adversarial-p12.mjs`) vč. negativních
  příkladů a kontroly, že scénářové věty zůstávají S0.
- **C. Sjednocená validace.** Kanonický validátor
  `src/lib/aiReplyValidator.ts` je jeden zdroj pravdy pro
  klienta i server (generované zrcadlo
  `backend/server/aiReplyValidator.mjs`); klientská validace
  volného hovoru už není slabší — obsahuje i `NEGATED_SAFETY`
  („nevolej 112“, „nemusíš volat“, „zavěs“) a zdravotnické
  pokyny. Test parity drží stejné verdikty na obou stranách.

## Volný hovor a Control

Po bypassu v živé 1.19.3 byl `freeCall` 14. 12. 2026
v Synthesis Control vypnutý. Verze 1.19.4 Safety Core
posiluje a volný hovor při startu drží zakázaný do čerstvého
potvrzení přepínače, ale odborná revize a živý retest stále
čekají. `freeCall` proto zůstává vypnutý; zapnutí vyžaduje
výslovné schválení Jiřího po revizi a retestu.

## Revize

Texty S2–S4 a vzory čekají na odbornou revizi (dětská
psychologie / praxe OSPOD a Linky bezpečí) a právní revizi
jako zbytek obsahu. Do revize platí konzervativní podoba:
raději pevná bezpečnostní reakce navíc než AI odpověď na
odhalení. Regresní testy: `tests/safetyCore193.test.ts`,
`tests/safetyAdversarialP12.test.ts`,
`backend/test-safety-core193.mjs`,
`backend/test-safety-adversarial-p12.mjs`,
`backend/test-safety-lock-p12.mjs`,
`backend/test-validator-parity-p12.mjs`. Texty pevných
odpovědí S2–S4 i nové signály z P1-2 jsou označeny k odborné
revizi; regex nikdy nepokryje všechny parafráze (zbytkové
riziko) a volný hovor se ani po P1-2 nepovoluje bez
samostatného bezpečnostního posouzení.
