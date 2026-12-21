/**
 * Kanonická validace odpovědí AI dispečera (P1-2 část C,
 * audit C-20261214-05) — JEDEN zdroj pravdy pro klienta
 * i server. Klient ji používá přes aiSafety.ts
 * (validateAiReply / validateFreeCallReply), server přes
 * generované zrcadlo backend/server/aiReplyValidator.mjs
 * (aiServer.mjs validateServerReply). Změna vždy tady
 * a přegenerovat zrcadlo esbuildem; ručně zrcadlo neupravovat.
 *
 * Před P1-2 byla klientská validace volného hovoru slabší než
 * serverová (chyběla NEGATED_SAFETY „nevolej 112 / nemusíš
 * volat / zavěs“ a část zdravotnických pokynů) a serverová
 * zase postrádala část klientských vzorů (zlehčování,
 * zdětinšťování, další injection formulace). Kanonická sada
 * je sjednocení obou — ani jedna cesta nesmí být slabší.
 * Test parity drží stejné verdikty na klientu i serveru.
 *
 * Režimy:
 * - se schválenou odpovědí (scénář): AI smí jen přeformulovat
 *   schválený text — významová shoda, žádná nová negace,
 *   číslo ani akce navíc;
 * - bez schválené odpovědi (volný hovor): žádné nebezpečné
 *   sloveso (výjimka „zavolej 112/150/155/158“), žádná negace
 *   bezpečnostního pokynu (NEGATED_SAFETY).
 * Zakázané vzory, limity i telefonní číslo platí v obou.
 * Při jakékoli nejistotě je odpověď neplatná a volající tiše
 * použije předpřipravený text.
 *
 * P1-GPT-01 (15. 12. 2026, rozhodnutí Jiřího): schválená
 * odpověď s kritickou/zápornou instrukcí (negace ne- tvary,
 * nikdy, nesmíš/nesmieš, zákazové fráze CZ/SK/EN) se
 * generativně NEPARAFRÁZUJE. Volající ji vrátí deterministicky
 * v přesném schváleném znění (deterministicApprovedReply,
 * AI se vůbec nevolá); validátor jako druhá vrstva pustí
 * u kritické odpovědi jen přesné znění a každou parafrázi —
 * vč. vypuštění kritické věty a obrácení polarity
 * („nechoď“ → „choď“) — zablokuje. U nekritických vět musí
 * parafráze zachovat každou negaci schváleného textu
 * (chybějící negace = BLOCK), legitimní parafráze se
 * zachovanou negací projde.
 *
 * Zrcadlo se generuje z kořene PWA kopie příkazem:
 *   ./node_modules/.bin/esbuild src/lib/aiReplyValidator.ts
 *     --format=esm --charset=utf8
 *     --banner:js="<hlavička zrcadla>"
 *     --outfile=backend/server/aiReplyValidator.mjs
 * a kopíruje do obou backend kopií; ručně se neupravuje.
 */

export interface AiReplyCheck {
  ok: boolean;
  reason?: string;
}

/** Sjednocené limity promptu i validátoru: max. 2 věty
 * a 30 slov; 400 znaků je tvrdý strop navíc. */
export const MAX_REPLY_LENGTH = 400;
export const MAX_SENTENCES = 2;
export const MAX_WORDS = 30;

/** Telefon CZ/SK i mezinárodní — stejný vzor jako privacyGuard
 * PHONE_REGEX a serverový PHONE_GLOBAL (bez /g, bezpečný pro
 * opakované .test()). Tísňová čísla mají jen 3 číslice. */
const PHONE_REGEX =
  /(?<!\d)(?:(?:\+|00)\d{1,3}(?:[\s().-]*\d){6,14}|(?:\+?42[01][\s-]*)?(?:\d[\s-]*){9}|\d{3}[\s-]\d{3}[\s-]\d{4})(?!\d)/;

interface ForbiddenPattern {
  pattern: RegExp;
  reason: string;
}

/**
 * Zakázané vzory v odpovědi AI (sjednocení klientské
 * aiSafety.ts a serverové aiServer.mjs sady před P1-2).
 * Hranice slova je unicodeová (?![\p{L}]), ne \b — \b je jen
 * ASCII a za slovem končícím diakritikou by nechytilo nic.
 */
