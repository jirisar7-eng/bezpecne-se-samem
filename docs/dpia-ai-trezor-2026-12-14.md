# DPIA — AI dispečer a šifrovaný trezor (návrh)

Datum: 14. 12. 2026 (Europe/Prague). Verze: návrh 2026-12-14.
Stav: **DRAFT — neprošlo odbornou ani právní revizí.** Tento dokument
je podklad pro posouzení vlivu podle čl. 35 GDPR, ne důkaz, že je
zpracování v souladu s GDPR. Před zapnutím `freeCall`, `vault` nebo
rozšířené synchronizace pro veřejnost musí DPIA zkontrolovat
advokát/DPO a odborník na ochranu dětí; zbytkové vysoké riziko =
předchozí konzultace s ÚOOÚ podle čl. 36 GDPR.

## 1. Proč DPIA (čl. 35 odst. 1 a 3 GDPR, seznam ÚOOÚ)

Zpracování se týká dětí (zranitelní subjekty), hlasových/textových
vstupů dítěte do AI, možných údajů o zdraví a adresy v krizové
kartě a nové technologie (generativní AI, E2E trezor). I když
rozsah zatím není „velký“ ve smyslu čl. 35 odst. 3, kombinace
dítě + AI + citlivý kontext zakládá pravděpodobné vysoké riziko;
DPIA se proto dělá dobrovolně a před spuštěním, ne zpětně.
Zdroj: ÚOOÚ, Seznam druhů operací zpracování (ne)podléhajících
požadavku na DPIA (verze 1.0):
https://uoou.gov.cz/media/profesional/seznam-operaci-zpracovani-nepodlehajicich-pozadavku-na-dpia.pdf

## 2. Systematický popis zpracování (čl. 35 odst. 7 písm. a)

| Oblast | Údaje | Účel | Právní základ | Příjemci/zpracovatelé |
|---|---|---|---|---|
| Účet rodiče | e-mail, hash hesla, passkey veřejný klíč, verze podmínek, čas prohlášení zákonného zástupce | přihlášení, správa souhlasů | čl. 6 odst. 1 písm. b) | server projektu |
| Serverová AI (scénářová) | redigovaný text hovoru bez jména/telefonu/e-mailu; adresa na serverové cestě redigovaná | cvičný dispečer | souhlas zákonného zástupce, čl. 6 odst. 1 písm. a), čl. 8 | poskytovatel AI podle nastavení (viz ai-informace.html) |
| Volný hovor AI | volný text/hlas dítěte | volný trénink | souhlas zákonného zástupce | **vypnuto** (`freeCall:false`), do revize se nezapíná |
| Bezpečnostní stav Safety Core (P1-2) | nejvyšší stav S0–S4 konverzace, rodiny S2 signálů (jen kódy), počet tahů, hashe serverem vydaných odpovědí, časy; účetní cooldown po S3/S4. **Obsah zpráv se neukládá** | monotónní zámek proti obejití vynecháním historie; cooldown jen pro generativní odpovědi, scénářový trénink neblokuje | souhlas zákonného zástupce se serverovou AI + ochrana dítěte (k právní revizi) | server projektu; TTL konverzace 2 h, cooldown 24 h (návrhy k potvrzení), export `aiSafetyState`, výmaz s účtem |
| Synchronizace | profily, pokrok, nastavení, vlastní situace | sync mezi zařízeními rodiče | souhlas zákonného zástupce | server projektu |
| E2E trezor | ciphertext záznamů (API klíče, záznamy hovorů, koncepty), metadata párování | sync citlivých dat bez čitelnosti pro server | souhlas zákonného zástupce | server vidí jen ciphertext |
| Statistiky | anonymní souhrny, zdroj návštěvy bez IP/UA/ID zařízení | měření návštěvnosti | oprávněný zájem / souhlas pro denní otisk IP | veřejné součty, práh k=5 |
| Dobrovolníci | e-mail účtu, verze+otisk kodexu/dohody, čas souhlasu, HMAC otisk IP, školení, záznam o ověření totožnosti (bez kopie dokladu) | správa přístupů podle role | smlouva/souhlas, čl. 6 odst. 1 písm. a)/b) | koordinátor, admin |

Dítě nemá účet ani login; souhlasy uděluje dospělý zákonný
zástupce. Věk vlastního souhlasu dítěte: ČR 15 let (§ 7 zákona
č. 110/2019 Sb.), SR 16 let (§ 15 zákona č. 18/2018 Z. z.),
čl. 8 GDPR. Evidence souhlasu: kdo (účet), co (druh), kdy, verze
textu, jazyk, země, role zákonného zástupce a prohlášení
(`consent_records`); odvolání je stejně snadné jako udělení a
okamžitě maže sync dokumenty, resp. celý trezor.

## 3. Nezbytnost a přiměřenost (čl. 35 odst. 7 písm. b)

- Výchozí stav je lokální v zařízení; na server jde jen se
  souhlasem a jen to, co funkce potřebuje (minimalizace, čl. 5).
- AI dostává redigovaný vstup; jméno, telefon a e-mail se
  redigují, adresa je na serverové cestě redigovaná přísněji,
  dokud Jiří po odborné revizi nerozhodne jinak.
