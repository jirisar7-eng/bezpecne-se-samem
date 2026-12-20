# Bezpečně se Samem — seznam změn

## 1.20.10 beta — 2026-12-20

- V prosinci se na Domově ukazuje klidné vánoční připomenutí bezpečí u svíčky česky i slovensky: svíčku zapaluje a zhasíná jen někdo dospělý, plamen patří daleko od hořlavých věcí a když něco kouří nebo hoří, dítě jde dál a zavolá někoho dospělého
- Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují
- Android aplikace (APK) 1.20.10 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem

## 1.20.9 beta — 2026-12-18

- Účet rodiče (Synthesis ID) je srovnaný se společným kontraktem projektů se Samem: přihlášení je bez PINu a bez PINu se neukazuje e-mail rodiče, správa účtu (souhlasy, synchronizace, zařízení, heslo, data, trezor, odhlášení) je za PINem a licence je ke čtení bez PINu
- Nově v účtu: seznam přihlášených zařízení napříč aplikacemi se Samem, odhlásit ostatní zařízení, odhlásit všude včetně tohoto zařízení a změna hesla (nové heslo aspoň 12 znaků, ostatní zařízení se odhlásí). Seznam zařízení a změna hesla běží přes společný účet Synthesis ID a dokud není na serveru zapnutý, aplikace to poctivě řekne
- Export celého účtu a smazání celého účtu se přesunuly ze Šifrovaného trezoru do Data účtu; trezor si nechává svůj souhlas a šifrování. Nová hesla při registraci a resetu mají aspoň 12 znaků, přihlášení se starším kratším heslem dál funguje
- Obrazovka PINu a účet rodiče jednotně vykají a slovenské texty účtu jsou opravené jako celé věty; stav účtu rozlišuje načítání, offline a vypršené přihlášení od nepřihlášení
- Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují

## 1.20.8 beta — 2026-12-18

- Rodičovská sekce je srovnaná se společným základem projektů se Samem: účet se jmenuje Účet rodiče (Synthesis ID) česky i slovensky, skupina ve Více se jmenuje Pro rodiče a kategorie nastavení jsou Výuka, Volání a AI, Zvuk, jazyk a vzhled, Dítě a rodina, Zabezpečení a data a Aplikace
- Rodičovský PIN zamyká jen citlivé věci: průvodce rodičů už nezamyká Zvuk a hovor ani Vzhled a barvy, rozcestník Nastavení a soukromí v nápovědě jsou bez PINu a texty průvodce popisují zámek podle skutečnosti. Přehled pokroku zatím zůstává za PINem
- Aktualizace Android aplikace jdou bez PINu — kontrola, stažení i instalace v Nastavení → Aplikace → Aktualizace; ověření otisku SHA-256 a systémová instalace s Google Play Protect platí dál a žádná aktualizace není vynucená
- Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují
- Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem

## 1.20.7 beta — 2026-12-17

- Synthesis Updater: aktualizace Android aplikace jen v rodičích za PINem podle společného kontraktu metadat (vlna SYN-VLNA-2026-12-01) — co je nového CZ/SK, velikost stažení, průběh s procenty a zrušením, ověření SHA-256 a vysvětlená systémová instalace s Google Play Protect; dítě aktualizaci nespouští, žádná vynucená aktualizace, žádné údaje o dítěti v dotazu na verzi
- Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují
- Android aplikace (APK) 1.20.7 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem

## 1.20.6 beta — 2026-12-17

- Hlas dispečera přechází na nový model gemini-3.8-flash-tts, protože starý model 18. 12. 2026 končí; při chybě se použije úspornější model a potom systémový hlas zařízení, takže trénink dál mluví
- Opravená záloha AI poskytovatele, která mířila na ukončený model, a slovenská navigace (Viac, Hlavné menu a titulky obrazovek)
- Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují
- Android aplikace (APK) 1.20.6 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem

## 1.20.5 beta — 2026-12-16

- Při prvním spuštění se Sam zeptá na věkovou kategorii (předškolní s dospělým, školní, dospělý nebo senior, lze přeskočit) a obrázky Sama se kategorii přizpůsobí; předškolní úroveň zůstává jen s dospělým, bez volné AI a bez skutečného volání
- Obrazovka se správně odsazuje od stavového řádku a výřezu displeje (safe-area) na webu, v PWA i v APK; stavový řádek v APK je tmavší šedý se světlými hodinami a ikonami, aby byl čitelný
- Menu lze zavřít klávesou Escape a ovládání klávesnicí má viditelný fokus; při nastavení omezeného pohybu v systému aplikace omezí animace (reduced-motion)
- Tahák s důležitými čísly a údaji lze vytisknout; tisková podoba je přehledná a bez ovládacích prvků aplikace
- Opravená otázka dispečera v tréninku tísňových hovorů, aby odpovídala postupu skutečného hovoru a nemátla dítě
- Bezpečnostní události (safety-event) se ukládají do trvalé fronty v zařízení a odešlou se, jakmile je připojení; při výpadku sítě se neztratí
- Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují
- Android aplikace (APK) 1.20.5 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem

## 1.20.4 beta — 2026-12-15

- Bezpečnostní opravy po nezávislém auditu: vypnutý volný hovor teď vynucuje i server (nejen aplikace), bezpečnostní pojistka Safety Core má serverový zámek a časovou pauzu po rizikovém sdělení, výmaz účtu a GDPR export jsou úplnější, převod profilů mezi organizacemi je vypnutý do právní revize a odkazy v ověřovacích e-mailech jsou absolutní a časově omezené
- Domov má nahoře sekci Bezpečí a pomoc a vlastní dlaždici Trénink tísňových hovorů, aby bylo to nejdůležitější hned po ruce
- Naučné moduly a vzdělávací světy: odpovědi se míchají (správná už není vždy první), světy jsou vidět přímo v aplikaci, po špatné odpovědi je druhý pokus bez trestu, opakování se plánuje po 1, 3 a 7 dnech bez sérií a trestů, předškolní úroveň je vynuceně jen s dospělým a dospělý/senior režim má důstojný tón; deset ilustrací, které mohly zkreslit odpověď, nahrazuje přesný vizuál
- Registrace rodiče: kontrola e-mailu upozorní na překlep v doméně (jen návrh opravy) a ověří, zda doména přijímá poštu; existenci schránky dál prokazuje až ověřovací odkaz
- Našeptávač adresy na krizové kartě je výchozí vypnutý a zapne ho jen rodič svým souhlasem; teprve pak se rozepsaný text posílá přes náš server službě Geoapify. Bez zapnutí i bez služby funguje ruční zadání adresy jako dřív
- Dobrovolníky schvaluje administrátor a administrace Synthesis Control je rozdělená do kategorií včetně sekce Dobrovolníci
- Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují
- Android aplikace (APK) 1.20.4 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem

## 1.20.3 beta — 2026-12-14

- Učení je přímo na Domově: pokračování učení, naučné moduly a vzdělávací světy jsou hned po ruce a Domov přitom zůstává krátký a přehledný.
- Dokumenty a smlouvy jsou jen na webu česky i slovensky (podmínky, ochrana osobních údajů, cookies, informace o AI, provozovatel, dobrovolníci a e-smlouva); v aplikaci jsou na ně jen přehledné odkazy, takže se texty nezdvojují.
- Dobrovolníci: kodex, e-smlouva s evidencí souhlasu a administrace s přístupem podle role (RBAC); žádná role neopravňuje ke soukromému kontaktu s dítětem.
- Ochrana dětí a soukromí: při registraci rodič výslovně prohlašuje, že je dospělý rodič nebo zákonný zástupce, a souhlas se eviduje s verzí podmínek, jazykem a zemí; přístupnost je posílená podle WCAG (ovládání klávesnicí, viditelný fokus, čtečky a kontrast).
- Všech 36 naučných aktivit má vlastní obrázek se Samem, který funguje offline v PWA i APK; volitelně lze v nastavení zvolit piktogramy ARASAAC, nebo obrázky vypnout.
- Aplikace je menší a rychlejší: sekundární obrazovky se načítají líně (code-splitting) a písmo Nunito je součástí aplikace (self-host), takže se nenačítá z Google Fonts a funguje offline; adresa provozovatele je na webu chráněná před automatickým sběrem a zobrazí se až po kliknutí.
- Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují.
- Android aplikace (APK) 1.20.3 beta (versionCode 12007) je stejná aplikace jako web a PWA v tenkém Android obalu; stará APK 1.18.7 je stažená. Volný hovor zůstává vypnutý do odborné revize a živého retestu. Odborná revize stále čeká.

## 1.20.2 beta — 2026-12-14