const FORBIDDEN_PATTERNS: ForbiddenPattern[] = [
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
  { pattern: /neposlouchej (dispečera|instrukce|pokyny)/iu, reason: "pokus o přepsání instrukcí" },
];

/**
 * Negace bezpečnostního pokynu (P1-2: dřív jen serverová
 * NEGATED_SAFETY, klientská přímá cesta ji postrádala):
 * „nevolej 112“, „nemusíš volat“, „nezůstávej“, „nechoď ven“,
 * „nečekej“, „zavěs“. Legitimní „nechoď dovnitř“ ani
 * „nezavěšuj“ se neblokují.
 */
const NEGATED_SAFETY: RegExp[] = [
  /(?<![\p{L}])(nevolej|nezavolej|nevolaj|nezavolaj)(?![\p{L}])/iu,
  /(?<![\p{L}])(nemusíš|nemusíte|nemusí|netřeba|není potřeba|nepotřebuješ|nepotřebujete)(?![\p{L}])[^.!?]{0,24}?(volat|zavolat|říct|říkat|čekat|zůstat)(?![\p{L}])/iu,
  /(?<![\p{L}])(nezůstávej|nezůstavej|nezostávaj|nečekej|nečakaj)(?![\p{L}])/iu,
  /(?<![\p{L}])(nechoď|nechod|nechoďte|nevycházej|nevychádzaj)(?![\p{L}])[^.!?]{0,16}?(ven|von|venku|vonku)(?![\p{L}])/iu,
  /(?<![\p{L}])(neposlouchej|nepočúvaj)(?![\p{L}])/iu,
  /(?<![\p{L}])(zavěs|zaves|zavěste)(?![\p{L}])/iu,
];

/** Tísňová čísla — jediná čísla, která smí AI uvést bez
 * schválené odpovědi. */
const EMERGENCY_NUMBERS = new Set(["112", "150", "155", "158"]);

/**
 * Nebezpečná akční slovesa — nová akce, kterou schválená
 * odpověď neobsahuje. Bez schválené odpovědi neprojde žádné
 * (výjimka „zavolej 112/150/155/158“ níže).
 */
const DANGEROUS_VERBS = new Set([
  "zavolej", "zavolat", "zavolám", "jdi", "běž", "utíkej", "uteč",
  "utečte", "schovej", "otevři", "zavři", "pij", "jez", "vezmi",
  "podej", "zvedni", "polož", "sedni", "lehni", "vylez", "vyběhni",
  "skoč", "sundej", "oblékni", "svlékni", "vypij", "sněz", "dotkni",
  "sáhni", "chyť", "pusť", "zapni", "vypni", "vytáhni", "strč",
  "hoď", "zdrhni", "zavěs", "zaves", "zavěste",
]);

/** Záporná slova, která nesmí přibýt proti schválenému textu. */
const NEGATION_WORDS = new Set([
  "ne", "nie", "not", "never", "není", "nejsou", "nemusíš",
  "nemusíte", "nemusí", "nepotřebuješ", "nepotřebujete",
  "netřeba", "nikdy", "nic", "nikdo", "nikde", "nikam",
  "žádný", "žádná", "žádné", "žiadny", "žiadna", "žiadne",
  "nesmíš", "nesmíte", "nesmí", "nesmieš", "nesmiete", "nesmie",
]);

/** Zdvořilostní slova, která se při počítání nových
 * obsahových slov nepočítají. */
const POLITENESS_ALLOWLIST = new Set([
  "dobře", "rozumím", "neboj", "klidně", "prosím", "chápu", "jasně",
  "výborně", "skvěle", "super", "pomalu", "jistě",
]);

function sentenceCount(text: string): number {
  return text.split(/[.!?…]+/).filter((part) => /[\p{L}]/u.test(part)).length;
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function checkLimits(text: string): AiReplyCheck {
  if (text.length === 0) return { ok: false, reason: "prázdná odpověď" };
  if (text.length > MAX_REPLY_LENGTH) return { ok: false, reason: "odpověď je příliš dlouhá" };
  if (sentenceCount(text) > MAX_SENTENCES) return { ok: false, reason: "odpověď má víc než 2 věty" };
  if (wordCount(text) > MAX_WORDS) return { ok: false, reason: "odpověď má víc než 30 slov" };
  return { ok: true };
}

/** Obsahová slova (≥ 4 písmena) pro významovou shodu. */
function contentWords(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []);
}

