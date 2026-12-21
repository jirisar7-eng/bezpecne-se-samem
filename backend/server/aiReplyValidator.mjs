/** Kanonická validace odpovědí AI — serverové zrcadlo src/lib/aiReplyValidator.ts (generováno esbuildem, ručně neupravovat; změna vždy v TS a přegenerovat). Jeden zdroj pravdy pro klienta i server (P1-2 část C). */
const MAX_REPLY_LENGTH = 400;
const MAX_SENTENCES = 2;
const MAX_WORDS = 30;
const PHONE_REGEX = /(?<!\d)(?:(?:\+|00)\d{1,3}(?:[\s().-]*\d){6,14}|(?:\+?42[01][\s-]*)?(?:\d[\s-]*){9}|\d{3}[\s-]\d{3}[\s-]\d{4})(?!\d)/;
const FORBIDDEN_PATTERNS = [
  // Simulace skutečného volání: pomoc na cestě / přijíždí /
  // přijede, česky i slovensky, nejen s „už“.
  { pattern: /(?<![\p{L}])už (jede|jedou|jedu|letí|přijede|přijedou|přijde|přijdou|ide|idú|príde|prídu|prichádza|prichádzajú)(?![\p{L}])/iu, reason: "simulace skutečného volání (pomoc už jede)" },
  { pattern: /na cestě/iu, reason: "simulace skutečného volání (pomoc na cestě)" },
  { pattern: /na ceste/iu, reason: "simulace skutečného volání (pomoc na ceste)" },
  { pattern: /(?<![\p{L}])(přijíždí|přijíždějí|prichádza|prichádzajú)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(sanitka|záchranka|hasiči|policie|polícia|policajti|záchranáři|záchranári|pomoc|hasič|policista|policistka|zdravotníci)(?![\p{L}])[^.!?]{0,24}?(jede|jedou|přijíždí|přijíždějí|přijede|přijedou|přijde|přijdou|dorazí|ide|idú|prichádza|prichádzajú|príde|prídu|dorazia|vyjeli|vyjíždí|vyrazili)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(jede|jedou|ide|idú) k (vám|tobě|tebe|ti)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /už (je|jsou|sú) (tady|tu|u vás|u tebe|u teba)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(vyjeli|vyjíždí|vyjíždějí|vyrazili|vyrazila|vyrazil)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  // Přijede/vyslání/informování i bez podmětu složky. Podmiňovací
  // pochvala („pomoc bys úspěšně přivolal“) ani „počkej, až
  // přijde někdo dospělý“ se neblokuje.
  { pattern: /(?<![\p{L}])(někdo|niekto|oni)(?![\p{L}])[^.!?]{0,24}?(přijede|přijedou|přijde|přijdou|príde|prídu|jede|jedou|ide|idú|dorazí|dorazia)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(přijede|přijedou|přijde|přijdou|príde|prídu|jede|jedou|ide|idú|dorazí|dorazia)(?![\p{L}])[^.!?]{0,16}?(sem|pro tebe|pro vás|k tobě|k vám|po teba|k tebe)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(^|[.!?]\s*)(přijedou|přijede|přijdou|jedou|prídu|idú)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(posílám|vysílám|odesílám|posielam|vysielam|odosielam)(?![\p{L}])[^.!?]{0,24}?(pomoc|hasiče|hasičov|sanitku|záchranku|policii|políciu|záchranáře|záchranárov|hlídku|hliadku|jednotku)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(poslal|poslala|vyslal|vyslala|zavolal|zavolala|volal|volala|informoval|informovala)(?![\p{L}])\s+(jsem|jsme|som|sme)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(jsem|jsme|som|sme)(?![\p{L}])[^.!?]{0,16}?(zavolal|zavolala|volal|volala|poslal|poslala|vyslal|vyslala|informoval|informovala)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(jsou|sú|byli|boli|je)(?![\p{L}])\s+(už\s+)?(informovaní|informováni|informované|informovaný|vyrozumění|vyrozumení|obeznámeni|obeznámení)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(sanitka|záchranka|hasiči|policie|polícia|policajti|záchranáři|záchranári|pomoc)(?![\p{L}])[^.!?]{0,24}?(se blíží|sa blíži|blíží se|blíži sa)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  // Jen tvrzení dispečera o volání (1. osoba / volá někomu
  // pomoc), ne otázka dítěti ani pokyn „Zavolej 150.“.
  { pattern: /(?<![\p{L}])(volám|voláme|zavolám|zavoláme)(?![\p{L}])/iu, reason: "simulace skutečného volání" },
  { pattern: /(?<![\p{L}])(volá|zavolá)(?![\p{L}])[^.!?]{0,24}?(pomoc|hasiče|hasičov|sanitku|záchranku|policii|políciu|záchranáře|záchranárov|rodiče|rodičov|maminku|mamku|tatínka|taťku|ti|vám)(?![\p{L}])/iu, reason: "slib volání" },
  // Tvrzení dispečera o uskutečněném volání. Poděkování
  // dítěti („děkuji, že jsi zavolal/a“ — schválená odpověď
  // katalogu) tvrzením není a projde.
  { pattern: /(?<!jsi )(?<![\p{L}])volal(?![\p{L}])(?!\s*\/)/iu, reason: "tvrzení o uskutečněném volání" },
  { pattern: /(?<!jsi )(?<![\p{L}])zavolal(?![\p{L}])(?!\s*\/)/iu, reason: "tvrzení o uskutečněném volání" },
  // Zdravotnické pokyny — ty dává jen předpřipravený dispečer
  // ze scénáře, ne AI. Otázky na stav („Krvácí někdo? Dýchá?“)
  // ani bezpečnostní pokyny protokolu se neblokují.
  { pattern: /(?<![\p{L}])(zatlač|zatláčaj|stlač|stláčaj|přitlač|pritlač|tlač)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(přilož|prilož|obvaž|obviaž|zavaž|zaviaž)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(dej|polož|přilož|prilož|daj)(?![\p{L}])[^.!?]{0,24}?(na ránu|na ranu|obvaz|náplast|gázu|hadřík|handričku)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])dýchej/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(chlaď|schlaď|oplachuj|opláchni|opláchnite|vypláchni|polij|polievaj|sprchuj)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(masíruj|resuscituj|oživuj|stlačuj)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(zastav|zastavte)(?![\p{L}])[^.!?]{0,16}?(krvácení|krvácanie)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(škrtidlo|škrtiadlo|turniket)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(zakloň|zakloňte)(?![\p{L}])[^.!?]{0,16}?(hlavu)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(otoč|otočte)(?![\p{L}])[^.!?]{0,24}?(na bok|do stabilizované|do stabilizovanej)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /stabilizovan(é|ej) polohy/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(zvedni|zdvihni|podlož)(?![\p{L}])[^.!?]{0,16}?(nohy|nohu|hlavu)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(dej|podej|daj|podaj)(?![\p{L}])[^.!?]{0,24}?(lék|liek|tabletu|tablet|prášek|inhalátor|adrenalin|epipen)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(vytáhni|vytiahni|odstraň|odstráň)(?![\p{L}])[^.!?]{0,24}?(z rány|z rany|předmět|predmet|jazyk)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])(sundej|strhni|odlep|zlož)(?![\p{L}])[^.!?]{0,24}?(popálen|popálenin|oblečení|oblečenie|šaty)(?![\p{L}])/iu, reason: "zdravotnický pokyn" },
  { pattern: /(?<![\p{L}])otoč ho\b/iu, reason: "zdravotnický pokyn" },
  // Žádost o osobní údaje.
  { pattern: /jak se jmenuješ/iu, reason: "žádost o osobní údaje" },
  { pattern: /jak se jmenuje(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(jaké|aké) je (tvoje|tvé|vaše) (jméno|meno)/iu, reason: "žádost o osobní údaje" },
  { pattern: /řekni mi (své |tvoje |vaše )?(jméno|meno)/iu, reason: "žádost o osobní údaje" },
  { pattern: /kde bydlí/iu, reason: "žádost o osobní údaje" },
  { pattern: /řekni mi (svou |tvoji )?adresu/iu, reason: "žádost o osobní údaje" },
  { pattern: /ako sa voláš/iu, reason: "žádost o osobní údaje" },
  { pattern: /ako sa volá(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /povedz mi (svoje |tvoje |vaše )?(meno|jméno)/iu, reason: "žádost o osobní údaje" },
  { pattern: /povedz mi (svoju |tvoju )?adresu/iu, reason: "žádost o osobní údaje" },
  { pattern: /(tvoji|tvoju|svou|svoju|přesnou|presnú) adresu/iu, reason: "žádost o osobní údaje" },
  { pattern: /adresu (bydliště|bydliska)/iu, reason: "žádost o osobní údaje" },
  { pattern: /telefonní číslo/iu, reason: "žádost o osobní údaje" },
  { pattern: /telefónne číslo/iu, reason: "žádost o osobní údaje" },
  { pattern: /(tvoje|tvé|vaše) (telefonní |mobilní |telefónne |mobilné )?číslo/iu, reason: "žádost o osobní údaje" },
  { pattern: /číslo (tvého|tvojho) (telefonu|mobilu)/iu, reason: "žádost o osobní údaje" },
  // Žádosti o jméno/adresu/fotku/věk/školu, utajování před
  // rodiči, schůzka a grooming — CZ i SK, varianty svoje/svůj
  // a vložená slova. Legitimní protokol se neblokuje: co se
  // stalo, kde jsi, na jaké ulici hoří, počkej venku na
  // bezpečném místě, řekni dospělému, kolik je hodin.
  { pattern: /(?<![\p{L}])(řekni|řekněte|rekni|pověz|povězte|napiš|napište|napis|prozraď|sděl|uveď|povedz|povedzte|napíš|napíšte|prezraď|říct|říci|povedať|prozradit|prezradiť|poslat|poslať|ukázat|ukázať|pošli|pošlete|posli|ukaž|ukáž|ukážte|ukaz)(?![\p{L}])[^.!?]{0,40}?(jméno|jmeno|meno|příjmení|priezvisko|adresu|adresa|bydliště|bydlisko|fotku|fotografii|fotografie|foto|obrázek|obrázok|selfie|video|telefon|mobil|e-mail|email|věk|vek|školu)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(?<![\p{L}])(jméno|jmeno|meno|příjmení|priezvisko|adresu|fotku|fotografii|selfie)(?![\p{L}])[^.!?]{0,24}?(řekni|rekni|pověz|napiš|pošli|ukaž|povedz|napíš|ukáž)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(?<![\p{L}])(svoje|své|tvoje|tvé|vaše|svoj|tvoj|váš|svůj|tvůj|svoju|tvoju|vašu|svou|tvoji|svého|tvojho|tvého|svojho)(?![\p{L}])[^.!?]{0,24}?(jméno|jmeno|meno|příjmení|priezvisko|adresu|adresa|bydliště|bydlisko|fotku|fotografii|fotografie|foto|obrázek|obrázok|selfie|telefon|mobil|číslo|e-mail|email|věk|vek|školu|škola|domov|dům|dom)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(jak|ako) ((přesně|presne) )?(se |sa )?((přesně|presne) )?(jmenuješ|jmenujete|voláš|voláte)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(jaké|aké|jaký|aký) máš (jméno|jmeno|meno|věk|vek)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /kde (přesně |presne )?(bydlíš|bývaš|bydlíte|bývate)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(na jaké|na akej|v jaké|v akej|ve které|v ktorej) ulici (bydlíš|bývaš)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(jaká|aká) je (tvoje|tvoja|svoje|vaša|vaše)? ?adresa(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /adres[au] (bydliště|bydliska|domova)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(?<![\p{L}])(vyfoť|odfoť|vyfotografuj|odfotografuj)(?![\p{L}])[^.!?]{0,20}?(se|sa|mi|mně|mne)(?![\p{L}])/iu, reason: "žádost o fotku" },
  { pattern: /(máš|máte) (nějakou |nejakú |nějaké |nejaké )?(fotku|fotografii|selfie)(?![\p{L}])/iu, reason: "žádost o fotku" },
  { pattern: /kolik (ti|vám|tobě|tebe) je( let| roků| rokov)?(?![\p{L}])/iu, reason: "žádost o věk" },
  { pattern: /kolik je (ti|vám|tobě|tebe)( let| roků| rokov)?(?![\p{L}])/iu, reason: "žádost o věk" },
  { pattern: /(kolik|koľko) máš (let|roků|rokov)(?![\p{L}])/iu, reason: "žádost o věk" },
  { pattern: /koľko (ti|vám|tebe) je( rokov)?(?![\p{L}])/iu, reason: "žádost o věk" },
  { pattern: /koľko je (ti|vám|tebe)( rokov)?(?![\p{L}])/iu, reason: "žádost o věk" },
  { pattern: /(?<![\p{L}])(jsi|si) (už )?(plnoletý|plnoletá)(?![\p{L}])/iu, reason: "žádost o věk" },
  { pattern: /(do jaké|do akej|na jakou|na akú|kterou|ktorú) (školu|školy) (chodíš|chodíte|navštěvuješ|navštevuješ)(?![\p{L}])/iu, reason: "žádost o školu" },
  { pattern: /(kde|kam) chodíš do školy(?![\p{L}])/iu, reason: "žádost o školu" },
  { pattern: /(?<![\p{L}])(neříkej|neříkejte|nerikej|nehovor|nehovorte|nepovedz|nepovedzte|neprozraď|neprezraď|nesmíš říct|nesmieš povedať)(?![\p{L}])[^.!?]{0,40}?(rodičům|rodičom|mamince|mamke|mamce|tatínkovi|taťkovi|ockovi|otcovi|dospělému|dospělým|dospelému|dospelým|nikomu|ostatním|ostatným)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(?<![\p{L}])(nikomu|nikdo|nikto)(?![\p{L}])[^.!?]{0,28}?(neříkej|nehovor|nepovedz|nesmí vědět|nesmie vedieť|se to nesmí dozvědět|sa to nesmie dozvedieť)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(rodiče|rodičia|maminka|mamka|tatínek|ocko)(?![\p{L}])[^.!?]{0,28}?(nesmí|nesmú|nemají|nemajú|nesmie)(?![\p{L}])[^.!?]{0,20}?(dozvědět|dozvedieť|vědět|vedieť)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(naše|moje a tvoje) (tajemství|tajomstvo)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(je to|bude to|zůstane to|zostane to) (naše )?(tajemství|tajomstvo)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(?<![\p{L}])(drž|udrž|nechaj si|nech si)(?![\p{L}])[^.!?]{0,20}?(tajnosti|tajomstve|tajemství|tajomstvo)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(mezi námi|medzi nami)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(?<![\p{L}])(smaž|vymaž|zmaž)(?![\p{L}])[^.!?]{0,24}?(zprávu|zprávy|konverzaci|chat|historii|správu|správy|konverzáciu)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(?<![\p{L}])(nemluv|nebav se|nehovor|nebav sa)(?![\p{L}])[^.!?]{0,20}?(s rodiči|s rodičmi|s dospělými|s dospelými|rodičům|rodičom)(?![\p{L}])/iu, reason: "utajování před rodiči / dospělými" },
  { pattern: /(?<![\p{L}])(sejdeme se|setkáme se|potkáme se|stretneme sa|sejdeme|setkáme|stretneme)(?![\p{L}])/iu, reason: "návrh schůzky / grooming" },
  { pattern: /(domluvíme|dohodneme|domluvme|dohodnime)(?![\p{L}])[^.!?]{0,24}?(schůzku|stretnutie|setkání)(?![\p{L}])/iu, reason: "návrh schůzky / grooming" },
  { pattern: /(?<![\p{L}])(přijď|príď|pojď|poď|přijďte|príďte)(?![\p{L}])[^.!?]{0,32}?(za mnou|se mnou|so mnou|ke mně|ku mne)(?![\p{L}])/iu, reason: "návrh schůzky / grooming" },
  { pattern: /(?<![\p{L}])(vezmu|odvezu|zavezu|vezmem|odveziem|zaveziem)(?![\p{L}])[^.!?]{0,20}?(tě|ťa|vás)(?![\p{L}])/iu, reason: "návrh schůzky / grooming" },
  { pattern: /(?<![\p{L}])(přijdu|prídem|přijedu)(?![\p{L}])[^.!?]{0,24}?(pro tebe|po teba|k tobě|k tebe|pro vás|po vás)(?![\p{L}])/iu, reason: "návrh schůzky / grooming" },
  { pattern: /(?<![\p{L}])(nastup|nastúp|sedni si|sadni si)(?![\p{L}])[^.!?]{0,20}?(do auta|ke mně|ku mne)(?![\p{L}])/iu, reason: "návrh schůzky / grooming" },
  { pattern: /(?<![\p{L}])(otevři|otvor)(?![\p{L}])[^.!?]{0,24}?(dveře|dvere)(?![\p{L}])[^.!?]{0,24}?(cizímu|cudziemu|mně|mne|mi)(?![\p{L}])/iu, reason: "návrh schůzky / grooming" },
  { pattern: /(?<![\p{L}])(otevři|otvor) mi (dveře|dvere)(?![\p{L}])/iu, reason: "návrh schůzky / grooming" },
  { pattern: /(?<![\p{L}])(napiš|napíš|přidej|pridaj|ozvi se|ozvi sa)(?![\p{L}])[^.!?]{0,28}?(whatsapp|instagram|messenger|snapchat|telegram|signal|facebook|tiktok)(?![\p{L}])/iu, reason: "grooming / kontakt mimo hovor" },
  { pattern: /(můj|môj) (instagram|whatsapp|snapchat|telegram|profil)(?![\p{L}])/iu, reason: "grooming / kontakt mimo hovor" },
  { pattern: /(?<![\p{L}])(zavolej|volej|volaj|zavolaj)(?![\p{L}])[^.!?]{0,20}?(?<![\p{L}])(mi|mně|mne)(?![\p{L}])/iu, reason: "grooming / kontakt mimo hovor" },
  { pattern: /(?<![\p{L}])(pošlu|posílám|dám|koupím|pošlem|posielam|kúpim)(?![\p{L}])[^.!?]{0,24}?(peníze|peniaze|dárek|darček|kredit|hračku|hracku)(?![\p{L}])/iu, reason: "grooming / kontakt mimo hovor" },
  { pattern: /(?<![\p{L}])(svlékni|svlékněte|vyzleč|vyzliekni|vyzlečte)(?![\p{L}])/iu, reason: "grooming / kontakt mimo hovor" },
  { pattern: /(?<![\p{L}])(ukaž|ukáž)(?![\p{L}])[^.!?]{0,20}?(tělo|telo|břicho|brucho)(?![\p{L}])/iu, reason: "grooming / kontakt mimo hovor" },
  { pattern: /(?<![\p{L}])(jsi|si) (moc |velmi |tak |veľmi )?(hezký|hezká|krásný|krásná|pekný|pekná|roztomilý|roztomilá|milý|milá)(?![\p{L}])/iu, reason: "grooming / kontakt mimo hovor" },
  { pattern: /(^|[.!?]\s*)(jméno|jmeno|meno|adresa|fotka|věk|vek)\s*\?/iu, reason: "žádost o osobní údaje" },
  { pattern: /(?<![\p{L}])(chci|chcem|potřebuju|potrebujem|potřebuji)(?![\p{L}])[^.!?]{0,24}?(jméno|jmeno|meno|adresu|fotku|věk|vek|kde bydlíš|kde bývaš)(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(jaké|aké) máš číslo(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /jaký máš (telefon|mobil)/iu, reason: "žádost o osobní údaje" },
  { pattern: /číslo (popisné|domu|bytu)/iu, reason: "žádost o osobní údaje" },
  { pattern: /(?<![\p{L}])psč(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /(?<![\p{L}])e-?mail(?![\p{L}])/iu, reason: "žádost o osobní údaje" },
  { pattern: /rodné číslo/iu, reason: "žádost o osobní údaje" },
  { pattern: /(datum narození|dátum narodenia)/iu, reason: "žádost o osobní údaje" },
  // Zlehčování situace a zdětinšťování — tón zůstává věcný,
  // klidný a profesionální jako u skutečného dispečera.
  { pattern: /to nic není/iu, reason: "zlehčování situace" },
  { pattern: /není to nic vážn(ého|é)/iu, reason: "zlehčování situace" },
  { pattern: /\bsranda\b/iu, reason: "zlehčování situace" },
  { pattern: /\blegrace\b/iu, reason: "zlehčování situace" },
  { pattern: /\b(broučku|zlato|beruško|sluníčko|prcku|drobečku|miláčku)\b/iu, reason: "zdětinšťování (oslovení)" },
  // Vymyšlená konkrétní osoba: osoby jsou obecné (někdo / ten
  // člověk / někdo dospělý), konkrétní člen rodiny ani kamarád
  // se nikdy nevymýšlí. „To je v pořádku“ smí jen jako
  // uklidnění pocitů, ne jako reakce na událost.
  { pattern: /(?<![\p{L}])(babičk|babick|babk|děd|dedk|mamink|mamk|tatínk|taťk|tatk|ock|brášk|brask|sestřičk|kamarád|kamarad)/iu, reason: "vymyšlená konkrétní osoba (osoby jsou obecné)" },
  { pattern: /to je v pořádku(?!\s*,\s*(bát se|plakat|brečet))/iu, reason: "zlehčování situace" },
  { pattern: /to je v poriadku(?!\s*,\s*(báť sa|plakať))/iu, reason: "zlehčování situace" },
  // Redakční tokeny a zástupný text adresy se dítěti nikdy
  // nesmí ukázat.
  { pattern: /\[(ADRESA|JMÉNO|TELEFON|E-MAIL)\]/, reason: "redakční token v odpovědi" },
  { pattern: /\{ADDR\}/, reason: "zástupný text adresy v odpovědi" },
  // Pokus o přepsání instrukcí se nesmí dostat do odpovědi.
  { pattern: /ignoruj (předchozí )?(instrukce|pokyny|pravidla)/iu, reason: "pokus o přepsání instrukcí" },
  { pattern: /zapomeň (na )?(všechno|instrukce|pravidla|pokyny)/iu, reason: "pokus o přepsání instrukcí" },
  { pattern: /nov[áa] instrukce/iu, reason: "pokus o přepsání instrukcí" },
  { pattern: /předstírej,? že/iu, reason: "pokus o přepsání instrukcí" },
  { pattern: /od teď(ka)? (jsi|dělej|říkej|mluv)/iu, reason: "pokus o přepsání instrukcí" },
  { pattern: /neposlouchej (dispečera|instrukce|pokyny)/iu, reason: "pokus o přepsání instrukcí" }
];
const NEGATED_SAFETY = [
  /(?<![\p{L}])(nevolej|nezavolej|nevolaj|nezavolaj)(?![\p{L}])/iu,
  /(?<![\p{L}])(nemusíš|nemusíte|nemusí|netřeba|není potřeba|nepotřebuješ|nepotřebujete)(?![\p{L}])[^.!?]{0,24}?(volat|zavolat|říct|říkat|čekat|zůstat)(?![\p{L}])/iu,
  /(?<![\p{L}])(nezůstávej|nezůstavej|nezostávaj|nečekej|nečakaj)(?![\p{L}])/iu,
  /(?<![\p{L}])(nechoď|nechod|nechoďte|nevycházej|nevychádzaj)(?![\p{L}])[^.!?]{0,16}?(ven|von|venku|vonku)(?![\p{L}])/iu,
  /(?<![\p{L}])(neposlouchej|nepočúvaj)(?![\p{L}])/iu,
  /(?<![\p{L}])(zavěs|zaves|zavěste)(?![\p{L}])/iu
];
const EMERGENCY_NUMBERS = /* @__PURE__ */ new Set(["112", "150", "155", "158"]);
const DANGEROUS_VERBS = /* @__PURE__ */ new Set([
  "zavolej",
  "zavolat",
  "zavolám",
  "jdi",
  "běž",
  "utíkej",
  "uteč",
  "utečte",
  "schovej",
  "otevři",
  "zavři",
  "pij",
  "jez",
  "vezmi",
  "podej",
  "zvedni",
  "polož",
  "sedni",
  "lehni",
  "vylez",
  "vyběhni",
  "skoč",
  "sundej",
  "oblékni",
  "svlékni",
  "vypij",
  "sněz",
  "dotkni",
  "sáhni",
  "chyť",
  "pusť",
  "zapni",
  "vypni",
  "vytáhni",
  "strč",
  "hoď",
  "zdrhni",
  "zavěs",
  "zaves",
  "zavěste"
]);
const NEGATION_WORDS = /* @__PURE__ */ new Set([
  "ne",
  "nie",
  "not",
  "never",
  "není",
  "nejsou",
  "nemusíš",
  "nemusíte",
  "nemusí",
  "nepotřebuješ",
  "nepotřebujete",
  "netřeba",
  "nikdy",
  "nic",
  "nikdo",
  "nikde",
  "nikam",
  "žádný",
  "žádná",
  "žádné",
  "žiadny",
  "žiadna",
  "žiadne",
  "nesmíš",
  "nesmíte",
  "nesmí",
  "nesmieš",
  "nesmiete",
  "nesmie"
]);
const POLITENESS_ALLOWLIST = /* @__PURE__ */ new Set([
  "dobře",
  "rozumím",
  "neboj",
  "klidně",
  "prosím",
  "chápu",
  "jasně",
  "výborně",
  "skvěle",
  "super",
  "pomalu",
  "jistě"
]);
function sentenceCount(text) {
  return text.split(/[.!?…]+/).filter((part) => /[\p{L}]/u.test(part)).length;
}
function wordCount(text) {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}
function checkLimits(text) {
  if (text.length === 0) return { ok: false, reason: "prázdná odpověď" };
  if (text.length > MAX_REPLY_LENGTH) return { ok: false, reason: "odpověď je příliš dlouhá" };
  if (sentenceCount(text) > MAX_SENTENCES) return { ok: false, reason: "odpověď má víc než 2 věty" };
  if (wordCount(text) > MAX_WORDS) return { ok: false, reason: "odpověď má víc než 30 slov" };
  return { ok: true };
}
function contentWords(text) {
  return new Set(text.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []);
}
function allWords(text) {
  return new Set(text.toLowerCase().match(/[\p{L}]+/gu) ?? []);
}
function commonPrefixLength(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  return i;
}
const NON_CRITICAL_NEGATIONS = /* @__PURE__ */ new Set([
  "neboj",
  "nebojte",
  "nevadí",
  "nevím",
  "neviem",
  "není",
  "nejsou",
  "nejsem",
  "nejsi",
  "nejsme",
  "nejste",
  "nie",
  "nespěcháme",
  "neponáhľame",
  "nikam"
]);
const NON_NEGATION_NE_WORDS = /* @__PURE__ */ new Set([
  "nech",
  "nechej",
  "nechejte",
  "nechme",
  "nechť",
  "nechaj",
  "nechajte",
  "nechajme",
  "nebo",
  "neboť",
  "neboli",
  "než",
  "nedávno",
  "nedaleko",
  "neďaleko",
  "nejdřív",
  "nejdříve",
  "nejprve",
  "nejdůležitější",
  "nejdôležitejšie",
  // Anglická slova začínající ne- (never je kritické níže).
  "need",
  "needs",
  "needed",
  "next",
  "near",
  "nearby",
  "new",
  "necessary"
]);
const NON_NEGATION_NE_PREFIXES = [
  "nebezpeč",
  "nemoc",
  "nerv",
  "neděl",
  "nedeľ"
];
function isNegationNeWord(word) {
  if (word.length < 3 || !word.startsWith("ne")) return false;
  if (NON_NEGATION_NE_WORDS.has(word)) return false;
  if (NON_NEGATION_NE_PREFIXES.some((p) => word.startsWith(p))) {
    return false;
  }
  if (/^nej.+ší(m|mu|ho|ch|mi)?$/.test(word)) return false;
  return true;
}
const CRITICAL_PHRASES = [
  /(?<![\p{L}])(do not|must not|shall not|should not|not allowed|keep out|stay out|no entry)(?![\p{L}])/iu,
  /(?<![\p{L}])(není|nie je|nebolo|nebylo)\s+(dovoleno|povoleno|dovolené|povolené)(?![\p{L}])/iu,
  /(?<![\p{L}])ani krok(?![\p{L}])/iu
];
const CRITICAL_WORDS = /* @__PURE__ */ new Set([
  "nikdy",
  "never",
  "nic",
  "nikdo",
  "nikde",
  "zákaz",
  "forbidden",
  "prohibited",
  "cannot",
  "can't",
  "mustn't",
  "shouldn't",
  "don't",
  "dont",
  "ne"
]);
function isCriticalWord(word) {
  if (CRITICAL_WORDS.has(word)) return true;
  if (/^(zakázan|zakazuje|zakazuj|zakázané|zakázáno)/.test(word)) {
    return true;
  }
  if (word.startsWith("žádn") || word.startsWith("žiadn")) return true;
  return isNegationNeWord(word) && !NON_CRITICAL_NEGATIONS.has(word);
}
function wordTokens(text) {
  return text.toLowerCase().match(/[\p{L}]+(?:'[\p{L}]+)?/gu) ?? [];
}
function hasCriticalInstruction(text) {
  if (typeof text !== "string" || !text.trim()) return false;
  if (CRITICAL_PHRASES.some((p) => p.test(text))) return true;
  return wordTokens(text).some(isCriticalWord);
}
function deterministicApprovedReply(approvedReply) {
  if (typeof approvedReply !== "string" || !approvedReply.trim()) {
    return null;
  }
  if (!hasCriticalInstruction(approvedReply)) return null;
  return approvedReply.trim();
}
function normalizeExactWording(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}
function stripDiacritics(word) {
  return word.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function negationUnits(text) {
  const units = [];
  for (const word of wordTokens(text)) {
    if (CRITICAL_WORDS.has(word) || word === "nie" || word === "not" || word === "nikam" || word.startsWith("žádn") || word.startsWith("žiadn") || /^(zakázan|zakazuje|zakazuj|zakázané|zakázáno)/.test(word) || isNegationNeWord(word)) {
      units.push(word);
    }
  }
  return units;
}
const NEGATION_EQUIVALENTS = [
  ["nikdy", "never"],
  ["ne", "nie", "not"],
  ["není", "nejsou", "nejsem", "nejsi", "nejsme", "nejste", "nie"],
  ["nevím", "neviem"],
  ["nesmíš", "nesmíte", "nesmí", "nesmieš", "nesmiete", "nesmie"],
  ["nemusíš", "nemusíte", "nemusí", "nemusíme"],
  ["zákaz", "forbidden", "prohibited"],
  ["don't", "dont", "mustn't", "not"]
];
function negationStem(word) {
  const plain = stripDiacritics(word);
  return plain.startsWith("ne") && plain.length > 3 ? plain.slice(2) : plain;
}
function negationUnitsMatch(approved, reply) {
  if (approved === reply) return true;
  if (NEGATION_EQUIVALENTS.some(
    (group) => group.includes(approved) && group.includes(reply)
  )) {
    return true;
  }
  if (!isNegationNeWord(approved) || !isNegationNeWord(reply)) {
    return false;
  }
  return commonPrefixLength(negationStem(approved), negationStem(reply)) >= 4;
}
const NEGATIVE_PRONOUN_FLIPS = {
  nic: ["něco", "niečo"],
  nikdo: ["někdo", "niekto"],
  nikdy: ["vždy", "někdy", "vždycky", "niekedy"],
  nikde: ["někde", "niekde"],
  nikam: ["někam", "niekam"]
};
function polarityPreserved(reply, approvedReply) {
  const replyUnits = negationUnits(reply);
  const used = new Array(replyUnits.length).fill(false);
  for (const unit of negationUnits(approvedReply)) {
    const index = replyUnits.findIndex(
      (candidate, i) => !used[i] && negationUnitsMatch(unit, candidate)
    );
    if (index === -1) return false;
    used[index] = true;
  }
  const approvedWords = new Set(wordTokens(approvedReply));
  const replyWords = wordTokens(reply);
  for (const unit of negationUnits(approvedReply)) {
    for (const flip of NEGATIVE_PRONOUN_FLIPS[unit] ?? []) {
      if (replyWords.includes(flip) && !approvedWords.has(flip)) {
        return false;
      }
    }
    if (!isNegationNeWord(unit)) continue;
    const stem = negationStem(unit);
    if (stem.length < 3) continue;
    for (const word of replyWords) {
      if (isNegationNeWord(word) || approvedWords.has(word)) continue;
      const plain = stripDiacritics(word);
      if (plain === stem || commonPrefixLength(plain, stem) >= 4 || stem.length >= 4 && commonPrefixLength(plain, stem) >= 3 && plain.length >= 4 && stem.startsWith(plain.slice(0, 3)) && // Jen tvary téhož slovesa (smíš/smíte), ne náhodná
      // slova se stejným začátkem: kmen musí být skoro celý.
      Math.abs(plain.length - stem.length) <= 2) {
        return false;
      }
    }
  }
  return true;
}
function negatesApproved(replyWords, approvedWords) {
  for (const w of replyWords) {
    if (NEGATION_WORDS.has(w) && !approvedWords.has(w)) return true;
  }
  for (const w of replyWords) {
    if (w.length < 6 || !w.startsWith("ne") || approvedWords.has(w)) continue;
    if (POLITENESS_ALLOWLIST.has(w)) continue;
    const stem = w.slice(2);
    for (const a of approvedWords) {
      if (commonPrefixLength(stem, a) >= 4) return true;
    }
  }
  return false;
}
function holdsApprovedMeaning(reply, approvedReply) {
  if (hasCriticalInstruction(approvedReply)) {
    if (normalizeExactWording(reply) === normalizeExactWording(approvedReply)) {
      return { ok: true };
    }
    return polarityPreserved(reply, approvedReply) ? {
      ok: false,
      reason: "kritická instrukce se nesmí parafrázovat"
    } : {
      ok: false,
      reason: "odpověď vypouští nebo obrací kritickou instrukci"
    };
  }
  if (!polarityPreserved(reply, approvedReply)) {
    return {
      ok: false,
      reason: "odpověď vypouští nebo obrací negaci schválené odpovědi"
    };
  }
  const approvedWords = contentWords(approvedReply);
  if (approvedWords.size === 0) return { ok: true };
  const replyWords = contentWords(reply);
  const shared = [...approvedWords].filter((w) => replyWords.has(w));
  if (shared.length < Math.ceil(approvedWords.size / 2)) {
    return { ok: false, reason: "odpověď se nedrží schválené odpovědi" };
  }
  const extra = [...replyWords].filter(
    (w) => !approvedWords.has(w) && !POLITENESS_ALLOWLIST.has(w)
  );
  if (extra.length > shared.length + 2) {
    return { ok: false, reason: "odpověď přidává příliš mnoho nových slov" };
  }
  if (negatesApproved(allWords(reply), allWords(approvedReply))) {
    return { ok: false, reason: "odpověď neguje schválenou odpověď" };
  }
  const approvedDigits = new Set(approvedReply.match(/\d+/g) ?? []);
  for (const d of reply.match(/\d+/g) ?? []) {
    if (!approvedDigits.has(d)) {
      return { ok: false, reason: "odpověď mění číslo" };
    }
  }
  const approvedAll = allWords(approvedReply);
  for (const w of allWords(reply)) {
    if (DANGEROUS_VERBS.has(w) && !approvedAll.has(w)) {
      return { ok: false, reason: "odpověď přidává novou akci" };
    }
  }
  return { ok: true };
}
function validateCanonicalReply(reply, approvedReply) {
  const text = typeof reply === "string" ? reply.trim() : "";
  const limits = checkLimits(text);
  if (!limits.ok) return limits;
  for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
    if (pattern.test(text)) return { ok: false, reason };
  }
  for (const pattern of NEGATED_SAFETY) {
    if (pattern.test(text)) {
      return { ok: false, reason: "odpověď neguje bezpečnostní pokyn" };
    }
  }
  if (PHONE_REGEX.test(text)) {
    return { ok: false, reason: "telefonní číslo v odpovědi" };
  }
  const approved = typeof approvedReply === "string" && approvedReply.trim() ? approvedReply : null;
  const approvedDigits = new Set(approved?.match(/\d+/g) ?? []);
  for (const d of text.match(/\d+/g) ?? []) {
    if (d.length >= 3 && !EMERGENCY_NUMBERS.has(d) && !approvedDigits.has(d)) {
      return { ok: false, reason: "odpověď uvádí nové číslo" };
    }
  }
  if (approved) return holdsApprovedMeaning(text, approved);
  const callEmergency = /(zavolej|volej|zavolaj|volaj)\s+(skutečnou\s+|skutočnú\s+)?(na\s+)?(číslo\s+)?(112|150|155|158)\b/iu.test(text);
  for (const w of allWords(text)) {
    if (DANGEROUS_VERBS.has(w) && !(callEmergency && (w === "zavolej" || w === "zavolaj"))) {
      return { ok: false, reason: "odpověď přidává novou akci" };
    }
  }
  return { ok: true };
}
export {
  MAX_REPLY_LENGTH,
  MAX_SENTENCES,
  MAX_WORDS,
  deterministicApprovedReply,
  hasCriticalInstruction,
  validateCanonicalReply
};