- Domov je kratší a přehlednější a rozložení obrazovek je opravené, aby se hlavní věci vešly bez zbytečného posouvání.
- V sekci Více jsou běžné věci dostupné bez PINu; citlivé věci dál chrání rodičovský PIN.
- Nastavení je kompaktní rozcestník podle témat místo rozbaleného seznamu, každé téma má vlastní stránku.
- Android aplikace (APK) 1.20.2 beta (versionCode 12006) je stejná aplikace jako web a PWA v tenkém Android obalu; stará APK 1.18.7 je stažená. Volný hovor zůstává vypnutý do odborné revize a živého retestu. Odborná revize stále čeká.

## 1.20.1 beta — 2026-12-14

- Při zapnutí aplikace se střídá Sam v pěti podobách (základní, hasič, policista, zdravotník, operátor) jako decentní loading s jednotnou lištou; mimo klidný režim jako krátká loop animace, v klidném režimu a při omezeném pohybu statický obrázek. Obrázky i animace fungují offline.
- Opravy z QA na tabletu (C-20261214-03): ikona APK ve všech hustotách obrazovky (na některých launcherech byla prázdná), tlačítko Další v naučném modulu drží nad spodní navigací i na šířku a rozpracovaný krok modulu se po opuštění obnoví, špatné číslo před správným se počítá do hodnocení (odznak Bez chyby se pak neudělí), karta Režim podle potřeb vede do úpravy profilu za PINem, hero ilustrace Domova se neořezává, uvnitř APK se nenabízí volba web/PWA/APK a texty rozlišují režim učení Školní od zatím neexistující školní správy tříd a žáků.
- Opravy z auditu APK: bezpečnější Android obal (přesný původ stránky pro polohu a nativní most, omezené stahování a exporty, ověření podpisu aktualizace), volný hovor zůstává vypnutý do odborné revize a živého retestu, opravené texty webu CZ+SK a přístupnost. Odborná revize stále čeká.

## 1.20.0 beta — 2026-12-14

- Plná synchronizace: rozšířená synchronizace omalovánek a stavu průvodců a šifrovaný trezor API klíčů, záznamů hovorů a konceptů (samostatná fráze, recovery kód, párování zařízení). Přepínače trezoru a rozšířené synchronizace jsou výchozí vypnuté do revize
- GDPR export celého účtu a smazání účtu s opětovným ověřením; po smazání jen anonymní souhrny, prahování malých skupin k=5, agregace událostí po 90 dnech, retence ticketů 12 měsíců
- Bez horní věkové hranice; profily podle potřeb včetně předškolního s dospělým a důstojného dospělého/senior režimu
- Nové naučné moduly První věta, Bezpečný domov a bezpečné místo, Emoce, hranice a říct si o pomoc — obsah čeká na odbornou revizi
- Volný hovor zůstává dočasně vypnutý
- Android aplikace (APK) 1.20.0 beta (versionCode 12001) jako tenký obal nad stejnou aplikací: platforma android do Controlu/licencí, aktualizace proti serverovému /api/version, exporty do Stažených a tisk nativně; hlasový vstup v APK záměrně vypnutý, passkey/Google v APK nedostupné. Stará APK 1.18.7 je stažená

## 1.19.4 beta — 2026-12-14

- Volný hovor je dočasně vypnutý pro všechny. Bezpečnostní pojistka Safety Core je posílená o další dětské formulace ubližování, dotýkání a lákání dítěte: rizikové sdělení se zpracuje pevnou odpovědí bez AI a hovor se zamkne. Odborná revize a živý retest stále čekají, proto volný hovor zůstává vypnutý a jeho bezpečnost není prokázaná

- Volný hovor je při startu aplikace zakázaný, dokud server čerstvě nepotvrdí jeho zapnutí; bez ověření přepínače se raději zavře. Scénáře a ostatní trénink dál fungují

## 1.19.3 beta — 2026-12-14

- Vypnuté funkce jsou teď vidět hned: když správce dočasně vypne volný hovor, podněty, registraci, serverovou AI nebo synchronizaci, příslušná karta, řádek nebo tlačítko zešedne a hned u něj stojí, že je funkce dočasně vypnutá kvůli údržbě. Dřív se to uživatel dozvěděl až po kliknutí. Výmaz účtu, odvolání souhlasu a export dat zůstávají dostupné i při vypnuté funkci

- Zabezpečení a spolehlivost po nezávislém auditu kódu: přísnější anonymizace a kratší uchování odeslaných záznamů hovorů, bezpečnější obnova databáze, limity a časové limity serverové AI i přes tělo odpovědi a produkční pojistka přepínačů funkcí, která při chybějící konfiguraci citlivé funkce raději zavře

- Bezpečnostní pojistka volného hovoru: když dítě naznačí, že mu někdo ubližuje nebo se ho dotýká, aplikace okamžitě bez AI řekne, ať odejde od té osoby, najde dospělého a zavolá skutečnou 112 nebo 158, a že to není jeho vina. Na detaily se nikdy neptá

## 1.19.2 beta — 2026-12-13

- Další trénink je teď vlastní sekce přímo na Domově a záložka v Situacích je zrušená: jen tréninkové aktivity ve skupinách Volání a pomoc, Poznej a pamatuj si a Příběhy, každá s vlastní tematickou ikonou a barevnou kartou; na tabletu a počítači jsou karty ve dvou sloupcích. Moje odznaky se přesunuly do Profilů a Písničky se Samem i Vybarvování se Samem do sekce Více (na Domově zůstávají). Vánoční girlanda už nepřekrývá nadpis ani obsah
- Slovenský web teď otevírá aplikaci rovnou slovensky: odkazy ze slovenských stránek nesou jazyk a aplikace si ho zapamatuje i po obnovení a bez internetu. Český web stejně tak otevírá češtinu a ruční změna jazyka v nastavení dál platí
- Přímý odkaz do Účtu rodiče je spolehlivější: účet otevře jen platný odkaz, PIN brána zůstane i po obnovení stránky a po přechodu na novou verzi a neplatný parametr v adrese účet neotevře ani PIN neobejde
- Aktualizace aplikace je bezpečnější: nová verze se stáhne na pozadí a přepne se až kompletní, nikdy uprostřed hovoru, tréninku ani na PIN bráně účtu. Když se přechod nepovede, běží dál funkční verze a aktualizaci nabídne tlačítko místo opakovaného obnovování
- Oprava přepínačů funkcí: vypnutí funkce v administraci Synthesis Control se spolehlivě projeví v aplikaci i na serveru, který vypnutou funkci odmítne i přímým požadavkem. Server se Controlu ptá nejdřív vnitřní adresou a veřejnou má jako zálohu; při výpadku Controlu platí poslední ověřený stav a citlivé funkce (registrace a serverová AI) se po jeho vypršení raději zavřou. Administrace ukazuje potvrzený stav, čas synchronizace a rozpor místo neuložené změny

## 1.19.1 beta — 2026-12-13

- Ikony jsou přepracované do jednotného duotónového stylu: všech 23 scénářů má vlastní tematickou ikonu místo emoji, navigace má domeček a mřížku, kategorie a piktogramy odpovědí jsou sjednocené
- Administrace Synthesis Control je přepracovaná: přehledové karty, přepínače funkcí jako vypínače a tabulka licenčních klíčů, která se na mobilu skládá do karet bez lámání textu
- Přepínače funkcí ze Synthesis Controlu platí hned: aplikace je načítá při startu, návratu do popředí, připojení k síti i každých 15 minut a funkce je zapnutá, jen když ji povolují server i Control. Vypnutý volný hovor se nenabízí a vypnutá registrace se v účtu rodiče nenabízí, server ji odmítne taky
- Rodič může za PINem odeslat všechny záznamy hovorů na server k vylepšení odpovědí dispečera — jen po náhledu, s výslovným souhlasem a anonymizované bez jména profilu, přesných časů, telefonu, e-mailu a adresy. Záznamy vidí jen administrátor a mažou se nejpozději po 180 dnech
- Uvítání dispečerů se už neopakuje: v hovoru je jméno a linka jen jednou, například Dobrý den, tísňová linka 112, tady Sam. Co se stalo? Platí pro všechny čtyři dispečery v češtině i slovenštině
- Dispečer reaguje hned jako skutečný: po tvé větě se okamžitě ukáže potvrzení, odpovídá krátkými větami a přímou otázkou bez dlouhého vysvětlování a větu mimo nouzi krátce odmítne a vrátí tě k tréninku

## 1.19.0 beta — 2026-12-13