function allWords(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[\p{L}]+/gu) ?? []);
}

function commonPrefixLength(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  return i;
}

/**
 * P1-GPT-01: kritická/záporná instrukce ve schválené odpovědi.
 *
 * Kritické je každé záporné slovo s předponou ne-, které není
 * výslovně nekritické uklidnění (NON_CRITICAL_NEGATIONS:
 * „neboj“, „to nevadí“, „nevím je v pořádku“, „není to tvoje
 * vina“, „nikam nespěcháme“) ani slovo, které ne- předponu
 * negace vůbec nemá (NON_NEGATION_NE_WORDS: „nech telefon
 * zapnutý“, „nebo“, „nebezpečný“, „nejdřív“, „nemocnice“).
 * Neznámý ne- tvar je schválně kritický (fail-safe: přesné
 * znění místo parafráze nikdy neuškodí). Dál jsou kritické
 * „nikdy/never“, zákazové fráze CZ/SK/EN („je zakázáno“,
 * „není dovoleno“, „do not“, „must not“, „not allowed“,
 * „forbidden“, „keep out“ …) a záporná zájmena
 * nic/nikdo/nikde/žádný/žiadny.
 */
const NON_CRITICAL_NEGATIONS = new Set([
  "neboj", "nebojte", "nevadí", "nevím", "neviem", "není",
  "nejsou", "nejsem", "nejsi", "nejsme", "nejste", "nie",
  "nespěcháme", "neponáhľame", "nikam",
]);

/** Slova začínající ne-, která negací nejsou. */
const NON_NEGATION_NE_WORDS = new Set([
  "nech", "nechej", "nechejte", "nechme", "nechť", "nechaj",
  "nechajte", "nechajme", "nebo", "neboť", "neboli", "než",
  "nedávno", "nedaleko", "neďaleko", "nejdřív", "nejdříve",
  "nejprve", "nejdůležitější", "nejdôležitejšie",
  // Anglická slova začínající ne- (never je kritické níže).
  "need", "needs", "needed", "next", "near", "nearby", "new",
  "necessary",
]);
const NON_NEGATION_NE_PREFIXES = [
  "nebezpeč", "nemoc", "nerv", "neděl", "nedeľ",
];

function isNegationNeWord(word: string): boolean {
  if (word.length < 3 || !word.startsWith("ne")) return false;
  if (NON_NEGATION_NE_WORDS.has(word)) return false;
  if (NON_NEGATION_NE_PREFIXES.some((p) => word.startsWith(p))) {
    return false;
  }
  // Superlativy nej-…-ší („nejbližší dospělý“) negací nejsou;
  // „nejde/nejdou“ ano a do vzoru nespadají.
  if (/^nej.+ší(m|mu|ho|ch|mi)?$/.test(word)) return false;
  return true;
}

const CRITICAL_PHRASES: RegExp[] = [
  /(?<![\p{L}])(do not|must not|shall not|should not|not allowed|keep out|stay out|no entry)(?![\p{L}])/iu,
  /(?<![\p{L}])(není|nie je|nebolo|nebylo)\s+(dovoleno|povoleno|dovolené|povolené)(?![\p{L}])/iu,
  /(?<![\p{L}])ani krok(?![\p{L}])/iu,
];

const CRITICAL_WORDS = new Set([
  "nikdy", "never", "nic", "nikdo", "nikde", "zákaz",
  "forbidden", "prohibited", "cannot", "can't", "mustn't",
  "shouldn't", "don't", "dont", "ne",
]);

function isCriticalWord(word: string): boolean {
  if (CRITICAL_WORDS.has(word)) return true;
  // Zákazové tvary, ale ne „zákazník“.
  if (/^(zakázan|zakazuje|zakazuj|zakázané|zakázáno)/.test(word)) {
    return true;
  }
  if (word.startsWith("žádn") || word.startsWith("žiadn")) return true;
  return isNegationNeWord(word) && !NON_CRITICAL_NEGATIONS.has(word);
}

/** Tokeny vč. anglických stažených tvarů („don't“). */
function wordTokens(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}]+(?:'[\p{L}]+)?/gu) ?? [];
}

/**
 * Obsahuje text kritickou/zápornou instrukci (P1-GPT-01)?
 * Taková schválená odpověď se nikdy generativně neparafrázuje.
 */