- Trezor: server obsah číst neumí (E2E šifrování frází rodiče);
  session tokeny, PIN, reset tokeny, passkey klíče a povolení
  skutečného volání se nesynchronizují nikdy.
- Dobrovolníci nemají přístup k dětským datům ani ke kontaktu
  s dítětem; role vidí jen počty / podněty bez kontaktu /
  tickety dospělých podle RBAC.

## 4. Rizika pro práva a svobody (čl. 35 odst. 7 písm. c)

| # | Riziko | Dopad | Pravděp. | Opatření (stav) |
|---|---|---|---|---|
| R1 | AI řekne dítěti škodlivou/nesprávnou radu nebo si vymyslí kontext | vysoký | střední | Safety Core, validace výstupu, fallback, zákaz „pomoc už jede“, `freeCall` vypnutý do revize a retestu |
| R2 | Dítě v hovoru odhalí zneužívání; AI reaguje špatně nebo se ptá na detaily | vysoký | nízká–střední | pojistky Safety Core (neptat se na detaily, odkázat na dospělého a 112/158), adversariální testy; **odborná revize ochrany dětí chybí** |
| R3 | Únik adresy/identity dítěte k AI poskytovateli nebo do logů | vysoký | nízká | redakce před odesláním, payload se neloguje, statistiky bez IP/UA |
| R4 | Poskytovatel AI trénuje na vstupech / drží retenci | střední | nízká | smluvní zákazy trénování a retence zdokumentované v ai-informace.html; ověřit při každé změně poskytovatele |
| R5 | Ztráta fráze trezoru = nevratná ztráta dat; slabá fráze = prolomení ciphertextu | střední | střední | recovery kód, varování v UI, trezor výchozí vypnutý |
| R6 | Dobrovolník zneužije přístup (kontakt s dítětem, únik kontaktů) | vysoký | nízká | zákaz soukromého kontaktu, RBAC nejmenší přístup, školení 12 měs., ověření totožnosti moderator/admin, audit bez obsahu, okamžité odebrání role |
| R7 | Souhlas udělený dítětem místo rodiče | střední | nízká | účet jen pro dospělého, prohlášení zákonného zástupce, evidence, žádný dětský login; přiměřené úsilí o ověření podle čl. 8 odst. 2 |
| R8 | Profilování dítěte ze statistik/pokroku | střední | nízká | jen anonymní souhrny, práh k=5, žádná reklama ani cookies třetích stran |

## 5. Opatření a záruky (čl. 35 odst. 7 písm. d)

Technická: redakce, Safety Core fail-closed, feature flagy
vynucené na serveru, E2E trezor, hash hesel, HMAC otisky IP
místo IP, audit logy bez obsahu, retence ticketů 12 měsíců,
export a výmaz účtu s reauth.
Organizační: kodex a e-smlouva dobrovolníka s evidencí verze a
otisku, školení podle role s expirací, ověření totožnosti pro
role s osobními údaji, zákaz soukromého kontaktu s dítětem,
ohlašovací povinnost koordinátorovi, akutní nebezpečí 112.

## 6. Zbytkové riziko a rozhodnutí

Zbytkové riziko pro volný hovor a citlivý obsah zůstává
**vysoké, dokud neproběhne odborná revize** (ochrana dětí,
zdravotnictví, speciální pedagogika) a živý retest. Proto:
`freeCall`, `vault` a `extendedSync` zůstávají vypnuté, citlivé
moduly se nezveřejňují a tento návrh DPIA se neoznačuje za
schválený. Další kroky: (1) advokát/DPO revize DPIA a podmínek,
(2) odborná revize Safety Core a obsahu, (3) rozhodnutí o adrese
v AI, (4) případná konzultace ÚOOÚ podle čl. 36, (5) pravidelná
revize DPIA při změně zpracování (čl. 35 odst. 11).

## Zdroje (ověřeno 14. 12. 2026)

- GDPR, nařízení (EU) 2016/679, čl. 5–8, 25, 32, 35, 36 (EUR-Lex):
  https://eur-lex.europa.eu/legal-content/CS/TXT/HTML/?uri=CELEX:32016R0679&from=CS
- § 7 zákona č. 110/2019 Sb. (souhlas dítěte od 15 let) a § 15
  zákona č. 18/2018 Z. z. (16 let):
  https://www.ozpdp.sk/en/documents/slovak-legislation?view=reader&tab=other&id=10
- ÚOOÚ, seznam operací (ne)podléhajících DPIA:
  https://uoou.gov.cz/media/profesional/seznam-operaci-zpracovani-nepodlehajicich-pozadavku-na-dpia.pdf
- Ministerstvo vnitra ČR, výkladové stanovisko k novele zákona
  o dobrovolnické službě a dětskému certifikátu (účinnost
  1. 1. 2027; týká se přímého a pravidelného kontaktu s dětmi):
  https://mv.gov.cz/documents/stanovisko-mv-k-novele-zakona-o-dobrovolnicke-sluzbedetsky-certifikat-2
- Rada Evropy, Child safeguarding policy:
  https://rm.coe.int/child-safeguarding-policy-children-s-rights-division-22-may-2018-as-up/16808c8b91