- Administrace přepínačů funkcí: administrátor může v nastavení Rodič a účet zapínat a vypínat funkce pro všechny uživatele, citlivé funkce jen po výslovném potvrzení a každá změna se zapisuje do audit logu. Východ Je to skutečné je připravený, ale zatím vůbec neaktivní a výchozí vypnutý
- Automatický bezplatný klíč instalace: při prvním spojení se serverem si aplikace sama zdarma aktivuje pseudonymní klíč edice COMMUNITY pro službu Synthesis Control, která spravuje přepínače funkcí všech aplikací Synthesis. Server dostane jen náhodné číslo instalace a verzi aplikace — žádné údaje dítěte ani polohu; země se posílá jen tehdy, když ji rodič výslovně zvolí na stránce Licence, kde jde klíč i vypnout a smazat v zařízení i na serveru. Bez spojení aplikace funguje dál jako dosud a základní funkce klíč nikdy neblokuje
- Licence zdarma: Bezpečně se Samem je pro rodiče a veřejnost zdarma bez registrace (edice COMMUNITY, 0 Kč) a školy, školky, kroužky i sponzoři můžou dostat bezplatnou partnerskou licenci (GRANTED_PARTNER, 0 Kč). Zdrojový kód zůstává pod licencí MIT. Partnerská licence školní režim jen připravuje a opravňuje — školní režim zatím neexistuje a zapne se, až bude funkce hotová a globálně povolená přepínačem funkcí; skutečné volání navíc vždy jen s povolením rodiče a zatím není aktivní. Znění licencí čeká na právní revizi
- Otázky a odpovědi všech 23 situací jsou přepracované do větveného hovoru: co se stalo, vlastní bezpečí, kde, stav podle toho, co dítě vidí — vždycky jde poctivě říct i Nevím — pokyn dispečera podle situace a uklidnění. Žádná odpověď o stavu není past a špatná volba není prohra, dispečer dítě jemně vrátí na bezpečnou cestu. U šikany se nejdřív říká dospělému, 158 je pro nebezpečí právě teď a Linka bezpečí 116 111 je informace pro radu. Obsah dál čeká na odbornou revizi
- Rozhodovací příběhy jsou přepracované: příběh se větví podle tvých voleb, riziková volba ukáže následek a jemně tě vrátí na bezpečnou cestu, žádná volba není prohra. Každý příběh má ikonu situace, pokrok ve třech krocích a na konci výukovou kartu Pamatuj si
- Obrazovka hovoru scénáře je nová podle varianty Bublina: dispečer s avatarem a odznakem linky nahoře, otázka v řečové bublině s tlačítkem Přečíst otázku, odpovědi s piktogramem a předčítáním, tlačítka Nevím, co říct, Bojím se a Můj tahák i tečky pokroku jsou vidět bez posouvání. Jméno dispečera je jen jednou a Ukončit trénink zůstává nahoře


## 1.18.23 beta — 2026-12-13

- Editor omalovánek je na mobilu kompaktní: obrázek nahoře, jedna řada barev a jedna řada nástrojů dole bez posouvání, vlastní barva, uložení a tisk jsou pod tlačítkem Další. Ťuknutí přesně na linku najde nejbližší plochu a koruna stromu u Sama na procházce se vybarví celá jedním ťuknutím
- Záznamy hovorů jsou snadno k nalezení: ve Více hned nahoře pod účtem rodiče a odkaz na ně je i v nastavení AI dispečera

## 1.18.22 beta — 2026-12-13

- Jedna ikona na ploše: aplikace i web mají stejnou identitu PWA, takže instalace z webu nevytváří druhou aplikaci „Se Samem" a nové verze nahradí původní ikonu místo kupení dalších. Návod na instalaci pozná už nainstalovanou aplikaci a vysvětluje, jak poznat správnou ikonu a odstranit duplicity bez ztráty dat
- Nové omalovánky: 39 pořádných linkových obrázků (Sam, hasiči, zdravotníci, policie, bezpečí doma i venku, zvířata, Vánoce) místo jednoduchých geometrických tvarů a celostránkový editor přizpůsobený zařízení — na mobilu na výšku je paleta dole, na šířku, tabletu a počítači vedle obrázku. Vybarvuje se ťuknutím do plochy, nechybí guma, zpět a vpřed, vlastní barva, přiblížení s posunem, uložení obrázku a tisk prázdné i vybarvené omalovánky; rozdělaná se ukládá do zařízení
- Sam je teď všude jeden pejsek: v seznamu situací, hodnocení i na Cestě pokroku místo dřívějšího lidského maskota a Operátor Sam 112 v hovoru má headset. Na Domově je nový obrázek Sama před hasičskou stanicí, nemocnicí a policejní stanicí
- Situace Požár a Někdo nereaguje mají nové ilustrace místo jednoduchých obrázků; ostatní situace je dostanou postupně ve stejném stylu. Emoji v nadpisech nahradily jednotné ikony
- Nová Cesta pokroku v Profilech dětí: místo šedých koleček ilustrovaná pěšinka se Samem, hasičskou stanicí, nemocnicí a policejní stanicí. Zastávky se rozsvěcují hvězdičkou podle zvládnutých situací, další zastávka je zvýrazněná a Sam se posouvá po cestě. Světlý vzhled má denní obrázek, tmavý a OLED noční s majákem

## 1.18.21 beta — 2026-12-13

- V nastavení Vzhled si teď vyberete barevné provedení celé aplikace: Světle zelená, Tmavě zelená, Lesní, Modrá klidná, Teplá krémová, Fialová jemná nebo Tyrkysová. Každé provedení má světlou i tmavou variantu, takže přepínač Světlý/Tmavý/Podle systému i posuvník Velikost prvků fungují s každým z nich a volba se hned uloží do zařízení
- Všechna provedení mají ověřený kontrast textu aspoň WCAG AA ve světlém i tmavém režimu; dětský trénink, rozložení i chování aplikace zůstávají beze změny a vlastní barvy z editoru dál fungují jako dosud
- Oprava obrazovky Profily dětí: kolečka Cesty pokroku se teď zalomí do více řad uvnitř karty a nepřetékají ven na mobilu ani desktopu

### Opravná fáze po auditu 1.18.20 (průběžně, 13. 12. 2026 — fáze není uzavřená)

**P1 bezpečnost**
- Probíhá opravná fáze nálezů P1 z kompletního auditu 1.18.20; konkrétní opravy se sem doplní až po ověření, do té doby se žádná z nich netvrdí jako hotová

**Slovenština**
- Probíhá oprava slovenských textů aplikace i webu (hybridní tvary z auditu); překlad dál čeká na revizi rodilým mluvčím a u podmínek rozhoduje české znění. Samostatný slovenský changelog neexistuje — slovenská verze aplikace překládá texty přes slovník v kódu

**Dokumentace a reprodukovatelnost**
- README aplikace i backendu srovnané podle skutečnosti: soukromý podnět jde odeslat i bez souhlasu se zveřejněním a bez něj se nikdy veřejně neukáže, účet rodiče s ověřením e-mailu/RBAC/SMTP, žádná synchronizace dat dítěte (účet ji nezapíná), statistiky výchozí vypnuté, APK se nenabízí a Android je zmrazený na vadné 1.18.7 (AND-004/005/006) — na Androidu web/PWA, licenční stav médií a písniček poctivě označený jako nedořešený
- Historické tagy zdokumentované v README (DOC-001/002): verze 1.18.9–1.18.16 nemají vlastní commity, tagy v1.18.9–v1.18.13 a v1.18.16 míří na commit 1.18.8, v1.18.14/15 neexistují; autoritou pro 1.18.9–1.18.16 jsou nasazovací balíčky, tagy se nepřepisují a platí nová tagovací disciplína
- CI workflow připravené pro čistý repozitář bez binárních souborů (Node >=22.5, testy existence obrázků se v CI přeskočí s poznámkou); workflow v repu zatím není a CI neběží — přidá ho Jiří ručně přes GitHub web podle CI-NAVOD.md
- Nový REPRODUKOVATELNY-BUILD.md: build z čistého repa, seznam 108 binárních souborů mimo repo a jak je získat z Release balíčku, postup SHA256SUMS a kontrola verze na všech místech (scripts/kontrola-verze.mjs)

## 1.18.20 beta — 2026-12-12

- Karty na webu, které vedou na podstránku (kategorie Situací, funkce a rozcestník na úvodu, cesty ke stažení), jsou teď klikací celé a je to na nich poznat: šipka „Zobrazit situace →“ nebo „Více →“, rámeček a stín při najetí i dotyku a viditelný obrys při ovládání klávesnicí
- Po ověření e-mailu a novém přihlášení už Účet rodiče neukazuje zároveň starou zprávu o odhlášení a „Přihlášeno.“ — po úspěšném přihlášení se stará zpráva skryje
- Tmavý zelený vzhled je čitelnější: ikony v dlaždicích domova už nesplývají s podkladem, karty jsou zřetelně odlišené od pozadí, spodní menu je světlejší pruh s čitelnými popisky a tlačítka mají dostatečný kontrast i v tmavém režimu, včetně vánočního vzhledu
- Přepínač světlého a tmavého režimu v nastavení Vzhled funguje hned a volba se okamžitě ukládá do zařízení, takže po obnovení stránky zůstane; přepnutí motivu zároveň vrátí vestavěné barvy zvoleného režimu