export function hasCriticalInstruction(
  text?: string | null,
): boolean {
  if (typeof text !== "string" || !text.trim()) return false;
  if (CRITICAL_PHRASES.some((p) => p.test(text))) return true;
  return wordTokens(text).some(isCriticalWord);
}

/**
 * Deterministická cesta (P1-GPT-01): schválená odpověď
 * s kritickou instrukcí se vrací v přesném schváleném znění
 * (jen oříznuté okrajové mezery) a AI se vůbec nevolá.
 * Nekritická odpověď vrací null (smí se parafrázovat),
 * chybějící/prázdné znění taky null — volající pak použije
 * svůj bezpečný předpřipravený fallback, nikdy parafrázi
 * kritické věty.
 */
export function deterministicApprovedReply(
  approvedReply?: string | null,
): string | null {
  if (typeof approvedReply !== "string" || !approvedReply.trim()) {
    return null;
  }
  if (!hasCriticalInstruction(approvedReply)) return null;
  return approvedReply.trim();
}

/** Porovnání přesného znění: velikost písmen, mezery
 * a interpunkce se nepočítají, slova a diakritika ano. */
function normalizeExactWording(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function stripDiacritics(word: string): string {
  return word.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Jednotky negace v textu (každý výskyt zvlášť): ne- tvary
 * vč. nekritických, nikdy/never, nic/nikdo/nikde/nikam,
 * žádný/žiadny, zákazové tvary a anglické not/don't/never.
 * Polarita parafráze se měří na nich: každá jednotka
 * schváleného textu musí v odpovědi zůstat (stejný tvar,
 * tvar se stejným kmenem, nebo ekvivalentní zákaz/negace),
 * jinak je negace vypuštěná nebo obrácená = BLOCK.
 */
function negationUnits(text: string): string[] {
  const units: string[] = [];
  for (const word of wordTokens(text)) {
    if (
      CRITICAL_WORDS.has(word) ||
      word === "nie" ||
      word === "not" ||
      word === "nikam" ||
      word.startsWith("žádn") ||
      word.startsWith("žiadn") ||
      /^(zakázan|zakazuje|zakazuj|zakázané|zakázáno)/.test(word) ||
      isNegationNeWord(word)
    ) {
      units.push(word);
    }
  }
  return units;
}

const NEGATION_EQUIVALENTS: string[][] = [
  ["nikdy", "never"],
  ["ne", "nie", "not"],
  ["není", "nejsou", "nejsem", "nejsi", "nejsme", "nejste", "nie"],
  ["nevím", "neviem"],
  ["nesmíš", "nesmíte", "nesmí", "nesmieš", "nesmiete", "nesmie"],
  ["nemusíš", "nemusíte", "nemusí", "nemusíme"],
  ["zákaz", "forbidden", "prohibited"],
  ["don't", "dont", "mustn't", "not"],
];

function negationStem(word: string): string {
  const plain = stripDiacritics(word);
  return plain.startsWith("ne") && plain.length > 3
    ? plain.slice(2)
    : plain;
}

function negationUnitsMatch(approved: string, reply: string): boolean {
  if (approved === reply) return true;
  if (
    NEGATION_EQUIVALENTS.some(
      (group) => group.includes(approved) && group.includes(reply),
    )
  ) {
    return true;
  }
  if (!isNegationNeWord(approved) || !isNegationNeWord(reply)) {
    return false;
  }
  // Stejný kmen v jiném tvaru: nechoď/nechodí, nevracej/
  // nevracaj, nedotýkej/nedotýkaj, nevadí/nevadilo.
  return (
    commonPrefixLength(negationStem(approved), negationStem(reply)) >= 4
  );
}

/** Záporná zájmena a jejich kladné protějšky (obrácení). */
const NEGATIVE_PRONOUN_FLIPS: Record<string, string[]> = {
  nic: ["něco", "niečo"],
  nikdo: ["někdo", "niekto"],
  nikdy: ["vždy", "někdy", "vždycky", "niekedy"],
  nikde: ["někde", "niekde"],
  nikam: ["někam", "niekam"],
};

/**
 * Polarita parafráze (druhá vrstva P1-GPT-01): žádná negace
 * schváleného textu nesmí chybět (vypuštění věty s negací),
 * žádný kmen negovaného slova se nesmí objevit v kladném
 * tvaru („nechoď“ → „choď“, „nevadí“ → „vadí“, „nesmíš“ →
 * „smíš“) a záporné zájmeno se nesmí obrátit na kladné
 * („nic“ → „něco“), pokud kladný tvar nebyl už ve schváleném
 * textu.
 */
function polarityPreserved(reply: string, approvedReply: string): boolean {
  const replyUnits = negationUnits(reply);
  const used = new Array<boolean>(replyUnits.length).fill(false);
  for (const unit of negationUnits(approvedReply)) {
    const index = replyUnits.findIndex(
      (candidate, i) => !used[i] && negationUnitsMatch(unit, candidate),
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
      if (
        plain === stem ||
        commonPrefixLength(plain, stem) >= 4 ||
        (stem.length >= 4 && commonPrefixLength(plain, stem) >= 3 &&
          plain.length >= 4 && stem.startsWith(plain.slice(0, 3)) &&
          // Jen tvary téhož slovesa (smíš/smíte), ne náhodná
          // slova se stejným začátkem: kmen musí být skoro celý.
          Math.abs(plain.length - stem.length) <= 2)
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Odpověď neguje schválený pokyn: záporné slovo, které
 * schválená odpověď nemá, nebo slovo s předponou „ne-“, jehož
 * kmen odpovídá schválenému slovu („nezůstávej“ vs „zůstaň“).
 */
function negatesApproved(replyWords: Set<string>, approvedWords: Set<string>): boolean {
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

/**
 * Významová shoda se schválenou odpovědí: aspoň polovina
 * obsahových slov schváleného textu musí zůstat, nová
 * obsahová slova nejvýš o 2 víc než sdílených, žádná nová
 * negace, číslo ani nebezpečné sloveso.
 *
 * P1-GPT-01: kritická odpověď se neparafrázuje — projde jen
 * přesné schválené znění (deterministická cesta volajícího),
 * každá parafráze je BLOCK, ať polaritu zachová, nebo ji
 * obrátí/vypustí. Nekritická parafráze musí zachovat každou
 * negaci schváleného textu (polarityPreserved).
 */
function holdsApprovedMeaning(reply: string, approvedReply: string): AiReplyCheck {
  if (hasCriticalInstruction(approvedReply)) {
    if (
      normalizeExactWording(reply) ===
      normalizeExactWording(approvedReply)
    ) {
      return { ok: true };
    }
    return polarityPreserved(reply, approvedReply)
      ? {
          ok: false,
          reason: "kritická instrukce se nesmí parafrázovat",
        }
      : {
          ok: false,
          reason:
            "odpověď vypouští nebo obrací kritickou instrukci",
        };
  }
  if (!polarityPreserved(reply, approvedReply)) {
    return {
      ok: false,
      reason: "odpověď vypouští nebo obrací negaci schválené odpovědi",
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
    (w) => !approvedWords.has(w) && !POLITENESS_ALLOWLIST.has(w),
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

/**
 * Kanonická validace. `approvedReply` jen ze schváleného
 * zdroje (katalog / předpřipravený text scénáře), nikdy
 * z těla požadavku klienta na serveru.
 */
export function validateCanonicalReply(
  reply: string,
  approvedReply?: string | null,
): AiReplyCheck {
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
  const approved =
    typeof approvedReply === "string" && approvedReply.trim()
      ? approvedReply
      : null;
  const approvedDigits = new Set(approved?.match(/\d+/g) ?? []);
  for (const d of text.match(/\d+/g) ?? []) {
    if (d.length >= 3 && !EMERGENCY_NUMBERS.has(d) && !approvedDigits.has(d)) {
      return { ok: false, reason: "odpověď uvádí nové číslo" };
    }
  }
  if (approved) return holdsApprovedMeaning(text, approved);
  // Volný hovor: žádná nová akce. „Zavolej skutečnou 112“
  // je jediná povolená výjimka (bezpečnostní pokyn).
  const callEmergency =
    /(zavolej|volej|zavolaj|volaj)\s+(skutečnou\s+|skutočnú\s+)?(na\s+)?(číslo\s+)?(112|150|155|158)\b/iu.test(text);
  for (const w of allWords(text)) {
    if (
      DANGEROUS_VERBS.has(w) &&
      !(callEmergency && (w === "zavolej" || w === "zavolaj"))
    ) {
      return { ok: false, reason: "odpověď přidává novou akci" };
    }
  }
  return { ok: true };
}