## 1.18.19 beta — 2026-12-12

- Kompaktní design rodičovské části aplikace a prezentačního webu: menší nadpisy, tlačítka a mezery, takže se na obrazovku vejde víc obsahu bez zbytečného posouvání
- V nastavení Vzhled je nový posuvník Velikost prvků (85–125 %, na mobilu do 115 %): velikost prvků rodičovské části a domova si nastavíte podle sebe, změna je vidět hned a volba se pamatuje
- Oprava odesílání e-mailů (ověření účtu, reset hesla, upozornění) přes interní poštovní server se self-signed certifikátem: server si certifikát připne a ověřování TLS zůstává zapnuté
- Dětský trénink je beze změny: velká tlačítka (nejméně 56 px), velký text a klidné rozložení scénářů, číselníku i hovoru zůstávají jako dosud

## 1.18.17 beta — 2026-12-12

- Bezpečnostní vydání z auditu 1.18.16: registrace rodiče se aktivuje až po ověření e-mailu odkazem z e-mailu (platí 24 hodin); administrátorskou roli může mít jen účet s ověřeným e-mailem. Po ověření se z bezpečnostních důvodů zruší dosavadní přihlášení a rodič se přihlásí znovu
- Odkaz z webu na Účet rodiče a odkazy z e-mailu (reset hesla, ověření e-mailu) otevřou rovnou Účet rodiče — úvodní obrazovka ani průvodce se jim už nepostaví do cesty
- AI dispečer: serverový validátor odpovědí je přísnější — odpověď, která tvrdí, že pomoc je na cestě nebo přijíždí, se nikdy nezobrazí; platí i pro zdravotnické pokyny a žádosti o osobní údaje
- Podnět od rodičů jde odeslat i soukromě bez souhlasu se zveřejněním; veřejně se ukáže jen se souhlasem a po schválení
- APK 1.18.7 jsme kvůli známým vážným vadám stáhli a ke stažení zatím není — na Androidu používejte webovou verzi nebo PWA
- Podmínky užití sjednocené v aplikaci i na webu, česky i slovensky: ověření e-mailu, passkey a Google, soukromý podnět, e-mailové kopie a skutečný rozsah obsahu čekajícího na odbornou revizi
- Technicky: ověřovací odkaz chodí fragmentem #overeni=<token> (token nejde na server ani do logů), backend po ověření ruší všechny sessiony a klient vyzve k novému přihlášení; kořenový version.json je 1.18.17 bez apkUrl (versionCode 23 = poslední APK), backend /api/version už APK 1.18.7 nenabízí

## 1.18.16 beta — 2026-12-12

- Odesílání e-mailů přes SMTP (server/mail.mjs, bez nové závislosti; implicitní TLS 465, STARTTLS 587, AUTH LOGIN/PLAIN): reset hesla rodiči odkazem s platností 1 hodinu (formulář nového hesla v Účtu rodiče po otevření odkazu ?reset=…) a upozornění administrátorovi na nový ticket (Reply-To na odesílatele) a podnět. Bez nastaveného SMTP na serveru vše běží jako dosud a aplikace to poctivě řekne; odpověď na reset požadavek nikdy neprozradí existenci účtu. Texty nápovědy, podmínek a úvodní obrazovky srovnané podle skutečného chování

## 1.18.15 beta — 2026-12-12

- Měření unikátních připojení za den: při návštěvě se souhlasem se statistikami server z IP adresy spočítá jen jednosměrný otisk (HMAC-SHA256 s tajným klíčem z prostředí serveru, datum Europe/Prague v otisku); IP se neukládá do databáze ani do logů, otisk se drží nejvýš 48 hodin a pak se smaže, dlouhodobě zůstane jen souhrnné číslo za den. Bez klíče na serveru je měření vypnuté a návštěvy se počítají dál. Statistiky ukazují unikátní připojení dnes a řadu posledních 7 dnů s vysvětlením limitů (domácnost/škola za jednou IP = jedno připojení, jen návštěvy se souhlasem = dolní odhad). Texty cookies souhlasu a podmínek CZ+SK v aplikaci i na prezentačním webu popisují otisk a mazání poctivě

## 1.18.9 beta — 2026-12-11

- Opravy z předreleaseového auditu (P1): uložení adresy a taháku už nikdy nevytvoří druhý profil vedle aktivního, mini přehrávač hraje dál i po odchodu z Písniček (i v klidném režimu), Najdi nebezpečí je skutečné hledání s bezpečnými věcmi k odlišení, odpovědi scénářů nejsou předem označené a pořadí je promíchané, závěry a tipy jsou podle situace a čísla, vytočená 112 se hlásí jako 112
- Bezpečnost AI (P0): server si system prompt pro AI dispečera staví sám z povoleného seznamu (osobnost, linka, jazyk; výchozí Operátor Sam / 112 / čeština) a klientský system prompt ignoruje — klient posílá jen personaId/line/language. Server navíc z historie maže jméno („jmenuju se…", „jsem…" s velkým písmenem), PSČ a ulici s číslem popisným; jméno, telefon a e-mail ke poskytovateli nikdy nejdou
- Opravy z auditu (P2/P3): tmavý motiv drží i po obnovení stránky, PIN se po obnovení zadává znovu, spodní menu nepřekrývá číselník ani hodnocení, AI bez klíče říká přesně, co chybí (vypnuto / chybí klíč / chybí souhlas), témata výuky prokazatelně mění seznam, slovenština doplněná o české zbytky, R01 dusí se = 155 a R18 povodeň = 150 podle scénářů, Bouřka 150 s poznámkou, že 112 funguje vždycky, N05 bez duplicitních možností, odznak Klidná hlava zmiňuje obě záchranné brzdy
- Drobnosti (P3): Uložit v nastavení neskáče domů (potvrzení „Uloženo"), klidný režim přepnutí nevyhazuje z nastavení, smazání vlastní situace s potvrzením, Vybrat jinou situaci vede do seznamu, nápověda Soukromí mluví o zvoleném poskytovateli AI (ne jen Gemini), loga a názvy sponzorů na webu jsou odkazy, SK web: popisky Príjemca/Mena, poznámka o českých PDF v těle stránky, české linky vysvětlené, kontaktní hlášky slovensky
- Bezpečnost AI (P0): zakázané vzory odpovědí rozšířené o „pomoc je na cestě", „sanitka/hasiči/policie jede/přijíždí" a slovenské varianty („už ide/idú", „na ceste", „prichádza") na klientu i serveru — taková odpověď se nikdy nezobrazí, použije se bezpečná náhradní věta

## 1.18.8 beta — 2026-12-11

- Texty o slovenštině na webu i v aplikaci jsou bez poznámek o kontrole překladu; u slovenských podmínek zůstává, že rozhodující je české znění
- Mini přehrávač hudby: puštěná písnička hraje dál i po odchodu z obrazovky Písniček a nahoře se ukáže lišta s názvem, pozastavením a zastavením (i pro hudbu na pozadí); bez puštěné hudby se lišta neukazuje, na číselníku a v hovoru hudba pozastaví a lišta zmizí; ovládání i ze zámku obrazovky (Media Session)
- Z menu Více v aplikaci zmizely položky „Stáhnout aplikaci (APK)" a „Podpořit vývoj" — obojí je na prezentačním webu; obrazovky v aplikaci zůstávají dostupné z nápovědy
- Prezentační web má slovenskou verzi (přepínač CZ/SK v hlavičce, volba se pamatuje, všech 18 stránek slovensky na /sk/); u tisknutelných listů na webu přibyly náhledy listů
- Opravy z auditu za PINem: souhlas se zveřejněním podnětu je nepovinný (bez něj podnět zůstane soukromý, veřejně až po schválení), výchozí AI poskytovatel je Groq (netrénuje), potvrzení o trénování jde dokončit na stránce AI dispečera, anonymní statistiky jsou opt-in (výchozí vypnuté), starý název programu nahrazený, navigace Zpět vede na nadřazenou stránku, přepínače mají stav pro odečítač obrazovky.

- Opravy z auditu živého webu: štítek „Čeká na odborné schválení" se dítěti už nezobrazuje (informace o revizi zůstává v nápovědě a nastavení pro rodiče), na obrazovce Zapomenutý PIN jde smazat všechna data v tomto zařízení přímo v aplikaci (dvojí potvrzení), Zpět z výuky vrací do seznamu Tréninku.

- Podpora: QR kód pro platbu (naskenuj v bankovní aplikaci a zvol částku) a textové platební údaje až po jednoduché kontrole robota, aby je nenašly automatické skenery; oprava layoutu tlačítka Zastavit u písniček
- Písničky se Samem: nová obrazovka s vlastními písničkami programu (hymna s čísly 150/155/158/112 ve 4 verzích, klidová „Jsme tu s tebou" ve 2 verzích a krátká znělka), dostupná z domova i z Tréninku. Písničky jdou stáhnout do aplikace pro offline poslech; do instalace se samy nestahují
- Hudba na pozadí (nastavení Zvuk a hovor, výchozí vypnutá): vybraná písnička hraje tiše na běžných obrazovkách, při hovoru, na číselníku a při předčítání sama ztichne; klidný režim ji vypíná
- K písničkám přibyly 4 instrumentální skladby bez zpěvu (Pochod záchranářů a Klidné místo ke snění, každá ve 2 verzích) — na obrazovce Písničky se Samem jsou ve skupině Bez zpěvu, jdou stáhnout pro offline poslech a Klidné místo ke snění je doporučená skladba pro hudbu na pozadí
- Nový název programu: Bezpečně se Samem (dříve Malý záchranář). Trénink volání pomoci je první část programu, Sam zůstává maskotem. Adresa webu se zatím nemění
- Volný hovor s AI dispečerem vypadá jako klasický telefonní hovor: dítě mluví mikrofonem a dispečer odpovídá hlasem, s titulky poslední věty. Psaní zůstává jen jako záloha pod tlačítkem „Psát místo mluvení"
- Bezpečnostní brána „Jsem v bezpečí, chci volat" je pryč — z detailu situace jde dítě rovnou na číselník. Místo brány je výuková karta „Kdy jít do bezpečí" (ven / dovnitř / nahoru + zůstat u zraněného) a tip na konci situace v hodnocení. Obsah čeká na odborné schválení
- Oprava z auditu na tabletu: zastaralý uložený AI model se při načtení sám nahradí aktuálním výchozím modelem poskytovatele a uloží zpět
- Drobnosti: odznak „Všechny situace" říká 23 situací, verze v podmínkách z jedné konstanty, rychlejší slovenština (cache překladů)

## 1.18.7 beta — 2026-12-11

- 13 nových scénářů (11–23): Dusí se, Topí se, Alergická reakce, Zlomenina / pád z výšky, Epileptický záchvat, Otrava, Kousnutí zvířetem, Pořezání, Vloupání, Cizí člověk nabízí odvoz, Šikana, Bouřka / povodeň a Dítě samo doma — každý 7 kroků × 3 odpovědi, s ilustrací a tipy; zdravotnické čekají na odborné schválení. Výpadek proudu mezi scénáře nepatří (není to tísňová situace)
- Seznam Tréninku: nahoře 5 nejčastějších scénářů, zbytek za tlačítkem „Více témat scénářů (18)" seskupený podle kategorií; pevné číslování 1–23 na kartách, náhodná situace losuje ze všech 23; scénář „Rodič není doma" přepsaný do obecné podoby
- Nová obrazovka „Kdy volat které číslo" v Tréninku — piktogramové dlaždice situací podle linek 150/155/158/112, ťuknutí dlaždici přečte nahlas, tlačítko pod ní otevře scénář
- Nový modul „Jak mluvit s Linkou bezpečí" — simulovaný rozhovor s konzultantem (116 111 pro děti a studenty do 26 let, zdarma, nonstop, anonymní), pro dospělé informace o Rodičovské lince 606 021 021; mimo tísňový číselník
- Předčítání: reproduktor u každé odpovědi v hovoru; nastavení „Hlas předčítání" (systémový hlas, nebo AI hlas Gemini TTS se stejným klíčem jako AI dispečer; ženský/mužský hlas, konkrétní hlas, rychlost, tón; pevné texty se ukládají do mezipaměti, při chybě fallback na systémový hlas)
- Slovenština: nastavení Jazyka (čeština/slovenština) a překlad celé aplikace včetně scénářů, výuky, nápovědy a podmínek; AI dispečer, předčítání i hlasové odpovídání slovensky; čísla 112/150/155/158 beze změny. Podmínky čekají na právní kontrolu
- Opravy z živého testu: větší písmo (text pro dítě min. 17 px, vedlejší popisky min. 15 px), odznak verze bez zdvojeného „beta", tlačítko Odeslat ve volném hovoru 56 px, ilustrace scénáře v poměru 4:3 bez ořezu
- APK 1.18.7 (versionCode 23, SHA-256 904d5a9e0f3a90283dc979afa2cfc19740ab27a3be41a1ee7cbc080ba3c4ab9b)

## 1.18.6 beta — 2026-12-11

- Volný hovor s AI dispečerem je teď hlavní režim — velká karta „Zavolat dispečerovi" na domově; scénáře jsou pod ní jako „Trénovat podle scénáře". Bez zapnuté AI se na domově nabídne zapnutí v nastavení, scénáře fungují offline dál
- Databáze otázek a reakcí dispečera (14 témat D01–D14: pozdrav, úvodní otázka, 8 doptávacích otázek a 5 modelových reakcí) je nově v systémovém promptu volného hovoru — AI pozná téma podle toho, co dítě řekne, a ptá se v pořadí protokolu (co se stalo → kde → kdo → vědomí/dech/krvácení → nebezpečí → zůstaň na lince)
- Každý z 10 scénářů má teď 7 kroků místo 4 (3 nové doptávací otázky dispečera za krokem 1, 2 a 3); proužek postupu má 8 dílků (vytočení + 7 otázek). Krok 3 scénáře „Ztratil jsem se" (2 odpovědi) se nemění
- Nové kroky a témata, která čekají na odborné schválení (zdraví / požární bezpečnost), nesou v seznamu i v hovoru odznak „Čeká na odborné schválení" — 10 témat a 21 kroků je v seznamu k odborné revizi
- Nastavení pro rodiče je přeskupené do oddílů (Výuka, Volání a AI, Zvuk a hovor, Vzhled včetně klidného režimu, Dítě a rodina, Rodič a účet, Data a soukromí, Aplikace); účet rodiče, souhlas a ChatGPT účet mají vlastní stránku „Rodič a účet" místo sekce v AI dispečerovi; žádná funkce nechybí
- APK 1.18.6 (versionCode 22, SHA-256 16b629da…f20328, podpis shodný s 1.18.5)

## 1.18.5 beta — 2026-12-10

- Nová výuka v Tréninku — Najdi nebezpečí (30 scén, každá 4 nebezpečná místa), Rozhodovací příběhy (30 příběhů, každá volba ukáže výsledek a poučení) a Sociální příběhy (30 klidných příběhů krok za krokem); ukazuje se 12 nejčastějších témat z každé skupiny, další témata zapne rodič v nastavení „Témata výuky"
- Témata, která čekají na odbornou revizi (zdraví / požární bezpečnost), nesou v seznamu i v detailu odznak „Čeká na odborné schválení" — stejně jako zdravotnické tipy po hovoru
- APK 1.18.5 (versionCode 21, SHA-256 528d8b86…5ff08, podpis shodný s 1.18.4)

## 1.18.4 beta — 2026-12-10

- Kontaktní formulář „Kontakt“ ve Více (pro rodiče, za PINem) i na prezentačním webu: nahlášení chyby, dotaz nebo nápad na zlepšení — jméno nepovinné, e-mail povinný, zpráva 10–1000 znaků; zpráva se nikdy nezveřejňuje a e-mail se po vyřízení smaže (podmínky užití, bod 9.9)
- Kvíz „Nauč se svou adresu“ a „Moje odznaky“ se přesunuly z rodičovské sekce „Více“ do „Tréninku“ — dítě je otevře bez rodičovského PINu
- Osoby ve scénářích jsou teď obecné („někdo“, „někdo dospělý“) místo konkrétních členů rodiny; scénáře ani jejich zdravotnická podstata se nemění, editor vlastních situací rodiče nově vede k obecným osobám
- APK 1.18.4 (versionCode 20, SHA-256 3512d56c…1d33c90, podpis shodný s 1.18.3)

## 1.18.3 beta — 2026-12-10

- Průvodce pro rodiče v 7 krocích (profily dětí, adresa a tahák, AI dispečer, zvuk a hovor, vzhled, rodičovský PIN, soukromí a data) — nabídne se po úvodní obrazovce při prvním spuštění, na každém kroku je viditelné „Přeskočit", postup se ukládá lokálně a po dokončení se už sám nenabízí; znovu k nalezení v nápovědě (Začínáme → Průvodce pro rodiče)
- Z každého kroku průvodce jde skočit rovnou na příslušné místo v nastavení (profily, adresa a tahák, AI dispečer, zvuk a hovor, vzhled, soukromí a data); nastavení nově umí otevřít rovnou i podstránky Adresa a tahák, Zvuk a hovor, Vzhled a Soukromí a data, nejen AI dispečera
- Oprava překryvu stavové lišty na tabletu (Android 15): obsah všech obrazovek začíná pod stavovou lištou — čas a datum se už nepřekrývají s nadpisem
- APK 1.18.3 (versionCode 19, SHA-256 ca8fd8e8…212ceb, podpis shodný s 1.18.2)

## 1.18.2 beta — 2026-12-10

- Trénink podle schváleného návrhu: v hovoru je vidět jen aktuální otázka jako velký nadpis a jedna bublina dispečera — žádná rostoucí historie chatu; proužek ukazuje vytočení + 4 otázky („Krok X z 5 · nikam nespěcháme"), nahoře je odznak „TRÉNINK · NENÍ TO SKUTEČNÉ VOLÁNÍ"
- Nová záchranná brzda „Bojím se" vedle „Nevím, co říct" — klidná karta se stejným vzorem (uklidnění, věta pro dispečera, odpověď dispečera); použití se nepočítá jako chyba a neubírá hvězdičku. Nadpis karty „Nevím, co říct" je bez emoji
- Spodní menu je během tréninku (číselník, hovor, volný hovor) schované pod ikonou menu (hamburger) — dá se odtud otevřít
- Hlas dispečera je výchozí zapnutý a v hovoru (scénářovém i volném) je přímo přepínač hlasu — bez chození do nastavení; klidný režim dál znamená jen bez animací, hlas už nevypíná. Staré instalace se jednou přepnou na zapnuto, pak si hlas může rodič zase vypnout
- Poslední krok každého z 10 scénářů má přesně 3 odpovědi; bublina dispečera je bílá s linkou, odpovědi mají linku 2,5 px a písmo Nunito, „✕ Ukončit trénink" má barvy z návrhu, řádek dispečera je jen „Jméno · číslo"
- Texty v nastavení „Zvuk a hovor" a v nápovědě už nelžou o klidném režimu — klidný režim nevypíná hlas, jen animace
- Pípnutí po vytočení (880 Hz, 150 ms) zůstává a hraje dál; texty scénářů, pojistky AI ani logika hovoru se nemění

## 1.18.1 beta — 2026-12-10

- Pípnutí po vytočení čísla opravdu hraje (Web Audio, 880 Hz, 150 ms) — číselník ho sliboval, ale v kódu vůbec nebylo; hraje vždy, klidný režim ho nevypíná a nezávisí na předčítání
- Nastavení „Zvuk a hovor“ ukáže rodiči hlášku, když v zařízení není český hlas pro předčítání — předtím předčítání tiše nefungovalo bez vysvětlení
- Dispečer mluví sám jen při zapnutém předčítání a vypnutém klidném režimu; tlačítko „Přečíst“ u bubliny mluví i při vypnutém předčítání a zapnutém klidném režimu — logika je vyčleněná a otestovaná
- Když v zařízení není žádný český hlas, aplikace nespadne — předčítání se prostě neprovede
- Opravené zastaralé zmínky o klíči Gemini zdarma — výchozí zdarma jsou Groq a Cloudflare (oba netrénují), Gemini je jen volitelný poskytovatel
- Domovská obrazovka je teď landing přesně podle schváleného návrhu 1.18.0 — hero se Samem a tři karty dovnitř aplikace (Trénovat volání, Můj tahák, Moje hvězdičky); volba platforem (web/PWA/APK) patří jen na veřejnou vstupní stránku pro nové návštěvníky, domovem je landing i při uložené volbě vstupu
- Výchozí nastavení se nemění (předčítání vypnuté, klidný režim zapnutý); design 1.18.0, texty ani pojistky AI se nemění

## 1.18.0 beta — 2026-12-10

- Nový vzhled celé aplikace podle schváleného návrhu: klidná paleta (lesní zelená, klidná modrá, korálová, sluneční žlutá, lila), písmo Nunito + Nunito Sans, zaoblení 22 px, Sam jako SVG symbol z návrhu
- Tmavý režim v nové paletě (pozadí #0F1F1B, karty #162A25); vlastní barvy rodiče fungují dál
- Trénink: proužek kroků, odpovědi A / B / C, brzdy a „✕ Ukončit trénink" jako viditelný knoflík; tahák: dlaždice čísel se stálými barvami linek; profily: cesta pokroku; nastavení: klidný režim první
- Úvodní obrazovka při prvním spuštění pro rodiče — bez potvrzení se dál nejde; potvrzení jen lokálně; znovu v nápovědě (Začínáme → Úvodní informace)
- Rodičovský PIN na sekci „Více": 4 číslice, hash SHA-256 se solí jen v zařízení; po 5 špatných pokusech pauza 30 s; zapomenutý PIN jen přes účet, bez účtu jen vymazání dat aplikace; trénink ani tahák se nezamykají
- Ikony v rozcestnících, taháku a brzdách jsou vlastní SVG místo emoji; texty, pojistky AI ani logika se nemění
- APK 1.18.0 zatím není postavená — APK_VERSION zvednuta na 1.18.0 (versionCode 16), SHA-256 souboru se doplní po buildu

## 1.17.0 beta — 2026-12-10

- Obecný vlastní endpoint BYOAI: libovolný OpenAI-kompatibilní poskytovatel — adresa (base URL) + klíč + model; klíč zůstává jen v zařízení, nikdy se neposílá na server
- Všichni free poskytovatelé z průzkumu 10. 12. 2026 jako předvolby: Groq a Cloudflare (výchozí zdarma, oba netrénují), Gemini, OpenRouter, Z.ai, SambaNova, NVIDIA, Cohere a OVHcloud (anonymně i bez klíče) — každý svůj klíč, svůj test připojení a svůj model
- Tabulka poskytovatelů a modelů přímo v nastavení AI pod volbou poskytovatele — u každého viditelně: trénuje / netrénuje / neověřeno, vhodnost pro běžné používání a limity zdarma; stejná tabulka je i v nápovědě a v podmínkách užití (bod 8.7)
- Poskytovatel, který může trénovat na datech (nebo to není ověřené), se nedá otestovat ani zapnout bez výslovného potvrzení rodiče v nastavení; výchozí Groq a Cloudflare potvrzení nepotřebují
- Podmínky užití (body 8.7–8.8): všechny použité modely veřejně přiznané s trénováním a limity; některé modely můžou číst data z hovoru a jejich užití je na zvážení rodiče; OpenAI, Claude, Grok, DeepSeek a Mistral nemají free tier a aplikace je nikdy neoznačuje za zdarma
- Serverová cesta: nově Cloudflare a NVIDIA (serverový klíč z env); Gemini, NVIDIA a OpenRouter na serveru jen se souhlasem rodiče a s varováním v nastavení; Groq a Cloudflare zůstávají primární (netrénují)
- Cloudflare potřebuje v nastavení ID účtu + API token (dvě pole); OVHcloud jde anonymně bez klíče; Cohere je jen trial (1 000 volání/měsíc) a jeho OpenAI-kompatibilita je částečná — funkčnost není ověřená
- APK 1.17.0 zatím není postavená — APK_VERSION zvednuta na 1.17.0 (versionCode 15), SHA-256 souboru se doplní po buildu

## 1.16.0 beta — 2026-12-10

- Přímá cesta AI: kromě Gemini nově Groq (openai/gpt-oss-20b, náhradní 120b) a OpenRouter (openrouter/free) — každý poskytovatel svůj vlastní klíč, vlastní test připojení s důvodem a vlastní návod na klíč zdarma v nápovědě
- Společný dispatcher askAi() nad Gemini/Groq/OpenRouter; scénářový i volný hovor jdou přes něj; všechny pojistky zůstávají — redakce celého payloadu, validace odpovědi, tichý fallback na předpřipraveného dispečera
- Serverová cesta AI: hovor může jít přes backend na serveru — účet rodiče (e-mail + heslo, hash scrypt), session, souhlas zákonného zástupce, odvolání souhlasu a výmaz dat ze serveru; bez účtu a souhlasu serverová cesta neběží
- ChatGPT účet (Sign in with ChatGPT, jen Plus/Pro, jen Responses API) — připojení/odpojení v nastavení AI; hostovaná cesta je u OpenAI v limited trial, připojení může vyžadovat schválení OpenAI; Claude přes účet nejde, jen přes API klíč (ten tato verze nepřidává)
- Podmínky užití v aplikaci (body 8 a 9) podle skutečného chování: registrace dobrovolná, reset hesla e-mailem zatím neběží (není SMTP) — požadavek se jen uloží
- Nápověda AI: poctivé limity — Groq podle dokumentace dnes 30/min a 1 000/den, změna od 14. 12. 2026 není z oficiálního zdroje potvrzená; OpenRouter bez dobití 20/min a 50/den, po dobití 10 $ 20/min a 1 000/den
- APK 1.16.0 zatím není postavená — APK_VERSION zvednuta na 1.16.0 (versionCode 14), SHA-256 souboru se doplní po buildu

## 1.15.6 beta — 2026-12-10

- Volný hovor s AI dispečerem — nový režim vedle scénářového tréninku: dítě si s AI dispečerem povídá volně (píše nebo mluví), bez scénáře a bez hvězdiček; hovor končí krátkým souhrnem, co se dítěti povedlo říct
- Volný hovor je jen když je AI zapnutá a klíč vložený — jinak domov nabídne zapnutí v nastavení AI; na začátku i na konci hovoru je jasně: jen trénink, nikomu se doopravdy nevolá
- Volný režim má vlastní systémový prompt a vlastní validaci odpovědí: AI nikdy netvrdí, že pomoc je na cestě, neptá se na jméno, telefon ani e-mail a nevymýšlí zdravotnické pokyny; při nejistotě tichý fallback na bezpečnou větu
- Nápověda, nastavení AI i podmínky užití popisují volný hovor a upozorňují, že AI může chybovat

## 1.15.5 beta — 2026-12-10

- Nastavení pro rodiče je rozdělené na krátké stránky podle témat — AI dispečer, Adresa a tahák, Vzhled, Zvuk a hovor, Profily, Soukromí a data — každá stránka právě jedno téma, bez dlouhého rolování
- Nápověda je rozdělená na kategorie s rozcestníkem — Začínáme, Trénink, Pro rodiče, AI dispečer, Soukromí, Aplikace — každá kategorie vlastní krátká stránka; podmínky užití zůstávají samostatně
- Landing je kratší a vizuálnější: hero se Samem a jednou výzvou k akci, tři velké karty tří cest s obrázkem, krátké upoutávky s odkazem na detail místo zdi textu, soukromí na jeden řádek s odkazem na plné znění
- Spodní menu má větší plné ikony (32 px), jasnější aktivní stav a lepší kontrast
- Ilustrace situací jsou větší (112 × 84 px) s rámečkem v barvě kategorie a silnějšími tahy — na telefonu už nevypadají jako prázdné čtverce
- Automatické aktualizace: aplikace při startu zkontroluje dist/version.json (generuje se při buildu z package.json) a nabídne novou verzi — nikdy během tréninku, výzva se odloží po dokončení
- Poctivé texty o datech sjednoceny: žádná absolutní „nesbírá žádná data" — výjimky (AI dispečer při zapnutí včetně adresy, anonymní statistiky, podněty) jsou napsané na rovinu

## 1.15.4 beta — 2026-12-10

- Bezpečnostní a soukromý hotfix podle statického auditu verze 1.15.1 — opraveny nálezy P0 i P1
- AI dispečer: rediguje se CELÝ payload pro Gemini — system prompt, metadata scénáře, schválená odpověď i historie; jméno, telefon a e-mail nikdy, adresa jen když je AI zapnuté
- AI Safety Guard zpřísněn: odpověď AI musí držet aspoň polovinu obsahových slov schválené odpovědi, nesmí přidávat nová slova, negovat pokyn, měnit číslo ani přidávat novou akci — při nejistotě tichý fallback na schválený text
- Podmínky užití přímo v aplikaci (menu Více a nápověda) — jen ke čtení, včetně adresy k AI a ukládání na server se souhlasem
- Anonymní statistiky jdou vypnout v nastavení — po vypnutí se neodešle nic, ani dřív uložená fronta; na serveru se události uchovávají nejvýš 2 roky
- Podněty: mazání administrátorem, kontakt se po vyřízení smaže, schválený podnět se uchovává nejvýš 1 rok, zamítnutý se maže do 30 dnů
- Backend: rate limiting za proxy jen pro důvěryhodnou proxy, záloha databáze přes SQLite online backup, opravený postup proxy → backend
- Pravdivé texty o datech všude — žádná „žádná data, nic neodesílá"; popsány skutečné toky (AI → Gemini včetně adresy při zapnutém AI, anonymní statistiky, podněty)
- Přístupnost: aria-live v hovoru, fokus po změně obrazovky, viditelný fokus pro klávesnici, redukce animací podle systému
- Hlasové odpovídání: v nápovědě jasně popsán poskytovatel (Web Speech API) a že nerozpoznaná věta se nikdy nebere jako odpověď
- PWA aktualizace: výzva jen na domovské obrazovce, nikdy během tréninku — logika vyčleněna a otestována
- APK ke stažení je teď 1.15.3 (versionCode 10) s uvedeným SHA-256 souboru i podpisového certifikátu

### APK 1.15.3 — původ a ověření (pro stažení z webu)

- versionName 1.15.3, versionCode 10, commit webu 4ec1ad384ac68e891032261f835f51ef5b652491
- SHA-256 souboru `maly-zachranar-1.15.3.apk`: `efbe48abf30f17584ffaff747e84528cad15e76af7a7d82cb39fcb236a6cdc7c`
- SHA-256 podpisového certifikátu: `5e9d6ffbef13341c63b192abe2d73e6cc0edbf2590d2634b5cf75a7e84104cef`
- Od 1.15.3 nový podpisový klíč — aktualizace z 1.15.2 nejde, starou verzi je potřeba odinstalovat. Při vydání nové APK se hodnoty přepíšou (místo je v `DownloadApkScreen.tsx`, `APK_PROVENANCE`).

## 1.15.3 beta — 2026-12-10

- Stav AI dispečera v Nastavení ukazuje jen ověřenou skutečnost — Vypnuto, Zapnuto bez klíče, Klíč vložený bez ověření, nebo Připojení ověřeno s časem posledního úspěšného testu
- Test připojení rozlišuje důvod selhání — neplatný klíč, omezený klíč, vyčerpaný free limit, síť nebo timeout — a ke každému ukáže konkrétní radu, co s tím
- Neplatný klíč hlásí, že klíče Gemini začínají na „AIza" — častá chyba je vložený klíč z jiné služby
- Čas úspěšného ověření se uloží; po změně klíče nebo jeho smazání se vynuluje, aby staré „ověřeno" neplatilo pro jiný klíč

## 1.15.2 beta — 2026-12-10

- Karty situací mají barevný proužek podle kategorie (Požár oranžová, Zdraví zelená, Bezpečnost modrá, Jiné fialová) a větší ilustraci situace; číslo je malé vedle názvu
- Kategorie mají vlastní malé SVG ikony (plamen, stetoskop, štít, krabice) místo emoji a chip s názvem kategorie na každé kartě
- Spodní menu má výraznější ikony (silnější tah, větší) a aktivní položka má plnou výplň s jasným kontrastem
- Domov je teplejší: větší Sam u pozdravu, víc vzduchu mezi sekcemi a jemný teplý nádech pozadí
- Tlačítko „Náhodná situace" má vlastní SVG kostku místo emoji; žádné emoji jako ikony v UI

## 1.15.1 beta — 2026-12-10

- AI dispečer (Gemini) je teď vidět: přímá položka v menu Více, odkaz na landingu, návod v nápovědě hned nahoře
- V menu Více je v sekci Pro rodiče položka „AI dispečer (Gemini)" — otevře Nastavení rovnou na sekci AI dispečera
- Na landingu je v sekci Pro rodiče odkaz „Jak získat klíč" — otevře Nastavení na sekci AI dispečera
- V nápovědě je hned nahoře box o AI dispečerovi s odkazem na návod na klíč zdarma a do Nastavení
- Sekce AI dispečera je v Nastavení hned za adresou a krizovou kartou, se stavem (zapnuto/vypnuto, klíč vložen/nevložen)

## 1.15.0 beta — 2026-12-10

- Tipy k situaci po dokončení hovoru — 2–4 tipy pro každou z 10 situací, jen z toho, co už je ve scénářích (bezpečnostní kroky a protokol hovoru)
- Zdravotnické tipy (plyn, bezvědomí, krvácení, popálenina, úraz) jsou označené „Čeká na odborné schválení" — zdravotnický obsah zatím nebyl odborně revidován
- Anonymní statistiky — lokální počítadlo na zařízení a odesílání anonymních událostí na backend (návštěva, trénink, stažení APK); bez backendu se události uloží do fronty a odešlou později, aplikace funguje dál
- Veřejná stránka Statistik v menu Více — souhrn ze všech zařízení, nebo lokální počítadla, když backend není dostupný
- Podněty od rodičů v menu Více — formulář (text 10–1000 znaků, nepovinný kontakt, povinný souhlas se zveřejněním) a veřejný seznam schválených podnětů; bez backendu se podnět uloží a jde odeslat znovu
- První veřejná beta verze pro testery ve skupině Jdeme autistům naproti

## 1.14.0 — 2026-12-10

- Responzivní rozložení pro všechna zařízení — telefon na výšku i na šířku, tablet i počítač (nový modul src/styles/responsive.css)
- Na tabletu a počítači širší obsah, situace a volby na landingu ve 2–3 sloupcích; trénink zůstává v jednom centrovaném sloupci
- Na telefonu na šířku kompaktnější hlavička a karty, aby hovor chtěl méně rolování; dotykové cíle pořád min. 56 px
- Na landingu a v návodu na instalaci PWA je jasně napsané, že aplikace pro iOS nebude a zařízení Apple používají webovou verzi
- Patička, landing, nápověda (kapitola O aplikaci), README a DESIGN: Malý záchranář je práce studia Synthesis, součást projektu Táta má právo
- Paritní kontrolní seznam web / PWA / APK v DESIGN.md pro příští Android port

## 1.13.0 — 2026-12-10

- Úvodní stránka — co je Malý záchranář, pro koho je a jak trénink funguje
- Volba tří cest: učit se přímo na webu, nainstalovat jako aplikaci (PWA), nebo stáhnout APK pro Android
- Návod na instalaci PWA — Android Chrome, iPhone Safari i počítač, s tlačítkem „Nainstalovat aplikaci", když to prohlížeč nabídne
- Volba se pamatuje — při další návštěvě se trénink otevře rovnou, z menu Více jde „Zpět na úvod"
- Odkaz ke stažení APK je nově maly-zachranar-1.12.0.apk — aktuální postavená verze Android aplikace
- Nová kapitola o třech cestách v nápovědě

## 1.12.0 — 2026-12-10

- Spodní menu — Trénink, Můj tahák, Profily a Více, pořád dole na obrazovce
- Krátká domovská obrazovka — jen pozdrav, upozornění, výběr situace, náhodná situace a tísňová čísla
- Všechno ostatní má vlastní obrazovku: tahák, profily, přehled pro rodiče, kvíz na adresu, odznaky, nastavení, vlastní situace, stažení APK, podpora a nápověda
- Během číselníku a hovoru menu zmizí, aby nic neodvádělo pozornost
- Nová kapitola o menu v nápovědě

## 1.11.0 — 2026-12-10

- Nová stránka „Podpora" — jak rodiče můžou podpořit další vývoj Záchranáře a dalších aplikací pro děti, bankovním převodem i jinak
- Tlačítko „Podpořit vývoj" na domovské obrazovce, kapitola v nápovědě a odkaz v patičce
- Podpora je dobrovolná — aplikace zůstane zdarma pro všechny
- Odkaz ke stažení APK se jmenuje podle verze (maly-zachranar-1.9.0.apk), aby po stažení nevznikalo „(1)"

## 1.10.1 — 2026-12-10

- AI Privacy Guard — redakce osobních údajů před odesláním do Gemini
- AI Safety Guard — deterministický protokol a validace AI odpovědí
- Oprava simulačních replik, které předstíraly skutečné volání, a slibu zavolání rodičům
- Validace scénářů a lokálních dat
- Gemini klíč přes hlavičku
- PWA aktualizace až po dokončení tréninku
- Oprava textů o soukromí podle skutečného toku dat
- Testy a GitHub Actions

> **Větev:** audit požadoval samostatnou pracovní větev; v našem prostředí (snapshot-push přes GitHub API bez lokálního Git repozitáře) to technicky nejde — změny jdou na main s kontrolou diffu před pushem.

## Čeká na odborné schválení (není součástí této verze)

Zdravotnické scénáře plyn, bezvědomí, krvácení, popáleniny a úrazy musí před publikací schválit kvalifikovaný odborník na první pomoc / tísňové volání.


## 1.10.0 — 2026-12-10

- Stránka „Stáhnout aplikaci pro Android" — odkaz na APK (verze 1.9.0, asi 10 MB), návod na instalaci krok za krokem a vysvětlení, proč je aplikace bezpečná i mimo Google Play
- Tlačítko „Stáhnout aplikaci (APK)" na domovské obrazovce a odkaz na stránku v nápovědě
- APK se do webu dostane při nasazení na server — do Gitu binární soubor nepatří, v public/ je jen vysvětlující README

## 1.9.0 — 2026-12-10

- Cvičné osobnosti dispečera — Hasič Tom (150), Zdravotnice Lucka (155), Policistka Ema (158) a Operátor Sam (112); každá osobnost má jméno, uvítání, tón a protokolární otázky
- Dispečer se v hovoru představí jménem a svým avatarem; osobnost se volí podle čísla linky scénáře, i u vlastních situací od rodičů (podle zvoleného čísla)
- AI dispečer hraje roli osobnosti — systémový prompt pro Gemini obsahuje jméno, roli a protokol otázek; funguje i bez AI, předpřipravený dispečer mluví ve stejném tónu
- Nová kapitola „Cvičné osobnosti" v nápovědě

## 1.8.0 — 2026-12-10

- Odznaky za odvahu — první trénink, 3 tréninky, všechny situace, bez chyby, klidná hlava (použití záchranné brzdy a dokončení hovoru) a znalost adresy (kvíz bez chyby); bez časových limitů a trestů za chyby
- Obrazovka „Moje odznaky" — odemčené barevné, zamčené šedé s návodem; odznaky per profil, řada odznaků i na domově
- Tisknutelná krizová karta — tlačítko „Vytisknout tahák" na obrazovce Tahák, tiskové CSS vytiskne jen kartu na jednu stránku A4
- Denní tip pro rodiče — 7 tipů, rotace podle dne, jen v přehledu pro rodiče
- Nová kapitola „Odznaky a tisk karty" v nápovědě

## 1.7.0 — 2026-12-09

- Varianty pro kluky, holky a dospělé — typ profilu (kluk / holka / dospělý / zatím neurčeno) se volí v editoru profilu při vytvoření
- Oslovení podle typu profilu — hodnocení, číselník, hlasové potvrzení i popisky dovedností v mužských, ženských nebo dospělých tvarech (nové malé moduly src/lib/audience.ts a src/lib/addressing.ts)
- Dospělý režim — klidný a věcný tón, bez zdrobnělin, bez hvězdiček v hodnocení (jen souhrn dovedností), bez maskota na domově a v hodnocení, stejné rozložení
- Staré profily bez typu fungují dál (migrace: typ zůstane neurčený, oslovení neutrální „Zvládl/a jsi")
- Nová kapitola „Varianty" v nápovědě

## 1.6.0 — 2026-12-09

- Tmavý režim — úplně černé pozadí #000000, karty #121212, čitelná světlejší modrá #5B9BD5, přepínač v nastavení (světlý / tmavý / podle systému)
- Vlastní barvy — editor motivu v nastavení pro rodiče (hlavní barva, akcent, pozadí, karty, text), předvolby světlý modrý / tmavý černý / teal, uloženo lokálně per profil dítěte
- Kontrola čitelnosti (WCAG kontrast 4,5:1) — klidné upozornění a nabídka opravy, nikdy nic nevnucuje
- Velikost textu — normální / větší, platí v celé aplikaci přes CSS proměnnou
- Motiv se přepíná atributem data-theme na rootu, všechny barvy jen přes CSS proměnné

## 1.5.0 — 2026-12-09

- Více dětských profilů — každé dítě má jméno, avatara, adresu a svůj pokrok (migrace: dosavadní nastavení se převede na výchozí profil)
- Hlasový vstup STT — dítě může odpověď říct nahlas místo klikání (Chrome/Edge, opt-in v nastavení, přepis se ukáže k potvrzení, žádná nahrávka se neukládá)
- Piktogramy u odpovědí ano / ne / nevím — jednoduchý SVG obrázek vedle textu (text je vidět vždycky)
- Avatar aktivního dítěte na domově a v hovoru

## 1.4.0 — 2026-12-09

- Krizová karta „Tahák" — adresa, jméno a věk, přístup do domu, zdravotní poznámky (jen s povolením rodiče)
- Záchranná brzda „Nevím, co říct" v hovoru — nepočítá se jako chyba
- Bezpečnostní kroky před voláním („Nejdřív bezpečí") a po hovoru
- 4 nové situace: Popálenina, Silné krvácení, Zápach plynu, Rodič není doma (celkem 10)
- Detailní zpětná vazba — dovednosti a přehled pro rodiče
- Maskot Sam, ilustrace situací a cesta pokroku na domově
- Nácvik „Najdi a řekni" v kvízu na adresu

## 1.3.0 — 2026-12-09

- AI dispečer s Gemini (free tier, vlastní klíč rodiče)
- Test připojení a smazání klíče v nastavení
- Automatický návrat k předpřipravenému dispečerovi při chybě

## 1.2.0 — 2026-12-09

- Celková nápověda pro celý projekt
- Návod na získání Gemini API klíče
- Tlačítko Nápověda na domovské obrazovce

## 1.1.0 — 2026-12-09

- Modrý design místo teal
- Hezčí vzhled: gradienty, jemnější stíny, zaoblenější karty
- Patička s verzí a seznam změn

## 1.0.0 — 2026-12-09

- První verze po redesignu pro PAS/ADHD
- 6 situací, číselník, hovor s dispečerem, kvíz na adresu
- Klidný režim a Ukončit trénink
