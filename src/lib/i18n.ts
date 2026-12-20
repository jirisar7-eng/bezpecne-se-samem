/**
 * Slovenština (1.18.7) — překladová vrstva cs → sk.
 *
 * Architektura: zdrojové texty aplikace zůstávají česky (jedna
 * platforma, jeden zdroj pravdy pro obsah scénářů, výuky, nápovědy
 * i podmínek). Při zvolené slovenštině se text překládá touto
 * vrstvou: nejdřív přesný slovník celých frází (PHRASES), pak
 * slovník slov (WORDS) a nakonec pravidelné hláskové rozdíly
 * češtiny a slovenštiny (ř→r, ě→e, ů→ú, ou→ú ve vybraných
 * koncovkách…). Překládají se zobrazené texty (DOM), texty pro
 * předčítání, systémový prompt AI dispečera i databáze otázek —
 * všude stejnou funkcí `translateSk`, takže parita cs/sk je
 * testovatelná nad daty (tests/i18n187.test.ts).
 *
 * Čísla 112/150/155/158 (i 116 111) se nikdy nemění.
 * Uživatelské vstupy (jméno, adresa, vlastní situace) se nepřekládají:
 * DOM vrstva přeskakuje prvky s `data-no-translate` a hodnoty polí.
 *
 * Překlad je slovníkový (slovník + pravidla); u slovenských podmínek
 * je uvedeno, že rozhodující je české znění.
 */

import type { AppLanguage } from "../types";

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  cs: "Čeština",
  sk: "Slovenčina",
};

/** BCP-47 značka jazyka pro TTS/STT. */
export function speechLang(language: AppLanguage | undefined): string {
  return language === "sk" ? "sk-SK" : "cs-CZ";
}

/** Přesné fráze — klíčové texty UI a bezpečnosti (přednost před slovy). */
export const PHRASES_SK: Record<string, string> = {
  // Oprava nesmyslné otázky na telefon (15. 12. 2026): dítě právě volá.
  "Změnilo se něco? Vidíš už někoho známého?": "Zmenilo sa niečo? Vidíš už niekoho známeho?",
  "Ano, vidím někoho známého.": "Áno, vidím niekoho známeho.",
  "Dobře. Zůstaň na místě a zamávej na něj.": "Dobre. Zostaň na mieste a zamávaj na neho.",
  "Ne, pořád nikoho nevidím.": "Nie, stále nikoho nevidím.",
  "Dobře, že to říkáš. Zůstaň na místě, jsem tu s tebou.": "Dobre, že to hovoríš. Zostaň na mieste, som tu s tebou.",
  "To nevadí. Rozhlédni se pomalu kolem.": "To nevadí. Rozhliadni sa pomaly okolo.",
  "Vidíš plameny, nebo jen kouř?": "Vidíš plamene, alebo len dym?",
  "Vidíš ceduli s názvem ulice nebo obchodu?": "Vidíš tabuľu s názvom ulice alebo obchodu?",
  "Je kůže červená, nebo má puchýře?": "Je koža červená, alebo má pľuzgiere?",
  "Cítíš plyn i venku?": "Cítiš plyn aj vonku?",
  "Znáš číslo na někoho dospělého, koho znáš?": "Poznáš číslo na niekoho dospelého, koho poznáš?",
  // Obrázky rozhodovacích příběhů R01–R30: alt texty CZ → SK.
  "Sam sleduje člověka u stolu, který se drží za krk a nemůže mluvit.": "Sam sleduje človeka pri stole, ktorý sa drží za krk a nemôže hovoriť.",
  "Sam na břehu rybníka, člověk ve vodě mává rukou a volá o pomoc.": "Sam na brehu rybníka, človek vo vode máva rukou a volá o pomoc.",
  "Sam v zahradě, člověk na lavičce se drží za ruku po bodnutí včelou.": "Sam v záhrade, človek na lavičke sa drží za ruku po bodnutí včelou.",
  "Sam u cesty v parku, dítě s helmou sedí u spadlého kola a drží se za ruku.": "Sam pri ceste v parku, dieťa s prilbou sedí pri spadnutom bicykli a drží sa za ruku.",
  "Sam v obýváku, dítě na pohovce se drží za břicho, na stole je otevřená krabička s léky.": "Sam v obývačke, dieťa na pohovke sa drží za brucho, na stole je otvorená škatuľka s liekmi.",
  "Sam v obýváku, člověk leží na boku na koberci a dítě u něj klečí.": "Sam v obývačke, človek leží na boku na koberci a dieťa pri ňom kľačí.",
  "Sam v kuchyni, člověk sedí a drží si na ruce složený čistý hadřík.": "Sam v kuchyni, človek sedí a drží si na ruke zloženú čistú handričku.",
  "Sam v kuchyni, z konvice stoupá pára a člověk si drží zápěstí.": "Sam v kuchyni, z kanvice stúpa para a človek si drží zápästie.",
  "Sam v obýváku, člověk leží bez pohybu na koberci a dítě se ho dotýká na rameni.": "Sam v obývačke, človek leží bez pohybu na koberci a dieťa sa ho dotýka na ramene.",
  "Sam v kuchyni, člověk si drží prst zabalený v hadříku, na lince je prkénko se zeleninou.": "Sam v kuchyni, človek si drží prst zabalený v handričke, na linke je doska so zeleninou.",
  "Sam v parku, dítě si drží ruku a opodál stojí pes na vodítku.": "Sam v parku, dieťa si drží ruku a neďaleko stojí pes na vôdzke.",
  "Sam ve stínu stromu, člověk na lavičce na slunci si otírá čelo.": "Sam v tieni stromu, človek na lavičke na slnku si utiera čelo.",
  "Sam v předsíni, za matným sklem dveří je stín neznámého člověka a dítě stojí opodál.": "Sam v predsieni, za matným sklom dverí je tieň neznámeho človeka a dieťa stojí neďaleko.",
  "Sam na chodníku, u obrubníku stojí auto a řidič gestem zve dítě dovnitř.": "Sam na chodníku, pri obrubníku stojí auto a vodič gestom pozýva dieťa dovnútra.",
  "Sam v parku, cizí člověk nabízí dítěti sáček se sladkostmi.": "Sam v parku, cudzí človek ponúka dieťaťu vrecko so sladkosťami.",
  "Sam na školní chodbě, dítě stojí samo se školní taškou a vypadá smutně.": "Sam na školskej chodbe, dieťa stojí samo so školskou taškou a vyzerá smutne.",
  "Sam venku na cestě, prší a v dálce se blýská, dítě se dívá na oblohu.": "Sam vonku na ceste, prší a v diaľke sa blýska, dieťa sa pozerá na oblohu.",
  "Sam na suchém místě, voda zaplavuje ulici a blíží se k domu.": "Sam na suchom mieste, voda zaplavuje ulicu a blíži sa k domu.",
  "Sam v potemnělém obýváku, svítí jen měsíční světlo z okna a dítě sedí na pohovce.": "Sam v potemnej obývačke, svieti len mesačné svetlo z okna a dieťa sedí na pohovke.",
  "Sam na rohu neznámé městské ulice, dítě se rozhlíží a neví, kam jít.": "Sam na rohu neznámej mestskej ulice, dieťa sa rozhliada a nevie, kam ísť.",
  "Sam na chodníku, u obrubníku leží kolo, člověk s helmou sedí na obrubníku a opodál stojí zastavené auto.": "Sam na chodníku, pri obrubníku leží bicykel, človek s prilbou sedí na obrubníku a neďaleko stojí zastavené auto.",
  "Sam ve dveřích kuchyně, na sporáku hoří pánev a stoupá kouř.": "Sam vo dverách kuchyne, na sporáku horí panvica a stúpa dym.",
  "Sam ve dveřích kuchyně čichá divný zápach od sporáku.": "Sam vo dverách kuchyne cíti divný zápach od sporáka.",
  "Sam u stolu, dítě se dívá na tablet s prázdnými zprávami od neznámého člověka.": "Sam pri stole, dieťa sa pozerá na tablet s prázdnymi správami od neznámeho človeka.",
  "Sam na hřišti, dítě sedí pod prolézačkou a drží se za nohu.": "Sam na ihrisku, dieťa sedí pod preliezačkou a drží sa za nohu.",
  "Sam v parku, velký pes bez vodítka běží k dítěti na cestě.": "Sam v parku, veľký pes bez vôdzky beží k dieťaťu na ceste.",
  "Sam na chodníku, na zemi leží otevřená peněženka a dítě se na ni dívá.": "Sam na chodníku, na zemi leží otvorená peňaženka a dieťa sa na ňu pozerá.",
  "Sam v pokoji, starší dítě drží zavřenou krabičku a prstem u úst naznačuje ticho.": "Sam v izbe, staršie dieťa drží zatvorenú škatuľku a prstom pri ústach naznačuje ticho.",
  "Sam na chodníku, dítě klečí u telefonu s prasklým displejem.": "Sam na chodníku, dieťa kľačí pri telefóne s prasknutým displejom.",
  "Sam v předsíni, za matným sklem dveří je stín návštěvníka u zvonku a dítě stojí opodál.": "Sam v predsieni, za matným sklom dverí je tieň návštevníka pri zvončeku a dieťa stojí neďaleko.",
  // Štítek dobrovolnické role v účtu (14. 12. 2026).
  "Dobrovolnická práce běží v Controlu podle vašich oprávnění.": "Dobrovoľnícka práca beží v Controlu podľa vašich oprávnení.",
  "Dobrovolník": "Dobrovoľník",
  "Revizor obsahu": "Revizor obsahu",
  "Editor obsahu": "Editor obsahu",
  "Moderátor": "Moderátor",
  "Administrátor dobrovolníků": "Administrátor dobrovoľníkov",
  // Způsob užívání a licence (14. 12. 2026).
  "Jak budete aplikaci užívat? (můžete vybrat víc možností)": "Ako budete aplikáciu používať? (môžete vybrať viac možností)",
  "Škola / školka": "Škola / škôlka",
  "Kroužek / volnočasová aktivita": "Krúžok / voľnočasová aktivita",
  "Jiná organizace": "Iná organizácia",
  "Způsob užívání a limity profilů": "Spôsob používania a limity profilov",
  "Nejdřív zapněte přepínač výše.": "Najprv zapnite prepínač vyššie.",
  // P1-3/P1-4: převod profilů se souhlasem, úplný export/výmaz.
  "Převod profilů třídy na správce školy": "Prevod profilov triedy na správcu školy",
  "Převod profilů dětí mezi účty je dočasně vypnutý do právní revize. Bez převodu data třídy zůstávají na účtu učitele a nic se nekopíruje. Až bude převod zapnutý, půjde jen s evidovaným souhlasem učitele a doloženým právním základem vůči rodičům.": "Prevod profilov detí medzi účtami je dočasne vypnutý do právnej revízie. Bez prevodu údaje triedy zostávajú na účte učiteľa a nič sa nekopíruje. Keď bude prevod zapnutý, pôjde len s evidovaným súhlasom učiteľa a doloženým právnym základom voči rodičom.",
  "Odebrat bez převodu": "Odobrať bez prevodu",
  "Odebrat a převést profily": "Odobrať a previesť profily",
  "souhlas s převodem profilů udělený": "súhlas s prevodom profilov udelený",
  "bez souhlasu s převodem profilů": "bez súhlasu s prevodom profilov",
  "Právní základ vůči rodičům": "Právny základ voči rodičom",
  "Souhlas zákonných zástupců": "Súhlas zákonných zástupcov",
  "Právní povinnost školy": "Právna povinnosť školy",
  "Veřejný úkol": "Verejná úloha",
  "Oprávněný zájem": "Oprávnený záujem",
  "Jiný doložený základ": "Iný doložený základ",
  "Odkaz na doložení (např. číslo dokumentu školy)": "Odkaz na doloženie (napr. číslo dokumentu školy)",
  "Převést i krizovou kartu a adresu vybraných profilů": "Previesť aj krízovú kartu a adresu vybraných profilov",
  "Souhlasím, že se převedené profily po převodu odstraní z mého účtu (včetně synchronizovaných zařízení), aby údaje dětí nebyly ve dvou kopiích": "Súhlasím, že sa prevedené profily po prevode odstránia z môjho účtu (vrátane synchronizovaných zariadení), aby údaje detí neboli v dvoch kópiách",
  "Udělit souhlas s převodem": "Udeliť súhlas s prevodom",
  "Odvolat souhlas": "Odvolať súhlas",
  "Export obsahuje účet, souhlasy, synchronizovaná data, šifrovaný trezor, licence, žádosti, tickety a podněty vázané na váš e-mail a členství v organizacích — nikdy hesla ani tokeny. Po smazání účtu se tickety a podněty anonymizují (kontakt i text) a zůstane jen anonymizovaná evidence podle retence a anonymní souhrny bez jmen, adres, záznamů a klíčů; malé počty pod prahem 5 se nezveřejňují.": "Export obsahuje účet, súhlasy, synchronizované údaje, šifrovaný trezor, licencie, žiadosti, tickety a podnety viazané na váš e-mail a členstvo v organizáciách — nikdy heslá ani tokeny. Po zmazaní účtu sa tickety a podnety anonymizujú (kontakt aj text) a zostane len anonymizovaná evidencia podľa retencie a anonymné súhrny bez mien, adries, záznamov a kľúčov; malé počty pod prahom 5 sa nezverejňujú.",
  "Doma hned do 5 profilů, škola po schválení 30 na učitele — vše zdarma, o víc lze požádat": "Doma hneď do 5 profilov, škola po schválení 30 na učiteľa — všetko zadarmo, o viac možno požiadať",
  "Hledat profil": "Hľadať profil",
  "Přidat dítě": "Pridať dieťa",
  // Verze 1.20.7: changelog CZ+SK a APK texty.
  "Při prvním spuštění se Sam zeptá na věkovou kategorii (předškolní s dospělým, školní, dospělý nebo senior, lze přeskočit) a obrázky Sama se kategorii přizpůsobí; předškolní úroveň zůstává jen s dospělým, bez volné AI a bez skutečného volání": "Pri prvom spustení sa Sam opýta na vekovú kategóriu (predškolská s dospelým, školská, dospelý alebo senior, možno preskočiť) a obrázky Sama sa kategórii prispôsobia; predškolská úroveň zostáva len s dospelým, bez voľnej AI a bez skutočného volania",
  "Obrazovka se správně odsazuje od stavového řádku a výřezu displeje (safe-area) na webu, v PWA i v APK; stavový řádek v APK je tmavší šedý se světlými hodinami a ikonami, aby byl čitelný": "Obrazovka sa správne odsadzuje od stavového riadku a výrezu displeja (safe-area) na webe, v PWA aj v APK; stavový riadok v APK je tmavší sivý so svetlými hodinami a ikonami, aby bol čitateľný",
  "Menu lze zavřít klávesou Escape a ovládání klávesnicí má viditelný fokus; při nastavení omezeného pohybu v systému aplikace omezí animace (reduced-motion)": "Menu možno zavrieť klávesom Escape a ovládanie klávesnicou má viditeľný fokus; pri nastavení obmedzeného pohybu v systéme aplikácia obmedzí animácie (reduced-motion)",
  "Tahák s důležitými čísly a údaji lze vytisknout; tisková podoba je přehledná a bez ovládacích prvků aplikace": "Ťahák s dôležitými číslami a údajmi možno vytlačiť; tlačová podoba je prehľadná a bez ovládacích prvkov aplikácie",
  "Opravená otázka dispečera v tréninku tísňových hovorů, aby odpovídala postupu skutečného hovoru a nemátla dítě": "Opravená otázka dispečera v tréningu tiesňových hovorov, aby zodpovedala postupu skutočného hovoru a nemiatla dieťa",
  "Bezpečnostní události (safety-event) se ukládají do trvalé fronty v zařízení a odešlou se, jakmile je připojení; při výpadku sítě se neztratí": "Bezpečnostné udalosti (safety-event) sa ukladajú do trvalej fronty v zariadení a odošlú sa, hneď ako je pripojenie; pri výpadku siete sa nestratia",
  "Android aplikace (APK) 1.20.7 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem": "Android aplikácia (APK) 1.20.7 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA v tenkom Android obale. Stará APK 1.18.7 je pre známe vážne vady stiahnutá a nepoužívajte ju. V APK je hlasový vstup zámerne vypnutý a passkey ani prihlásenie cez Google zatiaľ nie sú dostupné; účet funguje e-mailom",
  // Verze 1.20.4: changelog CZ+SK a APK texty.
  "Bezpečnostní opravy po nezávislém auditu: vypnutý volný hovor teď vynucuje i server (nejen aplikace), bezpečnostní pojistka Safety Core má serverový zámek a časovou pauzu po rizikovém sdělení, výmaz účtu a GDPR export jsou úplnější, převod profilů mezi organizacemi je vypnutý do právní revize a odkazy v ověřovacích e-mailech jsou absolutní a časově omezené": "Bezpečnostné opravy po nezávislom audite: vypnutý voľný hovor teraz vynucuje aj server (nielen aplikácia), bezpečnostná poistka Safety Core má serverový zámok a časovú pauzu po rizikovom oznámení, výmaz účtu a GDPR export sú úplnejšie, prevod profilov medzi organizáciami je vypnutý do právnej revízie a odkazy v overovacích e-mailoch sú absolútne a časovo obmedzené",
  "Domov má nahoře sekci Bezpečí a pomoc a vlastní dlaždici Trénink tísňových hovorů, aby bylo to nejdůležitější hned po ruce": "Domov má hore sekciu Bezpečie a pomoc a vlastnú dlaždicu Tréning tiesňových hovorov, aby bolo to najdôležitejšie hneď po ruke",
  "Naučné moduly a vzdělávací světy: odpovědi se míchají (správná už není vždy první), světy jsou vidět přímo v aplikaci, po špatné odpovědi je druhý pokus bez trestu, opakování se plánuje po 1, 3 a 7 dnech bez sérií a trestů, předškolní úroveň je vynuceně jen s dospělým a dospělý/senior režim má důstojný tón; deset ilustrací, které mohly zkreslit odpověď, nahrazuje přesný vizuál": "Náučné moduly a vzdelávacie svety: odpovede sa miešajú (správna už nie je vždy prvá), svety sú vidieť priamo v aplikácii, po zlej odpovedi je druhý pokus bez trestu, opakovanie sa plánuje po 1, 3 a 7 dňoch bez sérií a trestov, predškolská úroveň je vynútene len s dospelým a dospelý/senior režim má dôstojný tón; desať ilustrácií, ktoré mohli skresliť odpoveď, nahrádza presný vizuál",
  "Registrace rodiče: kontrola e-mailu upozorní na překlep v doméně (jen návrh opravy) a ověří, zda doména přijímá poštu; existenci schránky dál prokazuje až ověřovací odkaz": "Registrácia rodiča: kontrola e-mailu upozorní na preklep v doméne (len návrh opravy) a overí, či doména prijíma poštu; existenciu schránky ďalej preukazuje až overovací odkaz",
  "Našeptávač adresy na krizové kartě je výchozí vypnutý a zapne ho jen rodič svým souhlasem; teprve pak se rozepsaný text posílá přes náš server službě Geoapify. Bez zapnutí i bez služby funguje ruční zadání adresy jako dřív": "Našepkávač adresy na krízovej karte je predvolene vypnutý a zapne ho len rodič svojím súhlasom; až potom sa rozpísaný text posiela cez náš server službe Geoapify. Bez zapnutia aj bez služby funguje ručné zadanie adresy ako predtým",
  "Dobrovolníky schvaluje administrátor a administrace Synthesis Control je rozdělená do kategorií včetně sekce Dobrovolníci": "Dobrovoľníkov schvaľuje administrátor a administrácia Synthesis Control je rozdelená do kategórií vrátane sekcie Dobrovoľníci",
  "Android aplikace (APK) 1.20.3 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem": "Android aplikácia (APK) 1.20.3 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA v tenkom Android obale. Stará APK 1.18.7 je pre známe vážne vady stiahnutá a nepoužívajte ju. V APK je hlasový vstup zámerne vypnutý a passkey ani prihlásenie cez Google zatiaľ nie sú dostupné; účet funguje e-mailom",
  "Učení je přímo na Domově: pokračování učení, naučné moduly a vzdělávací světy jsou hned po ruce a Domov přitom zůstává krátký a přehledný": "Učenie je priamo na Domove: pokračovanie učenia, náučné moduly a vzdelávacie svety sú hneď po ruke a Domov pritom zostáva krátky a prehľadný",
  "Dokumenty a smlouvy jsou jen na webu česky i slovensky (podmínky, ochrana osobních údajů, cookies, informace o AI, provozovatel, dobrovolníci a e-smlouva); v aplikaci jsou na ně jen přehledné odkazy, takže se texty nezdvojují": "Dokumenty a zmluvy sú len na webe česky aj slovensky (podmienky, ochrana osobných údajov, cookies, informácie o AI, prevádzkovateľ, dobrovoľníci a e-zmluva); v aplikácii sú na ne len prehľadné odkazy, takže sa texty nezdvojujú",
  "Dobrovolníci: kodex, e-smlouva s evidencí souhlasu a administrace s přístupem podle role (RBAC); žádná role neopravňuje ke soukromému kontaktu s dítětem": "Dobrovoľníci: kódex, e-zmluva s evidenciou súhlasu a administrácia s prístupom podľa roly (RBAC); žiadna rola neoprávňuje na súkromný kontakt s dieťaťom",
  "Ochrana dětí a soukromí: při registraci rodič výslovně prohlašuje, že je dospělý rodič nebo zákonný zástupce, a souhlas se eviduje s verzí podmínek, jazykem a zemí; přístupnost je posílená podle WCAG (ovládání klávesnicí, viditelný fokus, čtečky a kontrast)": "Ochrana detí a súkromia: pri registrácii rodič výslovne vyhlasuje, že je dospelý rodič alebo zákonný zástupca, a súhlas sa eviduje s verziou podmienok, jazykom a krajinou; prístupnosť je posilnená podľa WCAG (ovládanie klávesnicou, viditeľný fokus, čítačky a kontrast)",
  "Všech 36 naučných aktivit má vlastní obrázek se Samem, který funguje offline v PWA i APK; volitelně lze v nastavení zvolit piktogramy ARASAAC, nebo obrázky vypnout": "Všetkých 36 náučných aktivít má vlastný obrázok so Samom, ktorý funguje offline v PWA aj APK; voliteľne možno v nastaveniach zvoliť piktogramy ARASAAC, alebo obrázky vypnúť",
  "Aplikace je menší a rychlejší: sekundární obrazovky se načítají líně (code-splitting) a písmo Nunito je součástí aplikace (self-host), takže se nenačítá z Google Fonts a funguje offline; adresa provozovatele je na webu chráněná před automatickým sběrem a zobrazí se až po kliknutí": "Aplikácia je menšia a rýchlejšia: sekundárne obrazovky sa načítavajú lenivo (code-splitting) a písmo Nunito je súčasťou aplikácie (self-host), takže sa nenačítava z Google Fonts a funguje offline; adresa prevádzkovateľa je na webe chránená pred automatickým zberom a zobrazí sa až po kliknutí",
  "Volný hovor zůstává dočasně vypnutý do odborné revize a živého retestu; jeho bezpečnost není prokázaná. Scénáře a ostatní trénink dál fungují": "Voľný hovor zostáva dočasne vypnutý do odbornej revízie a živého retestu; jeho bezpečnosť nie je preukázaná. Scenáre a ostatný tréning ďalej fungujú",
  "Android aplikace (APK) 1.20.4 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem": "Android aplikácia (APK) 1.20.4 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA v tenkom Android obale. Stará APK 1.18.7 je pre známe vážne vady stiahnutá a nepoužívajte ju. V APK je hlasový vstup zámerne vypnutý a passkey ani prihlásenie cez Google zatiaľ nie sú dostupné; účet funguje e-mailom",
  "Android aplikace (APK) 1.20.7 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji.": "Android aplikácia (APK) 1.20.7 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA. Stará APK 1.18.7 je pre známe vážne vady stiahnutá a nepoužívajte ju.",
  "Android aplikace (APK) 1.20.7 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA, jen zabalená pro Android.": "Android aplikácia (APK) 1.20.7 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA, len zabalená pre Android.",
  "Aplikace pro Android (APK) 1.20.7 beta": "Aplikácia pre Android (APK) 1.20.7 beta",
  "O Android aplikaci (APK) 1.20.7 beta": "O Android aplikácii (APK) 1.20.7 beta",
  "Pokud máte APK 1.18.7 z dřívějška nainstalovanou, odinstalujte ji a používejte novou APK 1.20.7 beta, webovou verzi nebo PWA.": "Ak máte APK 1.18.7 z minulosti nainštalovanú, odinštalujte ju a používajte novú APK 1.20.7 beta, webovú verziu alebo PWA.",
  // Oprávnění zařízení (1.20.0): poloha/notifikace/úložiště/mikrofon/kamera.
  "Oprávnění zařízení": "Oprávnenia zariadenia",
  "Poloha, notifikace, úložiště, mikrofon a kamera": "Poloha, notifikácie, úložisko, mikrofón a kamera",
  "Jednorázová poloha na vyžádání": "Jednorazová poloha na vyžiadanie",
  "Zjistit polohu teď": "Zistiť polohu teraz",
  "Zjišťuji polohu…": "Zisťujem polohu…",
  "Notifikace připomínek a aktualizací": "Notifikácie pripomienok a aktualizácií",
  "Poslat zkušební notifikaci": "Poslať skúšobnú notifikáciu",
  "Úložiště a soubory": "Úložisko a súbory",
  "Mikrofon a kamera": "Mikrofón a kamera",
  "Instalace aktualizací": "Inštalácia aktualizácií",
  "Povoleno v systému": "Povolené v systéme",
  "Nepovoleno v systému": "Nepovolené v systéme",
  "Oprávnění není potřeba": "Oprávnenie nie je potrebné",
  "Nepoužívá se": "Nepoužíva sa",
  "Zpět na nastavení": "Späť na nastavenia",
  "Aplikace žádá jen o oprávnění, která konkrétní funkce opravdu potřebuje, a vždy až po vašem zapnutí tady. Nic z toho není zapnuté samo od sebe.": "Aplikácia žiada len o oprávnenia, ktoré konkrétna funkcia naozaj potrebuje, a vždy až po vašom zapnutí tu. Nič z toho nie je zapnuté samo od seba.",
  "Jen pro tahák a učení polohy: poloha se zjistí jednorázově, až když stisknete tlačítko níže. Aplikace polohu nikdy nesleduje průběžně ani na pozadí. Souřadnice zůstávají jen v tomto zařízení a na server se neposílají.": "Len pre ťahák a učenie polohy: poloha sa zistí jednorazovo, až keď stlačíte tlačidlo nižšie. Aplikácia polohu nikdy nesleduje priebežne ani na pozadí. Súradnice zostávajú len v tomto zariadení a na server sa neposielajú.",
  "Jen připomínky tréninku a oznámení o nové verzi, po vašem souhlasu. Žádné reklamy.": "Len pripomienky tréningu a oznámenie o novej verzii, po vašom súhlase. Žiadne reklamy.",
  "Data aplikace jsou v jejím vlastním úložišti v zařízení. Export si sami uložíte do Stažených, nebo si v systémovém dialogu vyberete místo a název souboru; import vybíráte systémovým výběrem souboru. Aplikace nemá oprávnění číst ostatní soubory v zařízení.": "Dáta aplikácie sú v jej vlastnom úložisku v zariadení. Export si sami uložíte do Stiahnutých, alebo si v systémovom dialógu vyberiete miesto a názov súboru; import vyberáte systémovým výberom súboru. Aplikácia nemá oprávnenie čítať ostatné súbory v zariadení.",
  "V Android aplikaci (APK) žádná funkce mikrofon ani kameru nepoužívá, proto k nim aplikace nemá oprávnění. Hlasový vstup je v APK záměrně vypnutý; odpovídá se klikáním nebo psaním.": "V Android aplikácii (APK) žiadna funkcia mikrofón ani kameru nepoužíva, preto k nim aplikácia nemá oprávnenie. Hlasový vstup je v APK zámerne vypnutý; odpovedá sa klikaním alebo písaním.",
  "Aktualizace APK se stahuje jen z vlastního serveru, ověří se její otisk a instalaci vždy potvrzujete v systémovém instalátoru. Povolení instalace z tohoto zdroje si systém vyžádá jen při aktualizaci.": "Aktualizácia APK sa sťahuje len z vlastného servera, overí sa jej odtlačok a inštaláciu vždy potvrdzujete v systémovom inštalátore. Povolenie inštalácie z tohto zdroja si systém vyžiada len pri aktualizácii.",
  // APK 1.20.2 beta (obal nad stejnou aplikací), hlas a přihlášení v APK.
  "Android aplikace (APK) 1.20.2 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji.": "Android aplikácia (APK) 1.20.2 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA. Stará APK 1.18.7 je pre známe vážne vady stiahnutá a nepoužívajte ju.",
  "Android aplikace (APK) 1.20.2 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA, jen zabalená pro Android.": "Android aplikácia (APK) 1.20.2 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA, len zabalená pre Android.",
  "Aplikace pro Android (APK) 1.20.2 beta": "Aplikácia pre Android (APK) 1.20.2 beta",
  "O Android aplikaci (APK) 1.20.2 beta": "O Android aplikácii (APK) 1.20.2 beta",
  "Stará APK 1.18.7 je stažená": "Stará APK 1.18.7 je stiahnutá",
  "Stará APK 1.18.7 má známé vážné vady, proto je stažená a nepoužívejte ji: ve slovenštině se mohla zaseknout, AI dispečer v ní mohl spadnout a mohla držet zastaralý uložený AI model.": "Stará APK 1.18.7 má známe vážne vady, preto je stiahnutá a nepoužívajte ju: v slovenčine sa mohla zaseknúť, AI dispečer v nej mohol spadnúť a mohla držať zastaraný uložený AI model.",
  "Pokud máte APK 1.18.7 z dřívějška nainstalovanou, odinstalujte ji a používejte novou APK 1.20.2 beta, webovou verzi nebo PWA.": "Ak máte APK 1.18.7 z minulosti nainštalovanú, odinštalujte ju a používajte novú APK 1.20.2 beta, webovú verziu alebo PWA.",
  "Co v APK zatím nefunguje": "Čo v APK zatiaľ nefunguje",
  "Hlasový vstup je v APK záměrně vypnutý — aplikace nemá oprávnění k mikrofonu; odpovídá se klikáním nebo psaním.": "Hlasový vstup je v APK zámerne vypnutý — aplikácia nemá oprávnenie k mikrofónu; odpovedá sa klikaním alebo písaním.",
  "Passkey a přihlášení přes Google v APK zatím nejsou dostupné — účet rodiče funguje e-mailem a heslem.": "Passkey a prihlásenie cez Google v APK zatiaľ nie sú dostupné — účet rodiča funguje e-mailom a heslom.",
  "V Android aplikaci (APK) passkey ani přihlášení přes Google zatím nejsou dostupné — použijte e-mail a heslo. Passkey si můžete přidat ve webové verzi.": "V Android aplikácii (APK) passkey ani prihlásenie cez Google zatiaľ nie sú dostupné — použite e-mail a heslo. Passkey si môžete pridať vo webovej verzii.",
  "V Android aplikaci (APK) je hlasový vstup záměrně vypnutý — aplikace nemá oprávnění k mikrofonu. Dítě odpovídá klikáním nebo psaním; hlasový vstup funguje ve webové verzi v Chrome a Edge po zapnutí rodičem.": "V Android aplikácii (APK) je hlasový vstup zámerne vypnutý — aplikácia nemá oprávnenie k mikrofónu. Dieťa odpovedá klikaním alebo písaním; hlasový vstup funguje vo webovej verzii v Chrome a Edge po zapnutí rodičom.",
  "Odkaz ke stažení APK se tu ukáže, až ho server zveřejní. Do té doby používejte webovou verzi nebo PWA — fungují stejně.": "Odkaz na stiahnutie APK sa tu ukáže, keď ho server zverejní. Dovtedy používajte webovú verziu alebo PWA — fungujú rovnako.",
  "Je připravená nová verze Android aplikace": "Je pripravená nová verzia Android aplikácie",
  "Stažení i instalaci potvrdíte sami v prohlížeči a systémovém instalátoru.": "Stiahnutie aj inštaláciu potvrdíte sami v prehliadači a systémovom inštalátore.",
  "Aplikace ji stáhne z našeho serveru, ověří její otisk a instalaci potvrdíte sami v systémovém instalátoru.": "Aplikácia ju stiahne z nášho servera, overí jej odtlačok a inštaláciu potvrdíte sami v systémovom inštalátore.",
  "Stáhnout aktualizaci": "Stiahnuť aktualizáciu",
  // Synthesis Updater: stavy aktualizace (bez PINu, 18. 12. 2026).
  "Aktualizaci najdete ve Více → Nastavení → Aplikace → Aktualizace.": "Aktualizáciu nájdete vo Viac → Nastavenia → Aplikácia → Aktualizácia.",
  "Aktualizaci Android aplikace můžete zkontrolovat, stáhnout a nainstalovat tady bez PINu. Kontrola se ptá jen na číslo verze — žádné údaje o dítěti se neposílají.": "Aktualizáciu Android aplikácie môžete skontrolovať, stiahnuť a nainštalovať tu bez PINu. Kontrola sa pýta len na číslo verzie — žiadne údaje o dieťati sa neposielajú.",
  // Jednotná rodičovská sekce 1.20.8: název účtu a kategorie.
  "Účet rodiče (Synthesis ID)": "Účet rodiča (Synthesis ID)",
  "Účet rodiče (Synthesis ID) — volitelný": "Účet rodiča (Synthesis ID) — voliteľný",
  "Zvuk, jazyk a vzhled": "Zvuk, jazyk a vzhľad",
  "Zabezpečení a data": "Zabezpečenie a dáta",
  "Zabezpečení a data — za PINem": "Zabezpečenie a dáta — za PIN-om",
  "Kontrola, stažení a instalace nové verze": "Kontrola, stiahnutie a inštalácia novej verzie",
  // Účet rodiče 1.20.9 (kontrakt 18. 12. 2026): celé věty CZ+SK.
  "Přihlášeno": "Prihlásené",
  "Nepřihlášeno": "Neprihlásené",
  "E-mail a správa účtu jsou za PINem rodiče.": "E-mail a správa účtu sú za PIN-om rodiča.",
  "Aplikace funguje plně i bez účtu, jen v tomto zařízení.": "Aplikácia funguje plne aj bez účtu, len v tomto zariadení.",
  "Načítám stav účtu…": "Načítavam stav účtu…",
  "Přihlášení vypršelo.": "Prihlásenie vypršalo.",
  "Přihlaste se prosím znovu — přihlášení funguje i bez PINu.": "Prihláste sa prosím znova — prihlásenie funguje aj bez PINu.",
  "Stav účtu se nepodařilo zjistit.": "Stav účtu sa nepodarilo zistiť.",
  "Server teď neodpovídá, přihlášení v tomto zařízení zůstává. Trénink funguje i bez účtu.": "Server teraz neodpovedá, prihlásenie v tomto zariadení zostáva. Tréning funguje aj bez účtu.",
  "Odemknout správu účtu PINem": "Odomknúť správu účtu PIN-om",
  "Odemknout PINem": "Odomknúť PIN-om",
  "Registrace zatím není otevřená. Přihlášení existujících účtů funguje dál a aplikace běží i bez účtu.": "Registrácia zatiaľ nie je otvorená. Prihlásenie existujúcich účtov funguje naďalej a aplikácia beží aj bez účtu.",
  "Zapomenutý PIN obnovíte přihlášením k Účtu rodiče na obrazovce PINu (Zapomenutý PIN) — server ověří e-mail a heslo a pak si nastavíte nový PIN. PIN se nikdy neposílá na server ani nesynchronizuje mezi zařízeními.": "Zabudnutý PIN obnovíte prihlásením k Účtu rodiča na obrazovke PINu (Zabudnutý PIN) — server overí e-mail a heslo a potom si nastavíte nový PIN. PIN sa nikdy neposiela na server ani nesynchronizuje medzi zariadeniami.",
  "Tahle část účtu je za PINem rodiče. Přihlášení, reset hesla, ověření e-mailu a licence fungují i bez PINu.": "Táto časť účtu je za PIN-om rodiča. Prihlásenie, reset hesla, overenie e-mailu a licencia fungujú aj bez PINu.",
  "Přihlášená zařízení": "Prihlásené zariadenia",
  "Kde všude je účet přihlášený, odhlásit ostatní zařízení i odhlásit všude": "Kde všade je účet prihlásený, odhlásiť ostatné zariadenia aj odhlásiť všade",
  "Změna hesla": "Zmena hesla",
  "Nové heslo aspoň 12 znaků, ostatní zařízení se odhlásí": "Nové heslo aspoň 12 znakov, ostatné zariadenia sa odhlásia",
  "Data účtu: export a smazání": "Údaje účtu: export a zmazanie",
  "Stáhnout export celého účtu (JSON) nebo smazat celý účet": "Stiahnuť export celého účtu (JSON) alebo zmazať celý účet",
  "Šifrovaný trezor": "Šifrovaný trezor",
  "API klíče a záznamy šifrovaně mezi zařízeními": "API kľúče a záznamy šifrovane medzi zariadeniami",
  "Odhlášeno. Toto zařízení je odhlášené, ostatní zařízení zůstávají přihlášená.": "Odhlásené. Toto zariadenie je odhlásené, ostatné zariadenia zostávajú prihlásené.",
  "Správa účtu za PINem rodiče": "Správa účtu za PIN-om rodiča",
  "Přihlášení bez PINu, trénink funguje i bez účtu": "Prihlásenie bez PINu, tréning funguje aj bez účtu",
  "Tady vidíte, kde všude je váš Účet rodiče (Synthesis ID) přihlášený — ve všech aplikacích se Samem. Když zařízení ztratíte nebo ho už nepoužíváte, odhlaste ho odsud. Odhlášení ostatních zařízení i odhlášení všude vyžaduje heslo účtu.": "Tu vidíte, kde všade je váš Účet rodiča (Synthesis ID) prihlásený — vo všetkých aplikáciách so Samom. Keď zariadenie stratíte alebo ho už nepoužívate, odhláste ho odtiaľto. Odhlásenie ostatných zariadení aj odhlásenie všade vyžaduje heslo účtu.",
  "Nejdřív se přihlaste na stránce Účet rodiče (Synthesis ID).": "Najprv sa prihláste na stránke Účet rodiča (Synthesis ID).",
  "Načítám seznam zařízení…": "Načítavam zoznam zariadení…",
  "Seznam zařízení běží přes společný účet Synthesis ID; dokud není na serveru zapnutý, ukáže se až po jeho zapnutí.": "Zoznam zariadení beží cez spoločný účet Synthesis ID; kým nie je na serveri zapnutý, ukáže sa až po jeho zapnutí.",
  "Server nehlásí žádné platné přihlášení.": "Server nehlási žiadne platné prihlásenie.",
  "toto zařízení": "toto zariadenie",
  "Heslo účtu (opětovné ověření)": "Heslo účtu (opätovné overenie)",
  "Odhlásit ostatní zařízení": "Odhlásiť ostatné zariadenia",
  "Odhlásit všude": "Odhlásiť všade",
  "Odhlášení všude zrušeno.": "Odhlásenie všade zrušené.",
  "Žádné další zařízení nebylo přihlášené. Toto zařízení zůstává přihlášené.": "Žiadne ďalšie zariadenie nebolo prihlásené. Toto zariadenie zostáva prihlásené.",
  "Odhlášeno všude. Žádné další zařízení přihlášené nebylo.": "Odhlásené všade. Žiadne ďalšie zariadenie prihlásené nebolo.",
  "Samovy minihry": "Samove minihry",
  "Matematika se Samem": "Matematika so Samom",
  "Nové heslo k Účtu rodiče (Synthesis ID) musí mít aspoň 12 znaků a musí se lišit od současného. Po změně se ostatní zařízení odhlásí a budou potřebovat nové heslo; toto zařízení zůstává přihlášené. Když současné heslo nevíte, použijte „Zapomněl/a jsem heslo“ na přihlašovací stránce — odkaz z e-mailu funguje i bez PINu.": "Nové heslo k Účtu rodiča (Synthesis ID) musí mať aspoň 12 znakov a musí sa líšiť od súčasného. Po zmene sa ostatné zariadenia odhlásia a budú potrebovať nové heslo; toto zariadenie zostáva prihlásené. Keď súčasné heslo neviete, použite „Zabudol/a som heslo“ na prihlasovacej stránke — odkaz z e-mailu funguje aj bez PINu.",
  "Současné heslo": "Súčasné heslo",
  "Nové heslo (min. 12 znaků)": "Nové heslo (min. 12 znakov)",
  "Změnit heslo": "Zmeniť heslo",
  "Nové heslo musí mít aspoň 12 znaků.": "Nové heslo musí mať aspoň 12 znakov.",
  "Nové heslo se musí lišit od současného.": "Nové heslo sa musí líšiť od súčasného.",
  "Heslo je změněné. Toto zařízení zůstává přihlášené.": "Heslo je zmenené. Toto zariadenie zostáva prihlásené.",
  "Heslo (min. 12 znaků)": "Heslo (min. 12 znakov)",
  "Přišli jste z odkazu v e-mailu. Zadejte nové heslo k účtu rodiče (aspoň 12 znaků), dvakrát stejně.": "Prišli ste z odkazu v e-maile. Zadajte nové heslo k účtu rodiča (aspoň 12 znakov), dvakrát rovnako.",
  "Smazání celého účtu smaže účet ve všech aplikacích se Samem najednou. Data uložená jen v tomto zařízení tím nezmizí.": "Zmazanie celého účtu zmaže účet vo všetkých aplikáciách so Samom naraz. Údaje uložené len v tomto zariadení tým nezmiznú.",
  "Pro smazání opište e-mail účtu": "Pre zmazanie prepíšte e-mail účtu",
  "Stáhnout export celého účtu (JSON)": "Stiahnuť export celého účtu (JSON)",
  "Smazat celý účet": "Zmazať celý účet",
  "Export celého účtu stažený jako JSON. Trezor je v něm jen šifrovaně.": "Export celého účtu stiahnutý ako JSON. Trezor je v ňom len šifrovane.",
  "Smazání zrušeno.": "Zmazanie zrušené.",
  "Účet a všechna data smazána ze serveru. Zůstaly jen anonymní souhrny a anonymizovaná evidence podle retence.": "Účet a všetky údaje zmazané zo servera. Zostali len anonymné súhrny a anonymizovaná evidencia podľa retencie.",
  "Trezor zatím nejde zapnout. Odvolání souhlasu zůstává dostupné a export i smazání celého účtu najdete v Data účtu.": "Trezor zatiaľ nejde zapnúť. Odvolanie súhlasu zostáva dostupné a export aj zmazanie celého účtu nájdete v Údajoch účtu.",
  "Souhlas s trezorem": "Súhlas s trezorom",
  "Odvoláním souhlasu se trezor ze serveru vymaže; klíče a záznamy v tomto zařízení zůstanou. Export celého účtu a smazání celého účtu najdete v Data účtu na stránce Účet rodiče (Synthesis ID).": "Odvolaním súhlasu sa trezor zo servera vymaže; kľúče a záznamy v tomto zariadení zostanú. Export celého účtu a zmazanie celého účtu nájdete v Údajoch účtu na stránke Účet rodiča (Synthesis ID).",
  "Odvolat souhlas a smazat trezor ze serveru": "Odvolať súhlas a zmazať trezor zo servera",
  "Správa účtu (passkey, odhlášení, zařízení, heslo i data účtu) je za PINem rodiče — odemkněte ji na stránce Účet rodiče (Synthesis ID).": "Správa účtu (passkey, odhlásenie, zariadenia, heslo aj údaje účtu) je za PIN-om rodiča — odomknite ju na stránke Účet rodiča (Synthesis ID).",
  "Nastavte rodičovský PIN": "Nastavte rodičovský PIN",
  "Zadejte rodičovský PIN": "Zadajte rodičovský PIN",
  "PINy se neshodují. Zkuste to znovu, v klidu.": "PINy sa nezhodujú. Skúste to znova, v pokoji.",
  "PIN se nepodařilo uložit — zkuste to prosím znovu.": "PIN sa nepodarilo uložiť — skúste to prosím znova.",
  "Starý PIN je správně. Teď nastavte nový.": "Starý PIN je správne. Teraz nastavte nový.",
  "Teď zadejte stejný PIN ještě jednou pro potvrzení.": "Teraz zadajte rovnaký PIN ešte raz na potvrdenie.",
  "Napište e-mail a heslo k Účtu rodiče.": "Napíšte e-mail a heslo k Účtu rodiča.",
  "Přihlášení se nepodařilo ověřit. Zkuste to prosím znovu.": "Prihlásenie sa nepodarilo overiť. Skúste to prosím znova.",
  "Když máte Účet rodiče (e-mail + heslo), přihlaste se tady — server ověří e-mail a heslo a PIN se smaže. Pak si nastavíte nový. Obnova PINu vyžaduje čerstvé přihlášení heslem, nestačí dřívější přihlášení v zařízení.": "Keď máte Účet rodiča (e-mail + heslo), prihláste sa tu — server overí e-mail a heslo a PIN sa zmaže. Potom si nastavíte nový. Obnova PINu vyžaduje čerstvé prihlásenie heslom, nestačí skoršie prihlásenie v zariadení.",
  "Když účet nemáte, jde PIN smazat jen spolu se všemi daty": "Keď účet nemáte, PIN možno zmazať len spolu so všetkými údajmi",
  "Krok 1 ze 2: Zadejte nový PIN": "Krok 1 z 2: Zadajte nový PIN",
  "Krok 2 ze 2: Zadejte PIN znovu pro potvrzení": "Krok 2 z 2: Zadajte PIN znova na potvrdenie",
  "Nejdřív zadejte současný PIN.": "Najprv zadajte súčasný PIN.",
  "Tahle část je jen pro rodiče. Trénink, tahák ani přihlášení k účtu zamčené nejsou — dítě se k nim dostane bez PINu, správa účtu ne.": "Táto časť je len pre rodičov. Tréning, ťahák ani prihlásenie k účtu zamknuté nie sú — dieťa sa k nim dostane bez PINu, správa účtu nie.",
  "Účet rodiče (Synthesis ID) je srovnaný se společným kontraktem projektů se Samem: přihlášení je bez PINu a bez PINu se neukazuje e-mail rodiče, správa účtu (souhlasy, synchronizace, zařízení, heslo, data, trezor, odhlášení) je za PINem a licence je ke čtení bez PINu": "Účet rodiča (Synthesis ID) je zosúladený so spoločným kontraktom projektov so Samom: prihlásenie je bez PINu a bez PINu sa neukazuje e-mail rodiča, správa účtu (súhlasy, synchronizácia, zariadenia, heslo, údaje, trezor, odhlásenie) je za PIN-om a licencia je na čítanie bez PINu",
  "Nově v účtu: seznam přihlášených zařízení napříč aplikacemi se Samem, odhlásit ostatní zařízení, odhlásit všude včetně tohoto zařízení a změna hesla (nové heslo aspoň 12 znaků, ostatní zařízení se odhlásí). Seznam zařízení a změna hesla běží přes společný účet Synthesis ID a dokud není na serveru zapnutý, aplikace to poctivě řekne": "Nové v účte: zoznam prihlásených zariadení naprieč aplikáciami so Samom, odhlásiť ostatné zariadenia, odhlásiť všade vrátane tohto zariadenia a zmena hesla (nové heslo aspoň 12 znakov, ostatné zariadenia sa odhlásia). Zoznam zariadení a zmena hesla bežia cez spoločný účet Synthesis ID a kým nie je na serveri zapnutý, aplikácia to poctivo povie",
  "Export celého účtu a smazání celého účtu se přesunuly ze Šifrovaného trezoru do Data účtu; trezor si nechává svůj souhlas a šifrování. Nová hesla při registraci a resetu mají aspoň 12 znaků, přihlášení se starším kratším heslem dál funguje": "Export celého účtu a zmazanie celého účtu sa presunuli zo Šifrovaného trezora do Údajov účtu; trezor si necháva svoj súhlas a šifrovanie. Nové heslá pri registrácii a resete majú aspoň 12 znakov, prihlásenie so starším kratším heslom naďalej funguje",
  "Obrazovka PINu a účet rodiče jednotně vykají a slovenské texty účtu jsou opravené jako celé věty; stav účtu rozlišuje načítání, offline a vypršené přihlášení od nepřihlášení": "Obrazovka PINu a účet rodiča jednotne vykajú a slovenské texty účtu sú opravené ako celé vety; stav účtu rozlišuje načítavanie, offline a vypršané prihlásenie od neprihlásenia",
  // Changelog 1.20.8.
  "Rodičovská sekce je srovnaná se společným základem projektů se Samem: účet se jmenuje Účet rodiče (Synthesis ID) česky i slovensky, skupina ve Více se jmenuje Pro rodiče a kategorie nastavení jsou Výuka, Volání a AI, Zvuk, jazyk a vzhled, Dítě a rodina, Zabezpečení a data a Aplikace": "Rodičovská sekcia je zosúladená so spoločným základom projektov so Samom: účet sa volá Účet rodiča (Synthesis ID) po česky aj po slovensky, skupina vo Viac sa volá Pre rodičov a kategórie nastavení sú Výuka, Volanie a AI, Zvuk, jazyk a vzhľad, Dieťa a rodina, Zabezpečenie a dáta a Aplikácia",
  "Rodičovský PIN zamyká jen citlivé věci: průvodce rodičů už nezamyká Zvuk a hovor ani Vzhled a barvy, rozcestník Nastavení a soukromí v nápovědě jsou bez PINu a texty průvodce popisují zámek podle skutečnosti. Přehled pokroku zatím zůstává za PINem": "Rodičovský PIN zamyká len citlivé veci: sprievodca rodičov už nezamyká Zvuk a hovor ani Vzhľad a farby, rozcestník Nastavení a súkromie v pomoci sú bez PINu a texty sprievodcu opisujú zámok podľa skutočnosti. Prehľad pokroku zatiaľ zostáva za PIN-om",
  "Aktualizace Android aplikace jdou bez PINu — kontrola, stažení i instalace v Nastavení → Aplikace → Aktualizace; ověření otisku SHA-256 a systémová instalace s Google Play Protect platí dál a žádná aktualizace není vynucená": "Aktualizácie Android aplikácie idú bez PINu — kontrola, stiahnutie aj inštalácia v Nastaveniach → Aplikácia → Aktualizácia; overenie odtlačku SHA-256 a systémová inštalácia s Google Play Protect platia naďalej a žiadna aktualizácia nie je vynútená",
  "Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem": "Android aplikácia (APK) 1.20.8 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA v tenkom Android obale. Stará APK 1.18.7 je pre známe vážne chyby stiahnutá a nepoužívajte ju. V APK je hlasový vstup zámerne vypnutý a passkey ani prihlásenie cez Google zatiaľ nie sú dostupné; účet funguje e-mailom",
  // Verze 1.20.8: APK texty.
  "Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji.": "Android aplikácia (APK) 1.20.8 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA. Stará APK 1.18.7 je pre známe vážne vady stiahnutá a nepoužívajte ju.",
  "Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA, jen zabalená pro Android.": "Android aplikácia (APK) 1.20.8 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA, len zabalená pre Android.",
  "Aplikace pro Android (APK) 1.20.8 beta": "Aplikácia pre Android (APK) 1.20.8 beta",
  "O Android aplikaci (APK) 1.20.8 beta": "O Android aplikácii (APK) 1.20.8 beta",
  "Pokud máte APK 1.18.7 z dřívějška nainstalovanou, odinstalujte ji a používejte novou APK 1.20.8 beta, webovou verzi nebo PWA.": "Ak máte APK 1.18.7 z minulosti nainštalovanú, odinštalujte ju a používajte novú APK 1.20.8 beta, webovú verziu alebo PWA.",
  "na stránce": "na stránke",
  "Nejdřív se přihlaste": "Najprv sa prihláste",
  // Průvodce rodičů, krok PIN (1.20.8): celé věty, slovník nestačí.
  "Čtyři číslice zamykají jen citlivé věci pro rodiče — účet, správu profilů, záznamy hovorů, vlastní situace, AI dispečera, adresu a tahák v nastavení, soukromí a data. Více, běžné nastavení, nápověda a aktualizace jsou bez PINu. Trénink ani tahák se nezamykají.":
    "Štyri číslice zamykajú len citlivé veci pre rodičov — účet, správu profilov, záznamy hovorov, vlastné situácie, AI dispečera, adresu a ťahák v nastaveniach, súkromie a dáta. Viac, bežné nastavenia, pomoc a aktualizácie sú bez PINu. Tréning ani ťahák sa nezamykajú.",
  "PIN, který se nastaví při prvním vstupu k citlivé věci pro rodiče — zadáte ho dvakrát. Uložený je jen jako otisk (hash) se solí v tomto zařízení, nikdy jako text, a nikam se neposílá.":
    "PIN, ktorý sa nastaví pri prvom vstupe k citlivej veci pre rodičov — zadáte ho dvakrát. Uložený je len ako odtlačok (hash) so soľou v tomto zariadení, nikdy ako text, a nikam sa neposiela.",
  "Zvolte PIN, který dítě neuhodne. Změnit ho jde v Nastavení → Zabezpečení a data → Rodičovský PIN. Odemčení platí jen do zavření aplikace — při dalším spuštění jsou citlivé věci zase zamčené, běžné věci dál bez PINu.":
    "Zvoľte PIN, ktorý dieťa neuhádne. Zmeniť ho možno v Nastaveniach → Zabezpečenie a dáta → Rodičovský PIN. Odomknutie platí len do zavretia aplikácie — pri ďalšom spustení sú citlivé veci znova zamknuté, bežné veci naďalej bez PINu.",
  "Dítě se nedostane k citlivým údajům ani k jejich nastavení — a k tréninku, zvuku, vzhledu, jazyku, nápovědě i aktualizacím se přitom dostane vždycky bez PINu. Špatný PIN znamená jen klidnou hlášku; po 5 pokusech je pauza 30 sekund. Zapomenutý PIN jde resetovat přes přihlášení k rodičovskému účtu; bez účtu jde v aplikaci smazat všechna data v tomto zařízení (smaže profily, pokrok i PIN, nevratně). Tahák s adresou a seznam profilů jsou záměrně čitelné bez PINu, aby je dítě v nouzi našlo hned; upravovat profily může jen rodič po odemčení.":
    "Dieťa sa nedostane k citlivým údajom ani k ich nastaveniam — a k tréningu, zvuku, vzhľadu, jazyku, pomoci aj aktualizáciám sa pritom dostane vždy bez PINu. Nesprávny PIN znamená len pokojnú hlášku; po 5 pokusoch je prestávka 30 sekúnd. Zabudnutý PIN možno resetovať cez prihlásenie k rodičovskému účtu; bez účtu možno v aplikácii zmazať všetky dáta v tomto zariadení (zmaže profily, pokrok aj PIN, nevratne). Ťahák s adresou a zoznam profilov sú zámerne čitateľné bez PINu, aby ich dieťa v núdzi našlo hneď; upravovať profily môže len rodič po odomknutí.",
  "Nastaví se při prvním vstupu k citlivé věci; změna: Více → Nastavení → Zabezpečení a data → Rodičovský PIN":
    "Nastaví sa pri prvom vstupe k citlivej veci; zmena: Viac → Nastavenia → Zabezpečenie a dáta → Rodičovský PIN",
  "— rozcestník s vyhledáváním: skupiny Zábava, Moje věci, Pro rodiče, Pomoc a informace a Komunita. Běžné věci (nastavení zvuku, vzhledu a jazyka, nápověda, aktualizace) jsou bez PINu; za PINem jsou jen citlivé věci pro rodiče — Účet rodiče (Synthesis ID), záznamy hovorů, správa profilů, přehled pokroku a vlastní situace":
    "— rozcestník s vyhľadávaním: skupiny Zábava, Moje veci, Pre rodičov, Pomoc a informácie a Komunita. Bežné veci (nastavenia zvuku, vzhľadu a jazyka, pomoc, aktualizácie) sú bez PINu; za PIN-om sú len citlivé veci pre rodičov — Účet rodiča (Synthesis ID), záznamy hovorov, správa profilov, prehľad pokroku a vlastné situácie",
  "Kontroluju, jestli je nová verze…": "Kontrolujem, či je nová verzia…",
  "Je připravená verze": "Je pripravená verzia",
  "ke stažení": "na stiahnutie",
  "Součást společné vlny": "Súčasť spoločnej vlny",
  "Tato verze už není podporovaná. Doporučujeme aktualizovat, ale aplikace dál funguje a nic vás nenutí.": "Táto verzia už nie je podporovaná. Odporúčame aktualizovať, ale aplikácia ďalej funguje a nič vás nenúti.",
  "Stahuju aktualizaci…": "Sťahujem aktualizáciu…",
  "Zrušit stahování": "Zrušiť sťahovanie",
  "Kontroluju, že soubor je v pořádku…": "Kontrolujem, že súbor je v poriadku…",
  "Aktualizace je stažená a ověřená. Teď se otevře instalace Androidu a Google Play Protect soubor zkontroluje — to je normální, aplikace není z Google Play.": "Aktualizácia je stiahnutá a overená. Teraz sa otvorí inštalácia Androidu a Google Play Protect súbor skontroluje — to je normálne, aplikácia nie je z Google Play.",
  "Nainstalovat": "Nainštalovať",
  "Stažený soubor nesedí s ověřením, smazala jsem ho. Instalaci jsem nenabídla. Zkuste to prosím znovu.": "Stiahnutý súbor nesedí s overením, zmazala som ho. Inštaláciu som neponúkla. Skúste to prosím znova.",
  "Aktualizaci se teď nepodařilo zkontrolovat. Aplikace dál funguje jako dosud.": "Aktualizáciu sa teraz nepodarilo skontrolovať. Aplikácia ďalej funguje ako doteraz.",
  "Stáhnout APK": "Stiahnuť APK",
  "Android aplikace (APK) 1.20.2 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA v tenkém Android obalu. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. V APK je hlasový vstup záměrně vypnutý a passkey ani přihlášení přes Google zatím nejsou dostupné; účet funguje e-mailem": "Android aplikácia (APK) 1.20.2 je pripravená ako beta/testovacia verzia — rovnaká aplikácia ako web a PWA v tenkom Android obale. Stará APK 1.18.7 je pre známe vážne vady stiahnutá a nepoužívajte ju. V APK je hlasový vstup zámerne vypnutý a passkey ani prihlásenie cez Google zatiaľ nie sú dostupné; účet funguje e-mailom",
  // Safety Core posílené, volný hovor vypnutý (1.19.4).
  "Volný hovor je dočasně vypnutý pro všechny. Bezpečnostní pojistka Safety Core je posílená o další dětské formulace ubližování, dotýkání a lákání dítěte: rizikové sdělení se zpracuje pevnou odpovědí bez AI a hovor se zamkne. Odborná revize a živý retest stále čekají, proto volný hovor zůstává vypnutý a jeho bezpečnost není prokázaná": "Voľný hovor je dočasne vypnutý pre všetkých. Bezpečnostná poistka Safety Core je posilnená o ďalšie detské formulácie ubližovania, dotýkania a lákania dieťaťa: rizikové oznámenie sa spracuje pevnou odpoveďou bez AI a hovor sa zamkne. Odborná revízia a živý retest stále čakajú, preto voľný hovor zostáva vypnutý a jeho bezpečnosť nie je preukázaná",
  "Volný hovor je při startu aplikace zakázaný, dokud server čerstvě nepotvrdí jeho zapnutí; bez ověření přepínače se raději zavře. Scénáře a ostatní trénink dál fungují": "Voľný hovor je pri štarte aplikácie zakázaný, kým server čerstvo nepotvrdí jeho zapnutie; bez overenia prepínača sa radšej zavrie. Scenáre a ostatný tréning ďalej fungujú",
  "Volný hovor je v této verzi dočasně vypnutý pro všechny; scénáře a trénink dál fungují. Safety Core je posílené, ale odborná revize a živý retest stále čekají.": "Voľný hovor je v tejto verzii dočasne vypnutý pre všetkých; scenáre a tréning ďalej fungujú. Safety Core je posilnené, ale odborná revízia a živý retest stále čakajú.",
  // Vypnuté funkce zešednou s údržbovou hláškou (1.19.3).
  "Dočasně vypnuté — probíhá údržba. Zkuste to prosím později.": "Dočasne vypnuté — prebieha údržba. Skúste to prosím neskôr.",
  // QA 1.20.1: vypnutý trezor (i zapamatovaný) a TTS bez českého hlasu.
  "Trezor zatím nejde zapnout. Odvolání souhlasu, export a smazání účtu zůstávají dostupné.": "Trezor zatiaľ nejde zapnúť. Odvolanie súhlasu, export a zmazanie účtu zostávajú dostupné.",
  "Odemknout zapamatovaný": "Odomknúť zapamätaný",
  "Odemknout zapamatovaný trezor zatím nejde — trezor je dočasně vypnutý. Zapamatované údaje v tomto zařízení se tím nemažou; po zapnutí trezoru půjde odemknout jako dřív.": "Odomknúť zapamätaný trezor zatiaľ nejde — trezor je dočasne vypnutý. Zapamätané údaje v tomto zariadení sa tým nemažú; po zapnutí trezora pôjde odomknúť ako predtým.",
  "V tomto zařízení není český hlas pro předčítání k dispozici, takže dispečer mluvit nebude — text zůstane vidět a trénink funguje dál.": "V tomto zariadení nie je český hlas na predčítanie k dispozícii, takže dispečer hovoriť nebude — text zostane viditeľný a tréning funguje ďalej.",
  "Jak hlas zapnout: nainstalujte český hlas v nastavení zařízení (Android: Nastavení → Systém → Jazyky a zadávání → Převod textu na řeč, tam stáhnout český hlas; iPhone/iPad: Nastavení → Zpřístupnění → Mluvený obsah → Hlasy) a pak se sem vraťte. Nebo v Nastavení → Hlas předčítání zapněte AI hlas (Gemini), který hlas zařízení nepotřebuje — potřebuje ale Gemini klíč z Nastavení → AI dispečer.": "Ako hlas zapnúť: nainštalujte český hlas v nastaveniach zariadenia (Android: Nastavenia → Systém → Jazyky a zadávanie → Prevod textu na reč, tam stiahnuť český hlas; iPhone/iPad: Nastavenia → Prístupnosť → Hovorený obsah → Hlasy) a potom sa sem vráťte. Alebo v Nastavenia → Hlas predčítania zapnite AI hlas (Gemini), ktorý hlas zariadenia nepotrebuje — potrebuje však Gemini kľúč z Nastavenia → AI dispečer.",
  "Bezpečnostní pojistka volného hovoru: když dítě naznačí, že mu někdo ubližuje nebo se ho dotýká, aplikace okamžitě bez AI řekne, ať odejde od té osoby, najde dospělého a zavolá skutečnou 112 nebo 158, a že to není jeho vina. Na detaily se nikdy neptá": "Bezpečnostná poistka voľného hovoru: keď dieťa naznačí, že mu niekto ubližuje alebo sa ho dotýka, aplikácia okamžite bez AI povie, nech odíde od tej osoby, nájde dospelého a zavolá skutočnú 112 alebo 158, a že to nie je jeho vina. Na detaily sa nikdy nepýta",
  "Zabezpečení a spolehlivost po nezávislém auditu kódu: přísnější anonymizace a kratší uchování odeslaných záznamů hovorů, bezpečnější obnova databáze, limity serverové AI a produkční pojistka přepínačů funkcí, která při chybějící konfiguraci citlivé funkce raději zavře": "Zabezpečenie a spoľahlivosť po nezávislom audite kódu: prísnejšia anonymizácia a kratšie uchovávanie odoslaných záznamov hovorov, bezpečnejšia obnova databázy, limity serverovej AI a produkčná poistka prepínačov funkcií, ktorá pri chýbajúcej konfigurácii citlivé funkcie radšej zavrie",
  "Přihlášení existujících účtů funguje dál a aplikace běží i bez účtu.": "Prihlásenie existujúcich účtov funguje ďalej a aplikácia beží aj bez účtu.",
  "Scénáře a trénink dál fungují.": "Scenáre a tréning ďalej fungujú.",
  "Souhlas a výmaz účtu zůstávají dostupné.": "Súhlas a výmaz účtu zostávajú dostupné.",
  "Export dat a odvolání souhlasu zůstávají dostupné.": "Export údajov a odvolanie súhlasu zostávajú dostupné.",
  "Souhlas nejde nově udělit, odvolání souhlasu a výmaz účtu zůstávají dostupné.": "Súhlas sa nedá novo udeliť, odvolanie súhlasu a výmaz účtu zostávajú dostupné.",
  "Synchronizaci nejde nově zapnout, export dat a odvolání souhlasu zůstávají dostupné.": "Synchronizáciu sa nedá novo zapnúť, export údajov a odvolanie súhlasu zostávajú dostupné.",
  "Vypnuté funkce jsou teď vidět hned: když správce dočasně vypne volný hovor, podněty, registraci, serverovou AI nebo synchronizaci, příslušná karta, řádek nebo tlačítko zešedne a hned u něj stojí, že je funkce dočasně vypnutá kvůli údržbě. Dřív se to uživatel dozvěděl až po kliknutí. Výmaz účtu, odvolání souhlasu a export dat zůstávají dostupné i při vypnuté funkci": "Vypnuté funkcie sú teraz vidieť hneď: keď správca dočasne vypne voľný hovor, podnety, registráciu, serverovú AI alebo synchronizáciu, príslušná karta, riadok alebo tlačidlo zošedne a hneď pri ňom stojí, že je funkcia dočasne vypnutá pre údržbu. Predtým sa to používateľ dozvedel až po kliknutí. Výmaz účtu, odvolanie súhlasu a export údajov zostávajú dostupné aj pri vypnutej funkcii",
  // QA-003/004/005 (1.19.2): jazyk z webu, deep link, cache.
  "Slovenský web teď otevírá aplikaci rovnou slovensky: odkazy ze slovenských stránek nesou jazyk a aplikace si ho zapamatuje i po obnovení a bez internetu. Český web stejně tak otevírá češtinu a ruční změna jazyka v nastavení dál platí": "Slovenský web teraz otvára aplikáciu rovno po slovensky: odkazy zo slovenských stránok nesú jazyk a aplikácia si ho zapamätá aj po obnovení a bez internetu. Český web rovnako otvára češtinu a ručná zmena jazyka v nastaveniach platí ďalej",
  "Přímý odkaz do Účtu rodiče je spolehlivější: účet otevře jen platný odkaz, PIN brána zůstane i po obnovení stránky a po přechodu na novou verzi a neplatný parametr v adrese účet neotevře ani PIN neobejde": "Priamy odkaz do Účtu rodiča je spoľahlivejší: účet otvorí len platný odkaz, PIN brána zostane aj po obnovení stránky a po prechode na novú verziu a neplatný parameter v adrese účet neotvorí ani PIN neobíde",
  "Aktualizace aplikace je bezpečnější: nová verze se stáhne na pozadí a přepne se až kompletní, nikdy uprostřed hovoru, tréninku ani na PIN bráně účtu. Když se přechod nepovede, běží dál funkční verze a aktualizaci nabídne tlačítko místo opakovaného obnovování": "Aktualizácia aplikácie je bezpečnejšia: nová verzia sa stiahne na pozadí a prepne sa až kompletná, nikdy uprostred hovoru, tréningu ani na PIN bráne účtu. Keď sa prechod nepodarí, beží ďalej funkčná verzia a aktualizáciu ponúkne tlačidlo namiesto opakovaného obnovovania",
  "Nová verze je připravená. Aktualizovat?": "Nová verzia je pripravená. Aktualizovať?",
  "Aktualizovat teď": "Aktualizovať teraz",
  "Než začnete trénovat": "Skôr než začnete trénovať",
  "Tohle je zkušební verze, ne hotový produkt. Přečtěte si prosím, co aplikace umí — a co zatím neumí.": "Toto je skúšobná verzia, nie hotový produkt. Prečítajte si prosím, čo aplikácia vie — a čo zatiaľ nevie.",
  "Bezpečně se Samem je pořád ve vývoji a testuje se s prvními rodinami. Některé věci už fungují spolehlivě, jiné se teprve dokončují a ověřují.": "Bezpečne so Samom je stále vo vývoji a testuje sa s prvými rodinami. Niektoré veci už fungujú spoľahlivo, iné sa ešte dokončujú a overujú.",
  "Ikony jsou přepracované do jednotného duotónového stylu: všech 23 scénářů má vlastní tematickou ikonu místo emoji, navigace má domeček a mřížku, kategorie a piktogramy odpovědí jsou sjednocené": "Ikony sú prepracované do jednotného duotónového štýlu: všetkých 23 scenárov má vlastnú tematickú ikonu namiesto emoji, navigácia má domček a mriežku, kategórie a piktogramy odpovedí sú zjednotené",
  "Administrace Synthesis Control je přepracovaná: přehledové karty, přepínače funkcí jako vypínače a tabulka licenčních klíčů, která se na mobilu skládá do karet bez lámání textu": "Administrácia Synthesis Control je prepracovaná: prehľadové karty, prepínače funkcií ako vypínače a tabuľka licenčných kľúčov, ktorá sa na mobile skladá do kariet bez lámania textu",
  "Přepínače funkcí ze Synthesis Controlu platí hned: aplikace je načítá při startu, návratu do popředí, připojení k síti i každých 15 minut a funkce je zapnutá, jen když ji povolují server i Control. Vypnutý volný hovor se nenabízí a vypnutá registrace se v účtu rodiče nenabízí, server ji odmítne taky": "Prepínače funkcií zo Synthesis Controlu platia hneď: aplikácia ich načítava pri štarte, návrate do popredia, pripojení k sieti aj každých 15 minút a funkcia je zapnutá, len keď ju povoľujú server aj Control. Vypnutý voľný hovor sa neponúka a vypnutá registrácia sa v účte rodiča neponúka, server ju odmietne tiež",
  "Registrace nových účtů je dočasně vypnutá. Přihlášení existujících účtů funguje dál a aplikace běží i bez účtu.": "Registrácia nových účtov je dočasne vypnutá. Prihlásenie existujúcich účtov funguje ďalej a aplikácia beží aj bez účtu.",
  "Rodič může za PINem odeslat všechny záznamy hovorů na server k vylepšení odpovědí dispečera — jen po náhledu, s výslovným souhlasem a anonymizované bez jména profilu, přesných časů, telefonu, e-mailu a adresy. Záznamy vidí jen administrátor a mažou se nejpozději po 180 dnech": "Rodič môže za PIN-om odoslať všetky záznamy hovorov na server na vylepšenie odpovedí dispečera — len po náhľade, s výslovným súhlasom a anonymizované bez mena profilu, presných časov, telefónu, e-mailu a adresy. Záznamy vidí len administrátor a mažú sa najneskôr po 180 dňoch",
  "Záznamy hovorů od rodičů": "Záznamy hovorov od rodičov",
  "Odeslat všechny záznamy na server": "Odoslať všetky záznamy na server",
  "Souhlasím s odesláním anonymizovaných záznamů hovorů na server k vylepšení odpovědí dispečera.": "Súhlasím s odoslaním anonymizovaných záznamov hovorov na server na vylepšenie odpovedí dispečera.",
  "Odeslat záznamy k vylepšení odpovědí": "Odoslať záznamy na vylepšenie odpovedí",
  "9.12. <strong>Odeslání záznamů hovorů k vylepšení odpovědí:</strong> záznamy tréninkových a volných hovorů zůstávají jen v zařízení a nikam se samy neposílají. Rodič je může za PINem v sekci Více → Záznamy hovorů po náhledu a s výslovným souhlasem pro jedno odeslání poslat na server poskytovatele, aby šly vylepšit odpovědi dispečera. Před odesláním se záznamy anonymizují: jméno ani ID profilu dítěte se neposílají, přesné časy se zkracují na den a v textech se skrývá jméno, telefon, e-mail a adresa; server anonymizaci zopakuje. Odeslané záznamy vidí jen administrátor, nepoužívají se k jinému účelu ani se nezveřejňují a mažou se nejpozději po 180 dnech. Právním základem je souhlas zákonného zástupce (čl. 6 odst. 1 písm. a) GDPR); bez souhlasu se nic neodešle a odeslání lze pro další záznamy kdykoli neudělit. Právní revize tohoto zpracování stále čeká.": "9.12. <strong>Odoslanie záznamov hovorov na vylepšenie odpovedí:</strong> záznamy tréningových a voľných hovorov zostávajú len v zariadení a nikam sa samy neposielajú. Rodič ich môže za PIN-om v sekcii Viac → Záznamy hovorov po náhľade a s výslovným súhlasom pre jedno odoslanie poslať na server poskytovateľa, aby sa dali vylepšiť odpovede dispečera. Pred odoslaním sa záznamy anonymizujú: meno ani ID profilu dieťaťa sa neposielajú, presné časy sa skracujú na deň a v textoch sa skrýva meno, telefón, e-mail a adresa; server anonymizáciu zopakuje. Odoslané záznamy vidí len administrátor, nepoužívajú sa na iný účel ani sa nezverejňujú a mažú sa najneskôr po 180 dňoch. Právnym základom je súhlas zákonného zástupcu (čl. 6 ods. 1 písm. a) GDPR); bez súhlasu sa nič neodošle. Právna revízia tohto spracovania stále čaká. Rozhodujúce je české znenie podmienok.",
  "Dispečer reaguje hned jako skutečný: po tvé větě se okamžitě ukáže potvrzení, odpovídá krátkými větami a přímou otázkou bez dlouhého vysvětlování a větu mimo nouzi krátce odmítne a vrátí tě k tréninku": "Dispečer reaguje hneď ako skutočný: po tvojej vete sa okamžite ukáže potvrdenie, odpovedá krátkymi vetami a priamou otázkou bez dlhého vysvetľovania a vetu mimo núdze krátko odmietne a vráti ťa k tréningu",
  "Rozumím. Poslouchám tě.": "Rozumiem. Počúvam ťa.",
  "To sem nepatří. Trénujeme volání o pomoc. Co se stalo?": "To sem nepatrí. Trénujeme volanie o pomoc. Čo sa stalo?",
  // Oprava přepínačů funkcí — hairpin (1.19.2).
  "Oprava přepínačů funkcí: vypnutí podnětů nebo registrace v administraci Synthesis Control se teď spolehlivě projeví i na serveru aplikace. Server se Controlu ptá nejdřív vnitřní adresou a veřejnou má jako zálohu; když Control neodpovídá, zapíše to do logu místo tichého přehlédnutí": "Oprava prepínačov funkcií: vypnutie podnetov alebo registrácie v administrácii Synthesis Control sa teraz spoľahlivo prejaví aj na serveri aplikácie. Server sa Controlu pýta najprv vnútornou adresou a verejnú má ako zálohu; keď Control neodpovedá, zapíše to do logu namiesto tichého prehliadnutia",
  // Uvítání dispečerů bez opakování (1.19.1).
  "Dobrý den, hasiči 150, tady Tom. Co se stalo?": "Dobrý deň, hasiči 150, tu Tom. Čo sa stalo?",
  "Dobrý den, záchranka 155, tady Lucka. Co se stalo?": "Dobrý deň, záchranka 155, tu Lucka. Čo sa stalo?",
  "Dobrý den, policie 158, tady Ema. Co se stalo?": "Dobrý deň, polícia 158, tu Ema. Čo sa stalo?",
  "Dobrý den, tísňová linka 112, tady Sam. Co se stalo?": "Dobrý deň, tiesňová linka 112, tu Sam. Čo sa stalo?",
  "Tady Tom.": "Tu Tom.",
  "Tady Lucka.": "Tu Lucka.",
  "Tady Ema.": "Tu Ema.",
  "Tady Sam.": "Tu Sam.",
  "Uvítání dispečerů se už neopakuje: v hovoru je jméno a linka jen jednou, například Dobrý den, tísňová linka 112, tady Sam. Co se stalo? Platí pro všechny čtyři dispečery v češtině i slovenštině": "Uvítanie dispečerov sa už neopakuje: v hovore je meno a linka len raz, napríklad Dobrý deň, tiesňová linka 112, tu Sam. Čo sa stalo? Platí pre všetkých štyroch dispečerov v češtine aj slovenčine",
  // Administrace přepínačů funkcí (1.19.0).
  "Přepínače funkcí": "Prepínače funkcií",
  "Volný hovor je dočasně vypnutý": "Voľný hovor je dočasne vypnutý",
  "Správce aplikace volný hovor dočasně vypnul pro všechny. Scénáře a trénink dál fungují.": "Správca aplikácie voľný hovor dočasne vypol pre všetkých. Scenáre a tréning ďalej fungujú.",
  "Podněty jsou dočasně vypnuté": "Podnety sú dočasne vypnuté",
  "Správce aplikace odesílání podnětů dočasně vypnul pro všechny.": "Správca aplikácie odosielanie podnetov dočasne vypol pre všetkých.",
  "Audit log přepínačů": "Audit log prepínačov",
  "Ano, potvrdit změnu": "Áno, potvrdiť zmenu",
  "citlivá funkce": "citlivá funkcia",
  "Administrace přepínačů funkcí: administrátor může v nastavení Rodič a účet zapínat a vypínat funkce pro všechny uživatele, citlivé funkce jen po výslovném potvrzení a každá změna se zapisuje do audit logu. Východ Je to skutečné je připravený, ale zatím vůbec neaktivní a výchozí vypnutý":
    "Administrácia prepínačov funkcií: administrátor môže v nastaveniach Rodič a účet zapínať a vypínať funkcie pre všetkých používateľov, citlivé funkcie len po výslovnom potvrdení a každá zmena sa zapisuje do audit logu. Východ Je to skutočné je pripravený, ale zatiaľ vôbec neaktívny a predvolene vypnutý",
  // Licence zdarma (1.19.0) — changelog a bod 12.3 podmínek.
  "Licence zdarma: Bezpečně se Samem je pro rodiče a veřejnost zdarma bez registrace (edice COMMUNITY, 0 Kč) a školy, školky, kroužky i sponzoři můžou dostat bezplatnou partnerskou licenci (GRANTED_PARTNER, 0 Kč). Zdrojový kód zůstává pod licencí MIT. Partnerská licence školní režim jen připravuje a opravňuje — školní režim zatím neexistuje a zapne se, až bude funkce hotová a globálně povolená přepínačem funkcí; skutečné volání navíc vždy jen s povolením rodiče a zatím není aktivní. Znění licencí čeká na právní revizi":
    "Licencie zadarmo: Bezpečne so Samom je pre rodičov a verejnosť zadarmo bez registrácie (edícia COMMUNITY, 0 Kč) a školy, škôlky, krúžky aj sponzori môžu dostať bezplatnú partnerskú licenciu (GRANTED_PARTNER, 0 Kč). Zdrojový kód zostáva pod licenciou MIT. Partnerská licencia školský režim len pripravuje a oprávňuje — školský režim zatiaľ neexistuje a zapne sa, až bude funkcia hotová a globálne povolená prepínačom funkcií; skutočné volanie navyše vždy len s povolením rodiča a zatiaľ nie je aktívne. Znenie licencií čaká na právnu revíziu",
  "Licence zdarma": "Licencie zadarmo",
  "partnerskou licenci": "partnerskú licenciu",
  "partnerská licence": "partnerská licencia",
  "školní režim": "školský režim",
  "zneplatnit": "zneplatniť",
  "právní revizi": "právnu revíziu",
  // Licence (1.19.0) — stránka rodiče a administrace licencí.
  "Licence": "Licencia",
  "Bezplatná licence pro školy a partnery — základní funkce jsou zdarma i bez ní": "Bezplatná licencia pre školy a partnerov — základné funkcie sú zadarmo aj bez nej",
  "Přepínače funkcí, licence, podněty, tickety, statistiky a role účtů — jen pro administrátory": "Prepínače funkcií, licencie, podnety, tickety, štatistiky a roly účtov — len pre administrátorov",
  "Jen pro administrátory. Přepínače funkcí, licence, podněty, tickety, statistiky a role účtů.": "Len pre administrátorov. Prepínače funkcií, licencie, podnety, tickety, štatistiky a roly účtov.",
  "Aktuální edice:": "Aktuálna edícia:",
  "GRANTED_PARTNER — licence pro školu nebo partnera, zdarma": "GRANTED_PARTNER — licencia pre školu alebo partnera, zadarmo",
  "COMMUNITY — zdarma, bez registrace": "COMMUNITY — zadarmo, bez registrácie",
  "Držitel licence:": "Držiteľ licencie:",
  "Platnost do:": "Platnosť do:",
  "bez omezení platnosti": "bez obmedzenia platnosti",
  "Stav licence:": "Stav licencie:",
  "po platnosti — běží ochranná lhůta 30 dní, požádejte prosím o prodloužení": "po platnosti — beží ochranná lehota 30 dní, požiadajte prosím o predĺženie",
  "vypršela — platí základní edice COMMUNITY, data i pokrok zůstávají": "vypršala — platí základná edícia COMMUNITY, dáta aj pokrok zostávajú",
  "zneplatněná serverem — platí základní edice COMMUNITY": "zneplatnená serverom — platí základná edícia COMMUNITY",
  "server ji neuznal jako platnou": "server ju neuznal ako platnú",
  "Podpis licence ověřen offline.": "Podpis licencie overený offline.",
  "Funkce navíc:": "Funkcie navyše:",
  "základní trénink": "základný tréning",
  "školní režim (zatím se připravuje)": "školský režim (zatiaľ sa pripravuje)",
  "tiskové balíčky": "tlačové balíčky",
  "skutečné volání (zatím neaktivní)": "skutočné volanie (zatiaľ neaktívne)",
  "Bez licence máte všechny základní funkce zdarma. Licence je jen pro školy, školky, kroužky a partnery, kteří dostanou funkce navíc (například tiskové balíčky; školní režim licence zatím jen připravuje a zapne se, až bude hotový a globálně povolený). Všechny edice jsou zdarma. Znění licencí čeká na právní revizi.":
    "Bez licencie máte všetky základné funkcie zadarmo. Licencia je len pre školy, škôlky, krúžky a partnerov, ktorí dostanú funkcie navyše (napríklad tlačové balíčky; školský režim licencia zatiaľ len pripravuje a zapne sa, až bude hotový a globálne povolený). Všetky edície sú zadarmo. Znenie licencií čaká na právnu revíziu.",
  "Globální přepínače funkcí administrátora jsou nadřazené licenci: ani platná licence nezapne funkci, kterou administrátor vypnul. Skutečné volání z aplikace navíc vždy vyžaduje povolení rodiče a zatím vůbec není aktivní.":
    "Globálne prepínače funkcií administrátora sú nadriadené licencii: ani platná licencia nezapne funkciu, ktorú administrátor vypol. Skutočné volanie z aplikácie navyše vždy vyžaduje povolenie rodiča a zatiaľ vôbec nie je aktívne.",
  "Licenční token od školy nebo partnera": "Licenčný token od školy alebo partnera",
  "Vložte sem licenční token": "Vložte sem licenčný token",
  "Ověřit a uložit licenci": "Overiť a uložiť licenciu",
  "Odebrat licenci z tohoto zařízení": "Odobrať licenciu z tohto zariadenia",
  "Token nemá platný tvar licence pro Bezpečně se Samem.": "Token nemá platný tvar licencie pre Bezpečne so Samom.",
  "Licence je platná a uložená v tomto zařízení.": "Licencia je platná a uložená v tomto zariadení.",
  "Licence je po platnosti, ale běží ochranná lhůta — uložena, požádejte prosím o prodloužení.": "Licencia je po platnosti, ale beží ochranná lehota — uložená, požiadajte prosím o predĺženie.",
  "Licence vypršela, neuložili jsme ji. Základní funkce zůstávají zdarma.": "Licencia vypršala, neuložili sme ju. Základné funkcie zostávajú zadarmo.",
  "Licence byla zneplatněná, neuložili jsme ji.": "Licencia bola zneplatnená, neuložili sme ju.",
  "Server licenci neuznal jako platnou, neuložili jsme ji.": "Server licenciu neuznal ako platnú, neuložili sme ju.",
  "Server není dostupný. Podpis licence sedí, uložili jsme ji; platnost se ověří při příštím spojení.": "Server nie je dostupný. Podpis licencie sedí, uložili sme ju; platnosť sa overí pri ďalšom spojení.",
  "Podpis licence nesedí, neuložili jsme ji.": "Podpis licencie nesedí, neuložili sme ju.",
  "Server není dostupný a podpis se v tomto prohlížeči nepodařilo ověřit offline. Licenci jsme neuložili, zkuste to prosím s připojením.":
    "Server nie je dostupný a podpis sa v tomto prehliadači nepodarilo overiť offline. Licenciu sme neuložili, skúste to prosím s pripojením.",
  "Licence odebrána. Platí základní edice COMMUNITY zdarma.": "Licencia odobraná. Platí základná edícia COMMUNITY zadarmo.",
  "Licence pro školy a partnery": "Licencie pre školy a partnerov",
  "Vydání bezplatné licence GRANTED_PARTNER pro školu nebo sponzora. Token po vydání pošlete držiteli; vloží ho v nastavení Rodič a účet na stránce Licence. Všechny edice jsou zdarma.":
    "Vydanie bezplatnej licencie GRANTED_PARTNER pre školu alebo sponzora. Token po vydaní pošlete držiteľovi; vloží ho v nastaveniach Rodič a účet na stránke Licencia. Všetky edície sú zadarmo.",
  "Edice": "Edícia",
  "GRANTED_PARTNER — škola / partner (zdarma)": "GRANTED_PARTNER — škola / partner (zadarmo)",
  "COMMUNITY — základní (zdarma)": "COMMUNITY — základná (zadarmo)",
  "Druh": "Druh",
  "Škola": "Škola",
  "Sponzor": "Sponzor",
  "Držitel (název školy nebo partnera)": "Držiteľ (názov školy alebo partnera)",
  "Například Základní škola…": "Napríklad Základná škola…",
  "E-mail držitele (nepovinný)": "E-mail držiteľa (nepovinný)",
  "Platnost do (nepovinné, prázdné = bez omezení)": "Platnosť do (nepovinné, prázdne = bez obmedzenia)",
  "Vydat licenci": "Vydať licenciu",
  "Licence vydána. Token zkopírujte a pošlete držiteli; znovu se nemusí zobrazit.": "Licencia vydaná. Token skopírujte a pošlete držiteľovi; znovu sa nemusí zobraziť.",
  "Token vydané licence": "Token vydanej licencie",
  "Zkopírovat token": "Skopírovať token",
  "Token zkopírován.": "Token skopírovaný.",
  "Kopírování se nepodařilo, token označte a zkopírujte ručně.": "Kopírovanie sa nepodarilo, token označte a skopírujte ručne.",
  "Vydané licence": "Vydané licencie",
  "Načítám licence…": "Načítavam licencie…",
  "Zatím žádná vydaná licence.": "Zatiaľ žiadna vydaná licencia.",
  "Licence se nepodařilo načíst.": "Licencie sa nepodarilo načítať.",
  "Vydání licence se nezdařilo.": "Vydanie licencie sa nepodarilo.",
  "zneplatněná": "zneplatnená",
  "po platnosti (ochranná lhůta)": "po platnosti (ochranná lehota)",
  "vypršela": "vypršala",
  "škola": "škola",
  "sponzor": "sponzor",
  "platnost do:": "platnosť do:",
  "bez omezení": "bez obmedzenia",
  "Zneplatnit licenci": "Zneplatniť licenciu",
  "Opravdu zneplatnit licenci držitele": "Naozaj zneplatniť licenciu držiteľa",
  "Funkce navíc přestanou platit, základní funkce zůstanou zdarma.": "Funkcie navyše prestanú platiť, základné funkcie zostanú zadarmo.",
  "Licence zneplatněná.": "Licencia zneplatnená.",
  "Zneplatnění licence se nezdařilo.": "Zneplatnenie licencie sa nepodarilo.",
  "Audit log licencí": "Audit log licencií",
  "Zatím žádný záznam o licencích.": "Zatiaľ žiadny záznam o licenciách.",
  "Ověření licence se nezdařilo.": "Overenie licencie sa nepodarilo.",
  "Nejdřív se přihlaste.": "Najprv sa prihláste.",
  "Neplatná odpověď serveru.": "Neplatná odpoveď servera.",
  "Požadavek se nezdařil.": "Požiadavka sa nepodarila.",
  // Synthesis Control (1.19.0) — automatický bezplatný klíč instalace.
  "Automatický bezplatný klíč instalace: při prvním spojení se serverem si aplikace sama zdarma aktivuje pseudonymní klíč edice COMMUNITY pro službu Synthesis Control, která spravuje přepínače funkcí všech aplikací Synthesis. Server dostane jen náhodné číslo instalace a verzi aplikace — žádné údaje dítěte ani polohu; země se posílá jen tehdy, když ji rodič výslovně zvolí na stránce Licence, kde jde klíč i vypnout a smazat v zařízení i na serveru. Bez spojení aplikace funguje dál jako dosud a základní funkce klíč nikdy neblokuje":
    "Automatický bezplatný kľúč inštalácie: pri prvom spojení so serverom si aplikácia sama zadarmo aktivuje pseudonymný kľúč edície COMMUNITY pre službu Synthesis Control, ktorá spravuje prepínače funkcií všetkých aplikácií Synthesis. Server dostane len náhodné číslo inštalácie a verziu aplikácie — žiadne údaje dieťaťa ani polohu; krajina sa posiela len vtedy, keď ju rodič výslovne zvolí na stránke Licencia, kde sa dá kľúč aj vypnúť a zmazať v zariadení aj na serveri. Bez spojenia aplikácia funguje ďalej ako dosiaľ a základné funkcie kľúč nikdy neblokuje",
  "Automatický bezplatný klíč této instalace": "Automatický bezplatný kľúč tejto inštalácie",
  "Klíč instalace je vypnutý. Aplikace nic neposílá a všechny základní funkce fungují zdarma i bez něj.":
    "Kľúč inštalácie je vypnutý. Aplikácia nič neposiela a všetky základné funkcie fungujú zadarmo aj bez neho.",
  "Znovu zapnout klíč instalace": "Znovu zapnúť kľúč inštalácie",
  "Edice:": "Edícia:",
  "COMMUNITY — zdarma": "COMMUNITY — zadarmo",
  "— zdarma": "— zadarmo",
  "Číslo klíče:": "Číslo kľúča:",
  "Stav klíče:": "Stav kľúča:",
  "zneplatněný serverem — platí základní edice COMMUNITY": "zneplatnený serverom — platí základná edícia COMMUNITY",
  "aktivní": "aktívny",
  "Poslední spojení se serverem:": "Posledné spojenie so serverom:",
  "zatím žádné": "zatiaľ žiadne",
  "Klíč se vytvoří automaticky a zdarma při prvním spojení se serverem. Bez spojení aplikace funguje dál jako dosud.":
    "Kľúč sa vytvorí automaticky a zadarmo pri prvom spojení so serverom. Bez spojenia aplikácia funguje ďalej ako dosiaľ.",
  "Klíč patří jen této instalaci aplikace. Server dostane pouze náhodné pseudonymní číslo instalace, verzi aplikace a přepínače funkcí — žádné údaje dítěte, žádnou polohu a žádný účet. Slouží k tomu, aby administrátor mohl zapínat a vypínat funkce a počítat aktivní instalace. Základní funkce klíč nikdy neblokuje.":
    "Kľúč patrí len tejto inštalácii aplikácie. Server dostane iba náhodné pseudonymné číslo inštalácie, verziu aplikácie a prepínače funkcií — žiadne údaje dieťaťa, žiadnu polohu a žiadny účet. Slúži na to, aby administrátor mohol zapínať a vypínať funkcie a počítať aktívne inštalácie. Základné funkcie kľúč nikdy neblokuje.",
  "Země (nepovinné)": "Krajina (nepovinné)",
  "Neuvedeno": "Neuvedené",
  "Česko": "Česko",
  "Slovensko": "Slovensko",
  "Země se posílá jen tehdy, když ji tady výslovně zvolíte. Bez volby se neposílá žádná země.":
    "Krajina sa posiela len vtedy, keď ju tu výslovne zvolíte. Bez voľby sa neposiela žiadna krajina.",
  "Vypnout a smazat klíč": "Vypnúť a zmazať kľúč",
  "Země je nastavená jako neuvedená a dál se neposílá.": "Krajina je nastavená ako neuvedená a ďalej sa neposiela.",
  "Země je uložená a odeslaná na server.": "Krajina je uložená a odoslaná na server.",
  "Země je uložená v tomto zařízení a odešle se při příštím spojení se serverem.":
    "Krajina je uložená v tomto zariadení a odošle sa pri ďalšom spojení so serverom.",
  "Klíč instalace je vypnutý a smazaný v tomto zařízení i na serveru. Aplikace dál funguje zdarma bez něj.":
    "Kľúč inštalácie je vypnutý a zmazaný v tomto zariadení aj na serveri. Aplikácia ďalej funguje zadarmo bez neho.",
  "Klíč instalace je vypnutý a smazaný v tomto zařízení. Server se nepodařilo kontaktovat, záznam na serveru proto může zůstat. Aplikace dál funguje zdarma bez něj.":
    "Kľúč inštalácie je vypnutý a zmazaný v tomto zariadení. Server sa nepodarilo kontaktovať, záznam na serveri preto môže zostať. Aplikácia ďalej funguje zadarmo bez neho.",
  "Klíč instalace je znovu zapnutý.": "Kľúč inštalácie je znovu zapnutý.",
  "Klíč instalace je znovu zapnutý a vytvoří se při příštím spojení se serverem.":
    "Kľúč inštalácie je znovu zapnutý a vytvorí sa pri ďalšom spojení so serverom.",
  "Aktivní klíče instalací a přepínače funkcí všech aplikací Synthesis jsou v univerzální administraci Synthesis Control. Přepínače a licence Sama níže zůstávají a platí dál pro tuto aplikaci.":
    "Aktívne kľúče inštalácií a prepínače funkcií všetkých aplikácií Synthesis sú v univerzálnej administrácii Synthesis Control. Prepínače a licencie Sama nižšie zostávajú a platia ďalej pre túto aplikáciu.",
  "Otevřít administraci Synthesis Control": "Otvoriť administráciu Synthesis Control",
  // SAFETY_EXIT (1.19.0) — připraveno, zatím neaktivní.
  "Volání skutečné pomoci z aplikace": "Volanie skutočnej pomoci z aplikácie",
  "Je to skutečné": "Je to skutočné",
  "Trénink skončil.": "Tréning sa skončil.",
  "Jestli se něco děje doopravdy, jdi za dospělým a řekni mu, co se děje.": "Ak sa niečo deje naozaj, choď za dospelým a povedz mu, čo sa deje.",
  "Opravdu chceš volat": "Naozaj chceš volať",
  "Ano, volat": "Áno, volať",
  "Východ z tréninku Je to skutečné je v aplikaci připravený, ale zatím vůbec neaktivní: dítě ho neuvidí, rodič ho v nastavení zatím nemůže zapnout a aplikace žádné skutečné číslo nevytočí ani neotevře dialer. Až po právní a odborné revizi bude platit, že volat půjde jen s povolením rodiče za PINem, výchozí vypnuté a vždy s potvrzením před vytočením; čísla budou podle země zvolené rodičem, pro Slovensko navíc 159, 18 300 a 116 000":
    "Východ z tréningu Je to skutočné je v aplikácii pripravený, ale zatiaľ vôbec neaktívny: dieťa ho neuvidí, rodič ho v nastaveniach zatiaľ nemôže zapnúť a aplikácia žiadne skutočné číslo nevytočí ani neotvorí dialer. Až po právnej a odbornej revízii bude platiť, že volať pôjde len s povolením rodiča za PINom, predvolene vypnuté a vždy s potvrdením pred vytočením; čísla budú podľa krajiny zvolenej rodičom, pre Slovensko navyše 159, 18 300 a 116 000",
  // Větvené scénáře (1.18.24): stav, pokyn podle větve, uklidnění.
  "Zůstaň u něj": "Zostaň pri ňom",
  "zůstaň u něj": "zostaň pri ňom",
  "mluv na něj": "hovor na neho",
  "u toho člověka": "pri tom človeku",
  "Lince bezpečí": "Linke detskej istoty",
  "říkej to tak dlouho, dokud ti někdo nepomůže": "hovor to tak dlho, kým ti niekto nepomôže",
  "co mám dělat": "čo mám robiť",
  "na mě": "na mňa",
  "Nevím je v pořádku": "Neviem je v poriadku",
  "Jsem tu s tebou a nikam nespěcháme": "Som tu s tebou a nikam sa neponáhľame",
  "špatná volba nekončí prohrou": "zlá voľba nekončí prehrou",
  "Rodičovské stránky jsou na mobilu kratší a přehlednější": "Rodičovské stránky sú na mobile kratšie a prehľadnejšie",
  "Témata výuky jsou tři rozbalovací skupiny s počtem zapnutých témat": "Témy výučby sú tri rozbaľovacie skupiny s počtom zapnutých tém",
  "místo 90 přepínačů pod sebou": "namiesto 90 prepínačov pod sebou",
  "ve Více přibyly chybějící řádky": "vo Viac pribudli chýbajúce riadky",
  "názvy řádků sedí s cílovými stránkami": "názvy riadkov sedia s cieľovými stránkami",
  "ve Vzhledu jsou vlastní barvy pod rozbalením": "vo Vzhľade sú vlastné farby pod rozbalením",
  "v průvodci pro rodiče i editoru profilu drží hlavní tlačítko dole na obrazovce": "v sprievodcovi pre rodičov aj editore profilu drží hlavné tlačidlo dole na obrazovke",
  "dlouhá vysvětlení ve Statistikách, Podnětu, Podpoře, Instalaci a nápovědě jsou schovaná pod rozbalením": "dlhé vysvetlenia v Štatistikách, Podnete, Podpore, Inštalácii a nápovede sú schované pod rozbalením",
  // UX dětských a výukových stránek (1.18.23): záložky, krátké úvody.
  "Dětské a výukové stránky jsou na mobilu přehlednější: v Tréninku jsou nahoře záložky Situace a Další trénink, takže výuka není schovaná pod scénáři, v hovoru i volném hovoru jsou odpovědi a ovládání vidět bez posouvání, u Linky bezpečí jsou odpovědi hned pod otázkou a informace pro dospělé pod rozbalením, výukové seznamy už neukazují kódy témat, v hodnocení a úvodu drží hlavní tlačítka dole na obrazovce a v editoru vlastní situace je povinné nahoře, nepovinné pod rozbalením a Uložit dole": "Detské a výukové stránky sú na mobile prehľadnejšie: v Tréningu sú hore záložky Situácie a Ďalší tréning, takže výučba nie je schovaná pod scenármi, v hovore aj voľnom hovore sú odpovede a ovládanie vidieť bez posúvania, pri Linke detskej istoty sú odpovede hneď pod otázkou a informácie pre dospelých pod rozbalením, výukové zoznamy už neukazujú kódy tém, v hodnotení a úvode držia hlavné tlačidlá dole na obrazovke a v editore vlastnej situácie je povinné hore, nepovinné pod rozbalením a Uložiť dole",
  "Situace": "Situácie",
  "Jen trénink — doopravdy se nikam nedovoláš. V nouzi volej": "Len tréning — naozaj sa nikam nedovoláš. V núdzi volaj",
  "Co už umíš, a co ještě čeká": "Čo už vieš a čo ešte čaká",
  "Nejdřív ho zapne rodič v nastavení": "Najprv ho zapne rodič v nastaveniach",
  "Písničky o důležitých číslech": "Pesničky o dôležitých číslach",
  "Vybarvi Sama a záchranáře": "Vyfarbi Sama a záchranárov",
  "E-mail, passkey nebo Google — trénink jde i bez účtu": "E-mail, passkey alebo Google — tréning ide aj bez účtu",
  "Nastavení a nápověda — za PINem": "Nastavenia a pomoc — za PINom",
  "Odpověz v klidu. Nezavěšuj první.": "Odpovedz v pokoji. Nezavesuj prvý.",
  // Hovor varianta B „Bublina" (1.18.24).
  "Hovor běží": "Hovor beží",
  "Dispečer píše…": "Dispečer píše…",
  "Obrazovka hovoru scénáře je nová podle varianty Bublina: dispečer s avatarem a odznakem linky nahoře, otázka v řečové bublině s tlačítkem Přečíst otázku, odpovědi s piktogramem a předčítáním, tlačítka Nevím, co říct, Bojím se a Můj tahák i tečky pokroku jsou vidět bez posouvání. Jméno dispečera je jen jednou a Ukončit trénink zůstává nahoře":
    "Obrazovka hovoru scenára je nová podľa variantu Bublina: dispečer s avatarom a odznakom linky hore, otázka v rečovej bubline s tlačidlom Prečítať otázku, odpovede s piktogramom a predčítaním, tlačidlá Neviem, čo povedať, Bojím sa a Môj ťahák aj bodky pokroku sú vidieť bez posúvania. Meno dispečera je len raz a Ukončiť tréning zostáva hore",
  "Více o Lince bezpečí": "Viac o Linke detskej istoty",
  "zdarma, nonstop, anonymní. Když jsi v nebezpečí právě teď, volej 158.": "zadarmo, nonstop, anonymná. Keď si v nebezpečenstve práve teraz, volaj 158.",
  "Najdi na obrázku nebezpečná místa.": "Nájdi na obrázku nebezpečné miesta.",
  "Rozhodni sám, co uděláš. Žádná volba není trest.": "Rozhodni sám, čo urobíš. Žiadna voľba nie je trest.",
  "Klidné příběhy krok za krokem. Žádný test.": "Pokojné príbehy krok za krokom. Žiadny test.",
  "Najdi 4 nebezpečná místa. Ne všechno je nebezpečné.": "Nájdi 4 nebezpečné miesta. Nie všetko je nebezpečné.",
  "Ťukni na nebezpečné místo v obrázku, nebo vyber odpověď pod ním.": "Ťukni na nebezpečné miesto v obrázku, alebo vyber odpoveď pod ním.",
  "Ťukni na obrázek a poslechneš si, kdy se číslo volá. Jen trénink.": "Ťukni na obrázok a vypočuješ si, kedy sa číslo volá. Len tréning.",
  "Trénovat": "Trénovať",
  "Písničky začínají potichu.": "Pesničky začínajú potichu.",
  "Písničky o číslech, která pomáhají.": "Pesničky o číslach, ktoré pomáhajú.",
  "Po stažení hrají i bez internetu.": "Po stiahnutí hrajú aj bez internetu.",
  "Odznaky jsou za odvahu trénovat, ne za výkon. Máš jich": "Odznaky sú za odvahu trénovať, nie za výkon. Máš ich",
  "Kdo právě hraje?": "Kto práve hrá?",
  "Každé dítě má svůj profil a pokrok. Všechno zůstává jen v tomto zařízení.": "Každé dieťa má svoj profil a pokrok. Všetko zostáva len v tomto zariadení.",
  "Profily mění jen rodič v sekci Více.": "Profily mení len rodič v sekcii Viac.",
  "Zkusit znovu": "Skúsiť znova",
  "Vývoj Android aplikace (APK) je dočasně pozastavený a APK je stažená. Aplikace pro iOS nebude — na Androidu i iPhonu je webová verze nebo PWA.": "Vývoj Android aplikácie (APK) je dočasne pozastavený a APK je stiahnutá. Aplikácia pre iOS nebude — na Androide aj iPhone je webová verzia alebo PWA.",
  "Proč APK zatím není ke stažení": "Prečo APK zatiaľ nie je na stiahnutie",
  "Každá otázka má správnou a jednu špatnou odpověď. Osoby pište obecně — „někdo“, „někdo dospělý“ — ne konkrétní členy rodiny.": "Každá otázka má správnu a jednu zlú odpoveď. Osoby píšte všeobecne — „niekto“, „niekto dospelý“ — nie konkrétnych členov rodiny.",
  "Nepovinné: tipy, kategorie a závěr": "Nepovinné: tipy, kategória a záver",
  "Po vytočení se ozve dispečer. Nezavěšuj, dokud ti to neřekne.": "Po vytočení sa ozve dispečer. Nezavesuj, kým ti to nepovie.",
  // Rodičovské stránky kompaktně (UX 1.18.23).
  "— zapnuto": "— zapnutých",
  "Zapnout vše": "Zapnúť všetko",
  "Vypnout vše": "Vypnúť všetko",
  "Bez změny se ukazuje": "Bez zmeny sa ukazuje",
  "12 nejčastějších témat z každé skupiny": "12 najčastejších tém z každej skupiny",
  "Vlastní barvy": "Vlastné farby",
  "Rozložení zůstává stejné": "Rozloženie zostáva rovnaké",
  "se řídí nastavením telefonu": "sa riadi nastavením telefónu",
  "Přepnutí motivu vrátí vestavěné barvy, provedení zůstává": "Prepnutie motívu vráti vstavané farby, prevedenie zostáva",
  "Každé provedení má světlou i tmavou variantu": "Každé prevedenie má svetlú aj tmavú variantu",
  "Černá OLED provedení mají pravé černé pozadí a zapnou tmavý režim": "Čierne OLED prevedenia majú pravé čierne pozadie a zapnú tmavý režim",
  "Určuje jen oslovení": "Určuje len oslovenie",
  "Dospělý režim je věcný, bez hvězdiček a maskota; obsah tréninku je stejný": "Režim pre dospelých je vecný, bez hviezdičiek a maskota; obsah tréningu je rovnaký",
  "Věk (nepovinné)": "Vek (nepovinné)",
  "Co se odesílá a jak se počítá": "Čo sa odosiela a ako sa počíta",
  "Jak dlouho podnět uchováváme": "Ako dlho podnet uchovávame",
  "Bez souhlasu podnět zůstane soukromý": "Bez súhlasu podnet zostane súkromný",
  "Se souhlasem se může ukázat veřejně na této stránce, až po schválení": "So súhlasom sa môže ukázať verejne na tejto stránke, až po schválení",
  "Proč podpořit": "Prečo podporiť",
  "Jak záznamy fungují": "Ako záznamy fungujú",
  "Otázky dispečera a odpovědi dítěte z hovorů — jen v tomto zařízení, nikam se samy neposílají": "Otázky dispečera a odpovede dieťaťa z hovorov — len v tomto zariadení, nikam sa samy neposielajú",
  "Jak se chrání heslo a adresa serveru": "Ako sa chráni heslo a adresa servera",
  "Adresu serveru nastavíte v nastavení AI dispečera": "Adresu servera nastavíte v nastaveniach AI dispečera",
  "Když dítě zamrzne nebo se bojí, nabídne klidnou kartu s jednoduchou větou": "Keď dieťa zamrzne alebo sa bojí, ponúkne pokojnú kartu s jednoduchou vetou",
  "Není to chyba, hvězdičku neubírá": "Nie je to chyba, hviezdičku neuberá",
  "Dispečer mluví sám; vypnout jde i přímo v hovoru": "Dispečer hovorí sám; vypnúť ide aj priamo v hovore",
  "Vypne animace, přechody i hudbu": "Vypne animácie, prechody aj hudbu",
  "Na hlas dispečera nemá vliv": "Na hlas dispečera nemá vplyv",
  "Dítě může odpověď říct nahlas; přepis se ukáže k potvrzení, nahrávka se neukládá": "Dieťa môže odpoveď povedať nahlas; prepis sa ukáže na potvrdenie, nahrávka sa neukladá",
  "U odpovědí ano / ne / nevím obrázek vedle textu": "Pri odpovediach áno / nie / neviem obrázok vedľa textu",
  "Písničky tiše na pozadí; při hovoru a předčítání ztichnou": "Pesničky ticho na pozadí; pri hovore a predčítaní stíchnu",
  "Klidný režim hudbu vypíná": "Pokojný režim hudbu vypína",
  "AI hlas potřebuje Gemini klíč (Nastavení → AI dispečer)": "AI hlas potrebuje Gemini kľúč (Nastavenia → AI dispečer)",
  "Bez něj se používá systémový hlas zařízení": "Bez neho sa používa systémový hlas zariadenia",
  "Přečtěte si prosím celé podmínky, než aplikaci pustíte dítěti": "Prečítajte si prosím celé podmienky, kým aplikáciu pustíte dieťaťu",
  "Používáním aplikace nebo webu s nimi souhlasíte": "Používaním aplikácie alebo webu s nimi súhlasíte",
  "Poslední aktualizace": "Posledná aktualizácia",
  "Autorská práva": "Autorské práva",
  "Děti a dohled": "Deti a dohľad",
  "Práva a povinnosti": "Práva a povinnosti",
  "Ochrana osobních údajů": "Ochrana osobných údajov",
  "Zdravotnický obsah": "Zdravotnícky obsah",
  "Odpovědnost": "Zodpovednosť",
  "Právo a spory": "Právo a spory",
  "Adresa a tahák": "Adresa a ťahák",
  "Rodičovský PIN": "Rodičovský PIN",
  "Soukromí a data": "Súkromie a údaje",
  "Aktualizace": "Aktualizácie",
  "Podpora": "Podpora",
  "Vytvořit, upravit, smazat": "Vytvoriť, upraviť, zmazať",
  "Živé odpovědi a volný hovor": "Živé odpovede a voľný hovor",
  "Předčítání, klidný režim, hudba": "Predčítanie, pokojný režim, hudba",
  "Bez animací a hudby, pro všechny profily": "Bez animácií a hudby, pre všetky profily",
  "Kontrola nové verze": "Kontrola novej verzie",
  "seznam změn": "zoznam zmien",
  // AI dispečer — potvrzené trénování se neopakuje (1.18.23).
  "AI dispečer je nastavený": "AI dispečer je nastavený",
  "když AI neodpoví, jede předpřipravený dispečer": "keď AI neodpovie, ide predpripravený dispečer",
  "Jak AI dispečer funguje": "Ako AI dispečer funguje",
  "Trénování na datech": "Trénovanie na údajoch",
  "potvrzeno": "potvrdené",
  // Identita PWA a duplicitní ikony (1.18.22).
  "Máte na ploše víc ikon": "Máte na ploche viac ikon",
  "Ikony se teď liší vzhledem i názvem: světlá ikona s odznakem WEB a názvem „Se Samem Web\" je webová aplikace (PWA), tmavá ikona s odznakem APK a názvem „Se Samem APK\" je Android aplikace. Obě jsou v pořádku.": "Ikony sa teraz líšia vzhľadom aj názvom: svetlá ikona s odznakom WEB a názvom „Se Samem Web\" je webová aplikácia (PWA), tmavá ikona s odznakom APK a názvom „Se Samem APK\" je Android aplikácia. Obe sú v poriadku.",
  "Správná ikona otevře rovnou aplikaci s Domovem, bez adresního řádku prohlížeče": "Správna ikona otvorí rovno aplikáciu s Domovom, bez adresného riadku prehliadača",
  "Odstranění ikony ani zástupce nemaže profily, pokrok ani nastavení": "Odstránenie ikony ani zástupcu nemaže profily, pokrok ani nastavenia",
  "vytvoří jen zástupce a při každém opakování další ikonu": "vytvorí len zástupcu a pri každom opakovaní ďalšiu ikonu",
  "nové verze se pak aktualizují samy a ikona na ploše zůstává jedna": "nové verzie sa potom aktualizujú samy a ikona na ploche zostáva jedna",
  // Rodič a účet — stav a akce nahoře (1.18.22).
  "Účet je volitelný, aplikace funguje plně i bez něj": "Účet je voliteľný, aplikácia funguje plne aj bez neho",
  "je v tomto zařízení známý": "je v tomto zariadení známy",
  "Co účet umí a co zatím ne": "Čo účet vie a čo zatiaľ nie",
  "Účet slouží k přihlášení a k serverové cestě AI dispečera": "Účet slúži na prihlásenie a na serverovú cestu AI dispečera",
  "Synchronizace mezi zařízeními": "Synchronizácia medzi zariadeniami",
  "volitelně k synchronizaci mezi zařízeními": "voliteľne na synchronizáciu medzi zariadeniami",
  "Bez zapnuté synchronizace zůstávají profily, pokrok i nastavení jen v tomto zařízení": "Bez zapnutej synchronizácie zostávajú profily, pokrok aj nastavenia len v tomto zariadení",
  "Souhlasím jako zákonný zástupce s ukládáním a synchronizací dat dítěte na server": "Súhlasím ako zákonný zástupca s ukladaním a synchronizáciou údajov dieťaťa na server",
  "Sloučit (doporučené) — nic se neztratí": "Zlúčiť (odporúčané) — nič sa nestratí",
  "Použít data ze serveru": "Použiť údaje zo servera",
  "Přepsat server daty z tohoto zařízení": "Prepísať server údajmi z tohto zariadenia",
  "Zapnout synchronizaci": "Zapnúť synchronizáciu",
  "Synchronizace je vypnutá": "Synchronizácia je vypnutá",
  "Synchronizovat teď": "Synchronizovať teraz",
  "Stáhnout export dat (JSON)": "Stiahnuť export údajov (JSON)",
  "Děti jsou profily pod účtem rodiče, žádný dětský login": "Deti sú profily pod účtom rodiča, žiadny detský login",
  "Založit účet": "Založiť účet",
  // Záznamy hovorů pro rodiče (1.18.22).
  "Záznamy hovorů": "Záznamy hovorov",
  "Otázky a odpovědi z hovorů v tomto zařízení — pro nahlášení chyby": "Otázky a odpovede z hovorov v tomto zariadení — na nahlásenie chyby",
  "Otázky a odpovědi z tohoto zařízení": "Otázky a odpovede z tohto zariadenia",
  "Co dispečer a dítě v hovoru řekli — jen v tomto zařízení, pro nahlášení chyby": "Čo dispečer a dieťa v hovore povedali — len v tomto zariadení, na nahlásenie chyby",
  "Obrázky": "Obrázky",
  "Blíž": "Bližšie",
  "Dál": "Ďalej",
  "Celý": "Celý",
  "Další": "Ďalšie",
  "Tahle plocha už tuhle barvu má — vyber jinou barvu nebo jinou plochu": "Táto plocha už túto farbu má — vyber inú farbu alebo inú plochu",
  "Editor omalovánek je na mobilu kompaktní: obrázek nahoře, jedna řada barev a jedna řada nástrojů dole bez posouvání, vlastní barva, uložení a tisk jsou pod tlačítkem Další. Ťuknutí přesně na linku najde nejbližší plochu a koruna stromu u Sama na procházce se vybarví celá jedním ťuknutím": "Editor omaľovánok je na mobile kompaktný: obrázok hore, jeden rad farieb a jeden rad nástrojov dole bez posúvania, vlastná farba, uloženie a tlač sú pod tlačidlom Ďalšie. Ťuknutie presne na linku nájde najbližšiu plochu a koruna stromu pri Samovi na prechádzke sa vyfarbí celá jedným ťuknutím",
  "Záznamy hovorů jsou snadno k nalezení: ve Více hned nahoře pod účtem rodiče a odkaz na ně je i v nastavení AI dispečera": "Záznamy hovorov sú ľahko na nájdenie: vo Viac hneď hore pod účtom rodiča a odkaz na ne je aj v nastavení AI dispečera",
  "Otázky dispečera a odpovědi dítěte z tréninkových i volných hovorů": "Otázky dispečera a odpovede dieťaťa z tréningových aj voľných hovorov",
  "Záznamy jsou jen v tomto zařízení, nikam se samy neposílají a nesynchronizují se mezi zařízeními": "Záznamy sú len v tomto zariadení, nikam sa samy neposielajú a nesynchronizujú sa medzi zariadeniami",
  "Když dispečer řekne něco divného, záznam můžete exportovat a poslat nám ho jako nahlášení chyby": "Keď dispečer povie niečo divné, záznam môžete exportovať a poslať nám ho ako nahlásenie chyby",
  "Zatím tu žádný záznam není": "Zatiaľ tu žiadny záznam nie je",
  "Objeví se po prvním tréninkovém nebo volném hovoru": "Objaví sa po prvom tréningovom alebo voľnom hovore",
  "Exportovat záznam": "Exportovať záznam",
  "Kopírovat text": "Kopírovať text",
  "Zkopírováno": "Skopírované",
  "Smazat záznam": "Zmazať záznam",
  "Smazat všechny záznamy": "Zmazať všetky záznamy",
  "Opravdu smazat všechny záznamy hovorů v tomto zařízení?": "Naozaj zmazať všetky záznamy hovorov v tomto zariadení?",
  "Ano, smazat všechny": "Áno, zmazať všetky",
  "záložní věta": "záložná veta",
  "předpřipravený text": "vopred pripravený text",
  // Poskytovatel a klíč — klíč hned pod výběrem (1.18.22).
  "Vyberte poskytovatele a hned pod ním zadejte jeho klíč": "Vyberte poskytovateľa a hneď pod ním zadajte jeho kľúč",
  "Klíč zůstává jen v tomto zařízení": "Kľúč zostáva len v tomto zariadení",
  "Přehled poskytovatelů a modelů": "Prehľad poskytovateľov a modelov",
  "Srovnání trénování, vhodnosti a limitů zdarma": "Porovnanie trénovania, vhodnosti a limitov zadarmo",
  "Bez tohoto potvrzení se poskytovatel nedá otestovat ani zapnout": "Bez tohto potvrdenia sa poskytovateľ nedá otestovať ani zapnúť",
  "Každý poskytovatel má svůj vlastní klíč (BYOAI)": "Každý poskytovateľ má svoj vlastný kľúč (BYOAI)",
  "jen v tomto zařízení, v úložišti prohlížeče, ne v trezoru": "len v tomto zariadení, v úložisku prehliadača, nie v trezore",
  "Jak získat klíč zdarma": "Ako získať kľúč zadarmo",
  "Otestovat připojení": "Otestovať pripojenie",
  "Smazat klíč": "Zmazať kľúč",
  // Poskytovatel a klíč — kompaktní stránka (1.18.23).
  "Poskytovatel zatím není vybraný — vyberte ho níže": "Poskytovateľ zatiaľ nie je vybraný — vyberte ho nižšie",
  "Vybraný poskytovatel": "Vybraný poskytovateľ",
  "klíč není potřeba": "kľúč nie je potrebný",
  "endpoint je vyplněný, klíč může být prázdný": "endpoint je vyplnený, kľúč môže byť prázdny",
  "doplňte adresu endpointu a model": "doplňte adresu endpointu a model",
  "klíč zatím chybí": "kľúč zatiaľ chýba",
  "klíč je vyplněný, uloží se tlačítkem Uložit": "kľúč je vyplnený, uloží sa tlačidlom Uložiť",
  "klíč je uložený v zařízení": "kľúč je uložený v zariadení",
  "změna se uloží tlačítkem Uložit": "zmena sa uloží tlačidlom Uložiť",
  "Vyberte poskytovatele": "Vyberte poskytovateľa",
  "Výchozí zdarma (netrénují)": "Predvolení zadarmo (netrénujú)",
  "Volitelné — zapínáte sami": "Voliteľní — zapínate sami",
  "klíč uložený": "kľúč uložený",
  "endpoint uložený": "endpoint uložený",
  "Fajfka označuje vybraného poskytovatele": "Fajfka označuje vybraného poskytovateľa",
  "u ostatních znamená jen uložený klíč, ne aktivní volbu": "pri ostatných znamená len uložený kľúč, nie aktívnu voľbu",
  "Detaily, limity a přehled poskytovatelů": "Detaily, limity a prehľad poskytovateľov",
  "Pozor: vlastní AI klíč je uložený v tomto zařízení, ne v trezoru. Doporučujeme serverovou cestu, nebo klíč jen pro tuhle aplikaci s limitem útraty": "Pozor: vlastný AI kľúč je uložený v tomto zariadení, nie v trezore. Odporúčame serverovú cestu, alebo kľúč len pre túto aplikáciu s limitom útraty",
  "Stránka Poskytovatel a klíč je kompaktní: nahoře stav vybraného poskytovatele jednou větou, výběr jako rozbalovací seznam, klíč a test hned pod ním a detaily, limity i srovnávací tabulka pod rozbalením. Fajfku má jen vybraný poskytovatel, uložený klíč u ostatních je popsaný textem": "Stránka Poskytovateľ a kľúč je kompaktná: hore stav vybraného poskytovateľa jednou vetou, výber ako rozbaľovací zoznam, kľúč a test hneď pod ním a detaily, limity aj porovnávacia tabuľka pod rozbalením. Fajfku má len vybraný poskytovateľ, uložený kľúč pri ostatných je popísaný textom",
  // Anonymní součty všem, unikátní jen se souhlasem (1.18.21).
  "Unikátní připojení (otisk IP)": "Unikátne pripojenia (odtlačok IP)",
  "Souhrnné anonymní statistiky běží všem bez souhlasu": "Súhrnné anonymné štatistiky bežia všetkým bez súhlasu",
  "Tyto souhrnné anonymní počty se počítají u všech bez souhlasu, bez cookies a bez ukládání IP adresy": "Tieto súhrnné anonymné počty sa počítajú u všetkých bez súhlasu, bez cookies a bez ukladania IP adresy",
  "odmítnutí zastaví jen otisk IP, anonymní součty běží dál": "odmietnutie zastaví len odtlačok IP, anonymné súčty bežia ďalej",
  "Odmítnutí zastaví jen otisk, anonymní součty běží dál": "Odmietnutie zastaví len odtlačok, anonymné súčty bežia ďalej",
  "anonymní součty běží dál, ale otisk IP se nepočítá": "anonymné súčty bežia ďalej, ale odtlačok IP sa nepočíta",
  "se počítají u všech bez souhlasu, bez cookies a bez ukládání IP adresy": "sa počítajú u všetkých bez súhlasu, bez cookies a bez ukladania IP adresy",
  "Právní revize tohoto zpracování stále čeká": "Právna revízia tohto spracovania stále čaká",
  // P2 UX balík 1.18.21: nová sekce Více, Domov, omalovánky, OLED.
  "Dítě a trénink": "Dieťa a tréning",
  "Pomoc a informace": "Pomoc a informácie",
  "Komunita": "Komunita",
  "Profily dětí": "Profily detí",
  "Přehled pokroku": "Prehľad pokroku",
  "Vzhled a barvy": "Vzhľad a farby",
  "Zvuk a hlas": "Zvuk a hlas",
  "Adresa a krizová karta": "Adresa a krízová karta",
  "PIN rodiče": "PIN rodiča",
  "O aplikaci": "O aplikácii",
  "Úvodní stránka": "Úvodná stránka",
  "Hledat v nastavení": "Hľadať v nastaveniach",
  "Hledat ve Více a nastavení": "Hľadať vo Viac a nastaveniach",
  "za PINem": "za PIN-om",
  "Výuka — za PINem": "Výuka — za PIN-om",
  "Volání a AI — za PINem": "Volanie a AI — za PIN-om",
  "Dítě a rodina — za PINem": "Dieťa a rodina — za PIN-om",
  "Data a soukromí — za PINem": "Dáta a súkromie — za PIN-om",
  "Zámek na citlivé věci pro rodiče — změnit PIN": "Zámok na citlivé veci pre rodičov — zmeniť PIN",
  "Zrušit hledání": "Zrušiť hľadanie",
  "Přihlášený": "Prihlásený",
  "Nepřihlášený": "Neprihlásený",
  "Trénink funguje i bez účtu": "Tréning funguje aj bez účtu",
  "Zapnuto": "Zapnuté",
  "Vypnuto": "Vypnuté",
  "Pro dítě": "Pre dieťa",
  "Pro rodiče": "Pre rodičov",
  "pokračování učení, bezpečí a pomoc, naučné moduly a světy, moje věci a režim podle potřeb": "pokračovanie učenia, bezpečie a pomoc, náučné moduly a svety, moje veci a režim podľa potrieb",
  "Automatický tematický vzhled": "Automatický tematický vzhľad",
  "Vzhled se jemně přizpůsobí tomu, co se právě učíte, a režimu profilu. Vypnutím zůstane přesně vaše zvolené barevné provedení. Vlastní barvy mají vždy přednost a nic nebliká.": "Vzhľad sa jemne prispôsobí tomu, čo sa práve učíte, a režimu profilu. Vypnutím zostane presne vaše zvolené farebné prevedenie. Vlastné farby majú vždy prednosť a nič nebliká.",
  "Tematické vzhledy podle učení: barvy se jemně přizpůsobí aktivnímu světu nebo modulu a režimu předškolní, školní, jednoduchý, dospělý či senior. Automatiku lze v nastavení Vzhled vypnout a zvolit vlastní provedení; vlastní barvy i černá OLED mají přednost a nic nebliká": "Tematické vzhľady podľa učenia: farby sa jemne prispôsobia aktívnemu svetu alebo modulu a režimu predškolský, školský, jednoduchý, dospelý či senior. Automatiku možno v nastavení Vzhľad vypnúť a zvoliť vlastné prevedenie; vlastné farby aj čierna OLED majú prednosť a nič nebliká",
  "Pokračovat v učení": "Pokračovať v učení",
  "Bezpečí a pomoc": "Bezpečie a pomoc",
  "Naučné moduly a světy": "Náučné moduly a svety",
  // Kompaktní Domov (mřížka dlaždic, krátké hero).
  "Učíme se bezpečí a nové věci. Krok za krokem.": "Učíme sa bezpečie a nové veci. Krok za krokom.",
  "Učíme se společně s dospělým. Krok za krokem.": "Učíme sa spoločne s dospelým. Krok za krokom.",
  "Bezpečí a nové věci vlastním tempem.": "Bezpečie a nové veci vlastným tempem.",
  "Všechny světy a témata": "Všetky svety a témy",
  "Příběhy a moje věci": "Príbehy a moje veci",
  "Společně s dospělým, bez AI a bez skutečného volání": "Spoločne s dospelým, bez AI a bez skutočného volania",
  "Všechny naučné moduly": "Všetky náučné moduly",
  "Co řeknu dispečerovi, bezpečí doma, pocity, čísla, příroda a můj den — bez horní věkové hranice, čeká na odbornou revizi": "Čo poviem dispečerovi, bezpečie doma, pocity, čísla, príroda a môj deň — bez hornej vekovej hranice, čaká na odbornú revíziu",
  "Co řeknu dispečerovi, domov, pocity, čísla, příroda a můj den": "Čo poviem dispečerovi, domov, pocity, čísla, príroda a môj deň",
  "Moje věci": "Moje veci",
  "Pokrok a hvězdičky": "Pokrok a hviezdičky",
  "Pokrok": "Pokrok",
  "Vítejte.": "Vitajte.",
  "Volný AI hovor a skutečné volání jsou v předškolním režimu vypnuté — společně s dospělým.": "Voľný AI hovor a skutočné volanie sú v predškolskom režime vypnuté — spoločne s dospelým.",
  "Co už umím a co si můžu klidně zopakovat": "Čo už viem a čo si môžem pokojne zopakovať",
  "Hvězdičky a klidné opakování": "Hviezdičky a pokojné opakovanie",
  "Režim a podpora": "Režim a podpora",
  "Režim podle potřeb": "Režim podľa potrieb",
  "Připravujeme": "Pripravujeme",
  "Učíme se bezpečí, samostatnost a nové věci. V klidu a krok za krokem.": "Učíme sa bezpečie, samostatnosť a nové veci. V pokoji a krok za krokom.",
  "Učíme se společně s dospělým. V klidu a krok za krokem.": "Učíme sa spoločne s dospelým. V pokoji a krok za krokom.",
  "Bezpečí, samostatnost a nové věci vlastním tempem. Bez horní věkové hranice.": "Bezpečie, samostatnosť a nové veci vlastným tempom. Bez hornej vekovej hranice.",
  "společně s dospělým, bez AI a bez skutečného volání": "spoločne s dospelým, bez AI a bez skutočného volania",
  "E-mail, passkey nebo Google — učení jde i bez účtu": "E-mail, passkey alebo Google — učenie ide aj bez účtu",
  "Domov je překopaný na širokou naučnou aplikaci bez horní věkové hranice: nahoře je pokračování učení podle režimu profilu, pak bezpečí a pomoc, naučné moduly a osm vzdělávacích světů, moje věci a režim podle potřeb. Vzhled navazuje na původního Sama, karty a spodní navigaci": "Domov je prekopaný na širokú náučnú aplikáciu bez hornej vekovej hranice: hore je pokračovanie učenia podľa režimu profilu, potom bezpečie a pomoc, náučné moduly a osem vzdelávacích svetov, moje veci a režim podľa potrieb. Vzhľad nadväzuje na pôvodného Sama, karty a spodnú navigáciu",
  "Trénink tísňových hovorů": "Tréning tiesňových hovorov",
  "Vyber, co se stalo, a trénuj krok za krokem": "Vyber, čo sa stalo, a trénuj krok za krokom",
  "Trénuj krok za krokem": "Trénuj krok za krokom",
  "Omalovánky": "Omaľovánky",
  "Vybarvi si Sama, hasiče, sanitku a další obrázky": "Vyfarbi si Sama, hasičov, sanitku a ďalšie obrázky",
  "Více pro rodiče": "Viac pre rodičov",
  "Nastavení, profily, pokrok a nápověda — za PINem": "Nastavenia, profily, pokrok a nápoveda — za PIN-om",
  "Domov": "Domov",
  // Noční audit 16. 12. 2026: dolní menu a hlavní navigace SK.
  // „Více" dosud překládal jen slovník slov (více → viac); fráze
  // popisku dolního menu a nadpisu sekce to teď drží výslovně.
  "Více": "Viac",
  "Hlavní menu": "Hlavné menu",
  "sekce Více": "sekcia Viac",
  "v sekci Více": "v sekcii Viac",
  "do sekce Více": "do sekcie Viac",
  "ze sekce Více": "zo sekcie Viac",
  // Titulky obrazovek (SCREEN_TITLES v App.tsx) — dřív hybridy
  // („Instalace aplikácia", „Hlavný menu", „Stáhnout aplikáciu"…).
  "Instalace aplikace": "Inštalácia aplikácie",
  "Vybarvování": "Vyfarbovanie",
  "Úprava vlastní situace": "Úprava vlastnej situácie",
  "Výsledek tréninku": "Výsledok tréningu",
  "Stáhnout aplikaci": "Stiahnuť aplikáciu",
  "Statistiky": "Štatistiky",
  "Sociální příběh": "Sociálny príbeh",
  // Tyhle popisky byly jen ve WORDS_SK s velkým písmenem, kam
  // hledání malých písmen nikdy nedosáhlo — patří do frází.
  "Učení": "Učenie",
  "Učení a zábava": "Učenie a zábava",
  "Další učení, písničky, nápověda a nastavení": "Ďalšie učenie, pesničky, pomoc a nastavenia",
  "Další učení, nápověda a nastavení": "Ďalšie učenie, pomoc a nastavenia",
  "Kategorie omalovánek": "Kategórie omaľovánok",
  "Bezpečí doma": "Bezpečie doma",
  "Bezpečí venku": "Bezpečie vonku",
  "Zvířata": "Zvieratá",
  "Vánoce": "Vianoce",
  "Zdravotníci": "Zdravotníci",
  "Výplň": "Výplň",
  "Guma": "Guma",
  "Vpřed ↪": "Vpred ↪",
  "Jiný obrázek": "Iný obrázok",
  "Uložit jako obrázek": "Uložiť ako obrázok",
  // Omalovánky 1.18.22: linkové obrázky a celostránkový editor.
  "Nové omalovánky: 39 pořádných linkových obrázků (Sam, hasiči, zdravotníci, policie, bezpečí doma i venku, zvířata, Vánoce) místo jednoduchých geometrických tvarů a celostránkový editor přizpůsobený zařízení — na mobilu na výšku je paleta dole, na šířku, tabletu a počítači vedle obrázku. Vybarvuje se ťuknutím do plochy, nechybí guma, zpět a vpřed, vlastní barva, přiblížení s posunem, uložení obrázku a tisk prázdné i vybarvené omalovánky; rozdělaná se ukládá do zařízení": "Nové omaľovánky: 39 poriadnych linkových obrázkov (Sam, hasiči, zdravotníci, polícia, bezpečie doma aj vonku, zvieratá, Vianoce) namiesto jednoduchých geometrických tvarov a celostránkový editor prispôsobený zariadeniu — na mobile na výšku je paleta dole, na šírku, tablete a počítači vedľa obrázka. Vyfarbuje sa ťuknutím do plochy, nechýba guma, späť a vpred, vlastná farba, priblíženie s posunom, uloženie obrázka a tlač prázdnej aj vyfarbenej omaľovánky; rozrobená sa ukladá do zariadenia",
  "Vlastní barva": "Vlastná farba",
  "Rozdělaná": "Rozrobená",
  "Přiblížit +": "Priblížiť +",
  "Oddálit −": "Oddialiť −",
  "Celý obrázek": "Celý obrázok",
  "Vytisknout vybarvenou": "Vytlačiť vyfarbenú",
  "Vytisknout prázdnou": "Vytlačiť prázdnu",
  "Opravdu smazat vše?": "Naozaj zmazať všetko?",
  "Ne, nechat": "Nie, nechať",
  "Smazat vše": "Zmazať všetko",
  "Vybraná barva:": "Vybraná farba:",
  "Ťukni na barvu a pak do plochy obrázku. Při přiblížení obrázek posuneš tažením.": "Ťukni na farbu a potom do plochy obrázka. Pri priblížení obrázok posunieš ťahaním.",
  "Ťukni na barvu a pak do plochy obrázku. Klávesnicí: šipky pohybují kurzorem, Enter vybarví. Při přiblížení obrázek posuneš tažením.": "Ťukni na farbu a potom do plochy obrázka. Klávesnicou: šípky pohybujú kurzorom, Enter vyfarbí. Pri priblížení obrázok posunieš ťahaním.",
  "Rozdělaná omalovánka se ukládá do tohoto zařízení — příště ji najdeš vybarvenou.": "Rozrobená omaľovánka sa ukladá do tohto zariadenia — nabudúce ju nájdeš vyfarbenú.",
  "Tohle je černá linka — ťukni do plochy uvnitř obrázku.": "Toto je čierna linka — ťukni do plochy vnútri obrázka.",
  "Plocha je vygumovaná.": "Plocha je vygumovaná.",
  "Vráceno zpět.": "Vrátené späť.",
  "Znovu provedeno.": "Znova vykonané.",
  "Obrázek je uložený jako PNG. Rozdělaná omalovánka se ukládá i do tohoto zařízení.": "Obrázok je uložený ako PNG. Rozrobená omaľovánka sa ukladá aj do tohto zariadenia.",
  "Obrázek se nepodařilo načíst. Zkus jiný obrázek, nebo se vrať později.": "Obrázok sa nepodarilo načítať. Skús iný obrázok, alebo sa vráť neskôr.",
  "Žlutá": "Žltá",
  "Světle zelená": "Svetlozelená",
  "Světle modrá": "Svetlomodrá",
  "Růžová": "Ružová",
  "Hnědá": "Hnedá",
  "Černá": "Čierna",
  "Bílá": "Biela",
  "Policie": "Polícia",
  "Černá OLED": "Čierna OLED",
  "Černá OLED modrá": "Čierna OLED modrá",
  "Černá OLED fialová": "Čierna OLED fialová",
  // Doložené chyby z auditu 1.18.17 (VIEW-117 až 120, PARITA-009,
  // APP-139): české zbytky a špatné tvary na domově, v seznamu
  // scénářů, na číselníku, v hovoru a v nastavení jazyka.
  // Není to odborný překlad celé aplikace — jen oprava doložených
  // chyb; revize rodilým mluvčím dál chybí.
  "Ahoj! Já jsem Sam.": "Ahoj! Ja som Sam.",
  "V klidu a krok za krokem.": "V pokoji a krok za krokom.",
  "Účet rodiče — přihlášení a registrace": "Účet rodiča — prihlásenie a registrácia",
  "Účet rodiče": "Účet rodiča",
  "Krok 1 ze 2: Zadej nový PIN": "Krok 1 z 2: Zadaj nový PIN",
  "Krok 2 ze 2: Zadej PIN znovu pro potvrzení": "Krok 2 z 2: Zadaj PIN znova na potvrdenie",
  "Teď zadej stejný PIN ještě jednou pro potvrzení.": "Teraz zadaj rovnaký PIN ešte raz na potvrdenie.",
  "PINy se neshodují. Zkus to znovu, v klidu.": "PINy sa nezhodujú. Skús to znova, v pokoji.",
  "Nový PIN znovu pro potvrzení": "Nový PIN znova na potvrdenie",
  "Tohle je jen cvičení. Skutečná pomoc se volá na 112.":
    "Toto je len cvičenie. Skutočná pomoc sa volá na 112.",
  "Jazyk celé aplikace": "Jazyk celej aplikácie",
  "jsou v obou jazycích stejná": "sú v oboch jazykoch rovnaké",
  "Zkusíme si zavolat pomoc?": "Skúsime si zavolať pomoc?",
  "Ahoj, jsem Sam. Co se stalo? Zkusíme si zavolat pomoc?":
    "Ahoj, som Sam. Čo sa stalo? Skúsime si zavolať pomoc?",
  "Ztratil jsem se a nemůžu najít nikoho známého.":
    "Stratil som sa a nemôžem nájsť nikoho známeho.",
  "Srazilo se auto s kolem a cyklista leží na silnici.":
    "Zrazilo sa auto s bicyklom a cyklista leží na ceste.",
  "Srazilo se auto s kolem, cyklista leží na silnici.":
    "Zrazilo sa auto s bicyklom, cyklista leží na ceste.",
  "auto s kolem": "auto s bicyklom",
  "Nejdřív jdi ven a zavři za sebou dveře. Nikdy se nevracej dovnitř pro věci.":
    "Najprv choď von a zatvor za sebou dvere. Nikdy sa nevracaj dovnútra po veci.",
  "Požár nebo zápach plynu — jdi ven z budovy a volej až zvenku. Nikdy nejezdi výtahem a nevracej se pro věci.":
    "Požiar alebo zápach plynu — choď von z budovy a volaj až zvonku. Nikdy nejazdi výťahom a nevracaj sa po veci.",
  "Bouřka — zůstaň uvnitř, zavři okna a drž se dál od oken, zásuvek a vody.":
    "Búrka — zostaň vnútri, zatvor okná a drž sa ďalej od okien, zásuviek a vody.",
  "Povodeň — jdi nahoru a pryč od vody. Nechoď do zaplavených míst ani do sklepa.":
    "Povodeň — choď hore a preč od vody. Nechoď do zaplavených miest ani do pivnice.",
  "V téhle situaci volej": "V tejto situácii volaj",
  "Po vytočení uslyšíš pípnutí a pak se ozve dispečer. Nezavěšuj, dokud ti to neřekne. Tohle je jen trénink, nic se doopravdy nevolá.":
    "Po vytočení počuješ pípnutie a potom sa ozve dispečer. Nezavesuj, kým ti to nepovie. Toto je len tréning, nič sa naozaj nevolá.",
  "Chci si jen hrát.": "Chcem sa len hrať.",
  "Nastavení, přehledy a všechno ostatní na jednom místě.":
    "Nastavenia, prehľady a všetko ostatné na jednom mieste.",
  "Pro rodiče — přehled pokroku": "Pre rodičov — prehľad pokroku",
  "Vytvořit situaci na míru svému dítěti": "Vytvoriť situáciu na mieru svojmu dieťaťu",
  // Účet/admin (UCET-018/019/025/026/027/028).
  "Připojení ChatGPT účtu zatím není dostupné.": "Pripojenie ChatGPT účtu zatiaľ nie je dostupné.",
  "OpenAI zatím nezpřístupnilo Sign in with ChatGPT pro naši aplikaci. Žádost o přístup jsme odeslali 12. 12. 2026; OpenAI plánuje rozšíření přístupu na začátek 4. čtvrtletí. Dokud přístup neschválí, tlačítko zůstává vypnuté a přihlášení k ChatGPT se neotevře.":
    "OpenAI zatiaľ nesprístupnilo Sign in with ChatGPT pre našu aplikáciu. Žiadosť o prístup sme odoslali 12. 12. 2026; OpenAI plánuje rozšírenie prístupu na začiatok 4. štvrťroka. Kým prístup neschváli, tlačidlo zostáva vypnuté a prihlásenie k ChatGPT sa neotvorí.",
  "AI dispečer mezitím funguje přes jiného poskytovatele — vyberete ho v nastavení AI dispečera.":
    "AI dispečer medzitým funguje cez iného poskytovateľa — vyberiete ho v nastavení AI dispečera.",
  "Připojení zatím není dostupné — vysvětlení uvnitř": "Pripojenie zatiaľ nie je dostupné — vysvetlenie vnútri",
  "Nejste přihlášeni.": "Nie ste prihlásení.",
  "je v tomto zařízení známý — přihlaste se níže.": "je v tomto zariadení známy — prihláste sa nižšie.",
  "je v tomto zařízení známý — přihlaste se na stránce Účet rodiče.": "je v tomto zariadení známy — prihláste sa na stránke Účet rodiča.",
  "Aplikace funguje plně i bez účtu, jen lokálně. Účet si můžete založit, nebo se přihlásit, pokud už ho máte.":
    "Aplikácia funguje plne aj bez účtu, len lokálne. Účet si môžete založiť, alebo sa prihlásiť, ak ho už máte.",
  "Aplikace funguje plně i bez účtu, jen lokálně. Účet si můžete založit, nebo se přihlásit, pokud už ho máte — na stránce Účet rodiče.":
    "Aplikácia funguje plne aj bez účtu, len lokálne. Účet si môžete založiť, alebo sa prihlásiť, ak ho už máte — na stránke Účet rodiča.",
  "Přihlášeno jako": "Prihlásené ako",
  "(administrátor)": "(administrátor)",
  "E-mail zatím není ověřený — ověřte ho odkazem z e-mailu.": "E-mail zatiaľ nie je overený — overte ho odkazom z e-mailu.",
  "E-mail zatím není ověřený — ověřte ho odkazem z e-mailu na stránce Účet rodiče.":
    "E-mail zatiaľ nie je overený — overte ho odkazom z e-mailu na stránke Účet rodiča.",
  "E-mail je ověřený ✓": "E-mail je overený ✓",
  "Stav ověření e-mailu se zatím nepodařilo zjistit.": "Stav overenia e-mailu sa zatiaľ nepodarilo zistiť.",
  "Registrace": "Registrácia",
  "Založení účtu": "Založenie účtu",
  "Přihlášení k účtu": "Prihlásenie k účtu",
  "Souhlasím s podmínkami užití": "Súhlasím s podmienkami používania",
  "Jsem dospělý rodič nebo zákonný zástupce a souhlasy za dítě uděluji já": "Som dospelý rodič alebo zákonný zástupca a súhlasy za dieťa udeľujem ja",
  "Přečíst podmínky užití →": "Prečítať podmienky používania →",
  "Bez souhlasu účet založit nejde.": "Bez súhlasu účet založiť nejde.",
  "Účet jde založit, jen když souhlasíte s podmínkami užití.": "Účet sa dá založiť, len keď súhlasíte s podmienkami používania.",
  "Založit účet přes Google": "Založiť účet cez Google",
  "Přihlášení přes Google funguje pro účet, který už existuje. Nový účet přes Google založíte v Registraci po souhlasu s podmínkami.":
    "Prihlásenie cez Google funguje pre účet, ktorý už existuje. Nový účet cez Google založíte v Registrácii po súhlase s podmienkami.",
  "Se souhlasem ke zveřejnění — po schválení se může ukázat veřejně.":
    "So súhlasom so zverejnením — po schválení sa môže ukázať verejne.",
  "Soukromý podnět — bez souhlasu se zveřejněním, veřejně se neukáže ani po schválení.":
    "Súkromný podnet — bez súhlasu so zverejnením, verejne sa neukáže ani po schválení.",
  "Server teď neodpovídá — zkontrolujte připojení a zkuste to znovu. Trénink funguje i bez účtu.":
    "Server teraz neodpovedá — skontrolujte pripojenie a skúste to znova. Tréning funguje aj bez účtu.",
  // Reset hesla e-mailem (1.18.16).
  "Nastavení nového hesla": "Nastavenie nového hesla",
  "Přišli jste z odkazu v e-mailu. Zadejte nové heslo k účtu rodiče (aspoň 8 znaků), dvakrát stejně.":
    "Prišli ste z odkazu v e-maile. Zadajte nové heslo k účtu rodiča (aspoň 8 znakov), dvakrát rovnako.",
  "Nové heslo (min. 8 znaků)": "Nové heslo (min. 8 znakov)",
  "Nové heslo znovu": "Nové heslo znova",
  "Nové heslo": "Nové heslo",
  "Nastavit nové heslo": "Nastaviť nové heslo",
  "Heslo je změněné. Teď se můžete přihlásit novým heslem.":
    "Heslo je zmenené. Teraz sa môžete prihlásiť novým heslom.",
  "Nové heslo musí mít aspoň 8 znaků.": "Nové heslo musí mať aspoň 8 znakov.",
  "Hesla se neshodují — zkuste to prosím znovu.": "Heslá sa nezhodujú — skúste to prosím znova.",
  "Reset hesla e-mailem funguje, jen když je na serveru nastavené odesílání e-mailů — aplikace po požadavku řekne, jestli odkaz odešel":
    "Reset hesla e-mailom funguje, len keď je na serveri nastavené odosielanie e-mailov — aplikácia po požiadavke povie, či odkaz odišiel",
  "Unikátních připojení dnes:": "Unikátnych pripojení dnes:",
  "Unikátní připojení za posledních 7 dnů": "Unikátne pripojenia za posledných 7 dní",
  "unikátních připojení": "unikátnych pripojení",
  // Ověření e-mailu (1.18.17) a soukromý podnět (P1-5).
  "Ověření e-mailu": "Overenie e-mailu",
  "Přišli jste z ověřovacího odkazu v e-mailu. Ověření právě dokončujeme…":
    "Prišli ste z overovacieho odkazu v e-maile. Overenie práve dokončujeme…",
  "Ověřuji e-mail…": "Overujem e-mail…",
  "Zkusit ověření znovu": "Skúsiť overenie znova",
  "E-mail je ověřený. Děkujeme. Z bezpečnostních důvodů jsme vás odhlásili — přihlaste se prosím znovu e-mailem a heslem níže.":
    "E-mail je overený. Ďakujeme. Z bezpečnostných dôvodov sme vás odhlásili — prihláste sa prosím znova e-mailom a heslom nižšie.",
  "Když odkaz nefunguje (například vypršel), vyplňte níže e-mail účtu a nechte si poslat nový ověřovací odkaz.":
    "Keď odkaz nefunguje (napríklad vypršal), vyplňte nižšie e-mail účtu a nechajte si poslať nový overovací odkaz.",
  "Ověření e-mailu se nezdařilo.": "Overenie e-mailu sa nepodarilo.",
  "E-mail zatím není ověřený.": "E-mail zatiaľ nie je overený.",
  "Poslat ověřovací e-mail znovu": "Poslať overovací e-mail znova",
  "E-mail tohoto účtu je ověřený ✓": "E-mail tohto účtu je overený ✓",
  "Účet založený a přihlášený. E-mail je ověřený.":
    "Účet založený a prihlásený. E-mail je overený.",
  "Účet založený a přihlášený.": "Účet založený a prihlásený.",
  // Kontrola e-mailu při registraci (15. 12. 2026).
  "Doména tohoto e-mailu nepřijímá poštu. Zkontrolujte prosím adresu, ověřovací odkaz by nedorazil.":
    "Doména tohto e-mailu neprijíma poštu. Skontrolujte prosím adresu, overovací odkaz by nedorazil.",
  "Existenci schránky ověří až odkaz, který po registraci pošleme na tento e-mail.":
    "Existenciu schránky overí až odkaz, ktorý po registrácii pošleme na tento e-mail.",
  "Nemysleli jste": "Nemysleli ste",
  "Opravit na": "Opraviť na",
  // Našeptávač adresy (15. 12. 2026).
  "Zapnout našeptávač adresy": "Zapnúť našepkávač adresy",
  "Jen po zapnutí se rozepsaný text adresy posílá přes náš server službě Geoapify, která vrátí návrhy. Bez zapnutí se nic neposílá a adresu napíšete ručně jako dosud.":
    "Len po zapnutí sa rozpísaný text adresy posiela cez náš server službe Geoapify, ktorá vráti návrhy. Bez zapnutia sa nič neposiela a adresu napíšete ručne ako doteraz.",
  "Hledat adresu": "Hľadať adresu",
  "Návrhy adres": "Návrhy adries",
  "Vybranou adresu vždy zkontrolujte, číslo domu nemusí sedět.":
    "Vybranú adresu vždy skontrolujte, číslo domu nemusí sedieť.",
  "Přihlášeno. E-mail zatím není ověřený — ověřte ho odkazem z e-mailu, nebo si ho nechte poslat znovu tlačítkem výše.":
    "Prihlásené. E-mail zatiaľ nie je overený — overte ho odkazom z e-mailu, alebo si ho nechajte poslať znova tlačidlom vyššie.",
  "Děkujeme! Podnět jsme přijali jako soukromý — bez souhlasu se zveřejněním se veřejně neukáže.":
    "Ďakujeme! Podnet sme prijali ako súkromný — bez súhlasu so zverejnením sa verejne neukáže.",
  "Děkujeme! Podnět jsme přijali se souhlasem se zveřejněním — veřejně se může ukázat až po schválení.":
    "Ďakujeme! Podnet sme prijali so súhlasom so zverejnením — verejne sa môže ukázať až po schválení.",
  "Účet je vedený jako neověřený, dokud nekliknete na ověřovací odkaz v e-mailu.":
    "Účet je vedený ako neoverený, kým nekliknete na overovací odkaz v e-maile.",
  "Ověřovací e-mail chodí, jen když je na serveru nastavené odesílání e-mailů — když odkaz nepřijde, zkuste ho poslat znovu a aplikace vám poctivě řekne, jestli se odeslání povedlo.":
    "Overovací e-mail chodí, len keď je na serveri nastavené odosielanie e-mailov — keď odkaz nepríde, skúste ho poslať znova a aplikácia vám poctivo povie, či sa odoslanie podarilo.",
  "Účet založený a přihlášený. Ještě ověřte e-mail: ověřovací odkaz přijde e-mailem, pokud je na serveru nastavené odesílání e-mailů. Když odkaz nepřijde, použijte tlačítko „Poslat ověřovací e-mail znovu“ výše.":
    "Účet založený a prihlásený. Ešte overte e-mail: overovací odkaz príde e-mailom, ak je na serveri nastavené odosielanie e-mailov. Keď odkaz nepríde, použite tlačidlo „Poslať overovací e-mail znova“ vyššie.",
  "Když odkaz nefunguje, nechte si poslat nový tlačítkem":
    "Keď odkaz nefunguje, nechajte si poslať nový tlačidlom",
  // APK nedostupná (1.18.17, P0 auditu 1.18.16).
  "Aplikace pro Android (APK) zatím není ke stažení":
    "Aplikácia pre Android (APK) zatiaľ nie je na stiahnutie",
  "Poslední vydaná APK 1.18.7 má známé vážné vady, proto jsme ji stáhli z webu a ke stažení ji nenabízíme.":
    "Posledné vydané APK 1.18.7 má známe vážne vady, preto sme ho stiahli z webu a na stiahnutie ho neponúkame.",
  "Webová verze a PWA fungují a vyvíjejí se dál — na Androidu je můžete používat přes prohlížeč.":
    "Webová verzia a PWA fungujú a vyvíjajú sa ďalej — na Androide ich môžete používať cez prehliadač.",
  "Jaké vady APK 1.18.7 má": "Aké vady má APK 1.18.7",
  "Ve slovenštině se aplikace může zaseknout a přestat reagovat.":
    "V slovenčine sa aplikácia môže zaseknúť a prestať reagovať.",
  "AI dispečer v ní může spadnout, takže hovor s dispečerem nemusí fungovat.":
    "AI dispečer v nej môže spadnúť, takže hovor s dispečerom nemusí fungovať.",
  "Může si držet zastaralý uložený AI model, který už nemusí fungovat.":
    "Môže si držať zastaraný uložený AI model, ktorý už nemusí fungovať.",
  "Vývoj Android aplikace je dočasně pozastavený a opravená APK zatím neexistuje. O obnovení vývoje APK budeme informovat tady.":
    "Vývoj Android aplikácie je dočasne pozastavený a opravené APK zatiaľ neexistuje. O obnovení vývoja APK budeme informovať tu.",
  "Co používat místo APK": "Čo používať namiesto APK",
  "Trénujte přímo na webu v prohlížeči, nebo si aplikaci nainstalujte jako PWA — vlastní ikona na ploše, funguje i offline a otevře se jako běžná aplikace.":
    "Trénujte priamo na webe v prehliadači, alebo si aplikáciu nainštalujte ako PWA — vlastná ikona na ploche, funguje aj offline a otvorí sa ako bežná aplikácia.",
  "Pokud máte APK 1.18.7 z dřívějška nainstalovanou, doporučujeme místo ní používat webovou verzi nebo PWA.":
    "Ak máte APK 1.18.7 z minulosti nainštalované, odporúčame namiesto neho používať webovú verziu alebo PWA.",
  "Vývoj Android aplikace (APK) je dočasně pozastavený a poslední APK 1.18.7 jsme kvůli známým vážným vadám stáhli — ke stažení zatím není.":
    "Vývoj Android aplikácie (APK) je dočasne pozastavený a posledné APK 1.18.7 sme kvôli známym vážnym vadám stiahli — na stiahnutie zatiaľ nie je.",
  "Tři cesty, jak trénovat": "Tri cesty, ako trénovať",
  "Na ní si vyberete jednu ze dvou cest:": "Na nej si vyberiete jednu z dvoch ciest:",
  "Aplikace pro Android (APK) zatím není ke stažení — poslední verze 1.18.7 má známé vážné vady, proto jsme ji stáhli. Na Androidu používejte webovou verzi nebo PWA.":
    "Aplikácia pre Android (APK) zatiaľ nie je na stiahnutie — posledná verzia 1.18.7 má známe vážne vady, preto sme ju stiahli. Na Androide používajte webovú verziu alebo PWA.",
  // Cesta pokroku oprava 1.18.23 changelog.
  "Cesta pokroku v Profilech je opravená: celá se vejde do karty i při větší velikosti prvků a zoomu, Sam je malý a průhledný bez bílého obdélníku a zastávky sedí na kamenech denní cesty i hvězdách noční cesty":
    "Cesta pokroku v Profiloch je opravená: celá sa zmestí do karty aj pri väčšej veľkosti prvkov a zoome, Sam je malý a priehľadný bez bieleho obdĺžnika a zastávky sedia na kameňoch dennej cesty aj hviezdach nočnej cesty",
  // Cesta pokroku 1.18.22 changelog.
  "Nová Cesta pokroku v Profilech dětí: místo šedých koleček ilustrovaná pěšinka se Samem, hasičskou stanicí, nemocnicí a policejní stanicí. Zastávky se rozsvěcují hvězdičkou podle zvládnutých situací, další zastávka je zvýrazněná a Sam se posouvá po cestě. Světlý vzhled má denní obrázek, tmavý a OLED noční s majákem":
    "Nová Cesta pokroku v Profiloch detí: namiesto sivých koliesok ilustrovaná cestička so Samom, hasičskou stanicou, nemocnicou a policajnou stanicou. Zastávky sa rozsvecujú hviezdičkou podľa zvládnutých situácií, ďalšia zastávka je zvýraznená a Sam sa posúva po ceste. Svetlý vzhľad má denný obrázok, tmavý a OLED nočný s majákom",
  // Barevná provedení 1.18.21 + changelog.
  "Barevné provedení": "Farebné prevedenie",
  "Každé provedení má světlou i tmavou variantu — přepínač motivu i velikost prvků fungují s každým z nich. Změna se hned ukáže i uloží do zařízení.":
    "Každé prevedenie má svetlú aj tmavú variantu — prepínač motívu aj veľkosť prvkov fungujú s každým z nich. Zmena sa hneď ukáže aj uloží do zariadenia.",
  "Přepnutí motivu vrátí vestavěné barvy zvoleného režimu, barevné provedení zůstává.":
    "Prepnutie motívu vráti vstavané farby zvoleného režimu, farebné prevedenie zostáva.",
  "V nastavení Vzhled si teď vyberete barevné provedení celé aplikace: Světle zelená, Tmavě zelená, Lesní, Modrá klidná, Teplá krémová, Fialová jemná nebo Tyrkysová. Každé provedení má světlou i tmavou variantu, takže přepínač Světlý/Tmavý/Podle systému i posuvník Velikost prvků fungují s každým z nich a volba se hned uloží do zařízení":
    "V nastavení Vzhľad si teraz vyberiete farebné prevedenie celej aplikácie: Svetlo zelená, Tmavozelená, Lesná, Modrá pokojná, Teplá krémová, Fialová jemná alebo Tyrkysová. Každé prevedenie má svetlú aj tmavú variantu, takže prepínač Svetlý/Tmavý/Podľa systému aj posuvník Veľkosť prvkov fungujú s každým z nich a voľba sa hneď uloží do zariadenia",
  "Všechna provedení mají ověřený kontrast textu aspoň WCAG AA ve světlém i tmavém režimu; dětský trénink, rozložení i chování aplikace zůstávají beze změny a vlastní barvy z editoru dál fungují jako dosud":
    "Všetky prevedenia majú overený kontrast textu aspoň WCAG AA v svetlom aj tmavom režime; detský tréning, rozloženie aj správanie aplikácie zostávajú bez zmeny a vlastné farby z editora ďalej fungujú ako doteraz",
  "Oprava obrazovky Profily dětí: kolečka Cesty pokroku se teď zalomí do více řad uvnitř karty a nepřetékají ven na mobilu ani desktopu":
    "Oprava obrazovky Profily detí: kolieska Cesty pokroku sa teraz zalomia do viacerých radov vnútri karty a nepretečú von na mobile ani desktope",
  // Changelog 1.18.20.
  "Karty na webu, které vedou na podstránku (kategorie Situací, funkce a rozcestník na úvodu, cesty ke stažení), jsou teď klikací celé a je to na nich poznat: šipka „Zobrazit situace →“ nebo „Více →“, rámeček a stín při najetí i dotyku a viditelný obrys při ovládání klávesnicí":
    "Karty na webe, ktoré vedú na podstránku (kategórie Situácií, funkcie a rozcestník na úvode, cesty na stiahnutie), sú teraz klikacie celé a je to na nich poznať: šípka „Zobraziť situácie →“ alebo „Viac →“, rámček a tieň pri prejdení aj dotyku a viditeľný obrys pri ovládaní klávesnicou",
  "Po ověření e-mailu a novém přihlášení už Účet rodiče neukazuje zároveň starou zprávu o odhlášení a „Přihlášeno.“ — po úspěšném přihlášení se stará zpráva skryje":
    "Po overení e-mailu a novom prihlásení už Účet rodiča neukazuje zároveň starú správu o odhlásení a „Prihlásené.“ — po úspešnom prihlásení sa stará správa skryje",
  "Tmavý zelený vzhled je čitelnější: ikony v dlaždicích domova už nesplývají s podkladem, karty jsou zřetelně odlišené od pozadí, spodní menu je světlejší pruh s čitelnými popisky a tlačítka mají dostatečný kontrast i v tmavém režimu, včetně vánočního vzhledu":
    "Tmavý zelený vzhľad je čitateľnejší: ikony v dlaždiciach domova už nesplývajú s podkladom, karty sú zreteľne odlíšené od pozadia, spodné menu je svetlejší pruh s čitateľnými popiskami a tlačidlá majú dostatočný kontrast aj v tmavom režime, vrátane vianočného vzhľadu",
  "Přepínač světlého a tmavého režimu v nastavení Vzhled funguje hned a volba se okamžitě ukládá do zařízení, takže po obnovení stránky zůstane; přepnutí motivu zároveň vrátí vestavěné barvy zvoleného režimu":
    "Prepínač svetlého a tmavého režimu v nastavení Vzhľad funguje hneď a voľba sa okamžite ukladá do zariadenia, takže po obnovení stránky zostane; prepnutie motívu zároveň vráti vstavané farby zvoleného režimu",
  // Vzhled 1.18.20: okamžité uložení, přepnutí motivu ruší vlastní barvy.
  "Motiv a velikost textu se ukládají pro toto dítě. Změna se hned ukáže i uloží — po obnovení stránky zůstane.":
    "Motív a veľkosť textu sa ukladajú pre toto dieťa. Zmena sa hneď ukáže aj uloží — po obnovení stránky zostane.",
  "Přepnutí motivu vrátí vestavěné barvy zvoleného režimu.":
    "Prepnutie motívu vráti vstavané farby zvoleného režimu.",
  "Platí vaše vlastní barvy. Změna se hned ukáže i uloží. Přepnutí motivu nahoře vrátí vestavěné barvy.":
    "Platia vaše vlastné farby. Zmena sa hneď ukáže aj uloží. Prepnutie motívu hore vráti vstavané farby.",
  // Changelog 1.18.19.
  "Kompaktní design rodičovské části aplikace a prezentačního webu: menší nadpisy, tlačítka a mezery, takže se na obrazovku vejde víc obsahu bez zbytečného posouvání":
    "Kompaktný dizajn rodičovskej časti aplikácie a prezentačného webu: menšie nadpisy, tlačidlá a medzery, takže sa na obrazovku zmestí viac obsahu bez zbytočného posúvania",
  "V nastavení Vzhled je nový posuvník Velikost prvků (85–125 %, na mobilu do 115 %): velikost prvků rodičovské části a domova si nastavíte podle sebe, změna je vidět hned a volba se pamatuje":
    "V nastavení Vzhľad je nový posuvník Veľkosť prvkov (85–125 %, na mobile do 115 %): veľkosť prvkov rodičovskej časti a domova si nastavíte podľa seba, zmena je vidieť hneď a voľba sa pamätá",
  "Dětský trénink je beze změny: velká tlačítka (nejméně 56 px), velký text a klidné rozložení scénářů, číselníku i hovoru zůstávají jako dosud":
    "Detský tréning je bez zmeny: veľké tlačidlá (najmenej 56 px), veľký text a pokojné rozloženie scenárov, číselníka aj hovoru zostávajú ako doteraz",
  "Oprava odesílání e-mailů (ověření účtu, reset hesla, upozornění) přes interní poštovní server se self-signed certifikátem: server si certifikát připne a ověřování TLS zůstává zapnuté":
    "Oprava odosielania e-mailov (overenie účtu, reset hesla, upozornenia) cez interný poštový server so self-signed certifikátom: server si certifikát pripne a overovanie TLS zostáva zapnuté",
  // Changelog 1.18.18.
  "Opravy z kompletního interaktivního auditu 1.18.17: tlačítko Ukončit trénink je při startu hovoru vidět na mobilu i desktopu a zůstává vidět i při posouvání odpovědí":
    "Opravy z kompletného interaktívneho auditu 1.18.17: tlačidlo Ukončiť tréning je pri štarte hovoru vidieť na mobile aj desktope a zostáva vidieť aj pri posúvaní odpovedí",
  "Reakce dispečera na poslední odpověď se ve všech scénářích zobrazí před závěrem a systémové tlačítko zpět vrací na předchozí obrazovku aplikace místo opuštění aplikace":
    "Reakcia dispečera na poslednú odpoveď sa vo všetkých scenároch zobrazí pred záverom a systémové tlačidlo späť vracia na predchádzajúcu obrazovku aplikácie namiesto opustenia aplikácie",
  "Účet rodiče ukazuje jasnou kartu stavu účtu; při registraci je povinné potvrzení podmínek užití a souhlas se ukládá s časem a verzí podmínek":
    "Účet rodiča ukazuje jasnú kartu stavu účtu; pri registrácii je povinné potvrdenie podmienok používania a súhlas sa ukladá s časom a verziou podmienok",
  "Připojení ChatGPT účtu je zatím zakázané s vysvětlením, protože OpenAI tuto možnost pro naši aplikaci ještě nezpřístupnilo; žádost byla odeslána 12. 12. 2026":
    "Pripojenie ChatGPT účtu je zatiaľ zakázané s vysvetlením, pretože OpenAI túto možnosť pre našu aplikáciu ešte nesprístupnilo; žiadosť bola odoslaná 12. 12. 2026",
  "Cookies lišta na webu už nepřekrývá tlačítko Otevřít aplikaci, písničky na webu jdou posouvat, tlačítko Přečíst je větší a opravené jsou doložené chyby slovenštiny v aplikaci":
    "Cookies lišta na webe už neprekrýva tlačidlo Otvoriť aplikáciu, pesničky na webe idú posúvať, tlačidlo Prečítať je väčšie a opravené sú doložené chyby slovenčiny v aplikácii",
  // Changelog 1.18.17.
  "Bezpečnostní vydání z auditu 1.18.16: registrace rodiče se aktivuje až po ověření e-mailu odkazem z e-mailu (platí 24 hodin); administrátorskou roli může mít jen účet s ověřeným e-mailem. Po ověření se z bezpečnostních důvodů zruší dosavadní přihlášení a rodič se přihlásí znovu":
    "Bezpečnostné vydanie z auditu 1.18.16: registrácia rodiča sa aktivuje až po overení e-mailu odkazom z e-mailu (platí 24 hodín); administrátorskú rolu môže mať len účet s overeným e-mailom. Po overení sa z bezpečnostných dôvodov zrušia doterajšie prihlásenia a rodič sa prihlási znova",
  "Odkaz z webu na Účet rodiče a odkazy z e-mailu (reset hesla, ověření e-mailu) otevřou rovnou Účet rodiče — úvodní obrazovka ani průvodce se jim už nepostaví do cesty":
    "Odkaz z webu na Účet rodiča a odkazy z e-mailu (reset hesla, overenie e-mailu) otvoria rovno Účet rodiča — úvodná obrazovka ani sprievodca sa im už nepostavia do cesty",
  "AI dispečer: serverový validátor odpovědí je přísnější — odpověď, která tvrdí, že pomoc je na cestě nebo přijíždí, se nikdy nezobrazí; platí i pro zdravotnické pokyny a žádosti o osobní údaje":
    "AI dispečer: serverový validátor odpovedí je prísnejší — odpoveď, ktorá tvrdí, že pomoc je na ceste alebo prichádza, sa nikdy nezobrazí; platí aj pre zdravotnícke pokyny a žiadosti o osobné údaje",
  "Podnět od rodičů jde odeslat i soukromě bez souhlasu se zveřejněním; veřejně se ukáže jen se souhlasem a po schválení":
    "Podnet od rodičov ide odoslať aj súkromne bez súhlasu so zverejnením; verejne sa ukáže len so súhlasom a po schválení",
  "APK 1.18.7 jsme kvůli známým vážným vadám stáhli a ke stažení zatím není — na Androidu používejte webovou verzi nebo PWA":
    "APK 1.18.7 sme kvôli známym vážnym vadám stiahli a na stiahnutie zatiaľ nie je — na Androide používajte webovú verziu alebo PWA",
  "Podmínky užití sjednocené v aplikaci i na webu, česky i slovensky: ověření e-mailu, passkey a Google, soukromý podnět, e-mailové kopie a skutečný rozsah obsahu čekajícího na odbornou revizi":
    "Podmienky používania zjednotené v aplikácii aj na webe, česky aj slovensky: overenie e-mailu, passkey a Google, súkromný podnet, e-mailové kópie a skutočný rozsah obsahu čakajúceho na odbornú revíziu",
  "Android aplikace (APK 1.18.7) jsme kvůli známým vážným vadám stáhli a ke stažení zatím není — na Androidu používejte webovou verzi nebo PWA":
    "Android aplikáciu (APK 1.18.7) sme kvôli známym vážnym vadám stiahli a na stiahnutie zatiaľ nie je — na Androide používajte webovú verziu alebo PWA",
  "Skutečné volání z aplikace (Je to skutečné) je připravené, ale zatím vůbec neaktivní — dítě ho neuvidí a aplikace žádné skutečné číslo nevytočí":
    "Skutočné volanie z aplikácie (Je to skutočné) je pripravené, ale zatiaľ vôbec neaktívne — dieťa ho neuvidí a aplikácia žiadne skutočné číslo nevytočí",
  "Školní režim zatím neexistuje — bezplatná partnerská licence ho jen připravuje a opravňuje":
    "Školský režim zatiaľ neexistuje — bezplatná partnerská licencia ho len pripravuje a oprávňuje",
  // QA C-20261214-03: režim učení Školní existuje, chybí školní správa.
  "Režim učení „Školní“ v profilech existuje; školní správa tříd a žáků zatím neexistuje — bezplatná partnerská licence ji jen připravuje a opravňuje":
    "Režim učenia „Školský“ v profiloch existuje; školská správa tried a žiakov zatiaľ neexistuje — bezplatná partnerská licencia ju len pripravuje a oprávňuje",
  "školní správa tříd a žáků (zatím se připravuje)": "školská správa tried a žiakov (zatiaľ sa pripravuje)",
  "Bez licence máte všechny základní funkce zdarma. Licence je jen pro školy, školky, kroužky a partnery, kteří dostanou funkce navíc (například tiskové balíčky; školní správu tříd a žáků licence zatím jen připravuje a zapne se, až bude hotová a globálně povolená). Všechny edice jsou zdarma. Znění licencí čeká na právní revizi.":
    "Bez licencie máte všetky základné funkcie zadarmo. Licencia je len pre školy, škôlky, krúžky a partnerov, ktorí dostanú funkcie navyše (napríklad tlačové balíčky; školskú správu tried a žiakov licencia zatiaľ len pripravuje a zapne sa, až bude hotová a globálne povolená). Všetky edície sú zadarmo. Znenie licencií čaká na právnu revíziu.",
  "Právě používáš Android aplikaci Bezpečně se Samem — stejný trénink jako na webu, jen v aplikaci v tomto zařízení. Stačí začít tlačítkem Začít trénovat nahoře.":
    "Práve používaš Android aplikáciu Bezpečne so Samom — rovnaký tréning ako na webe, len v aplikácii v tomto zariadení. Stačí začať tlačidlom Začať trénovať hore.",
  "Změna je v úpravě profilu za PINem rodiče.": "Zmena je v úprave profilu za PINom rodiča.",
  "Řekl/a jsi, jestli je v domě ještě někdo.": "Povedal/a si, či je v dome ešte niekto.",
  "Řekl jsi, jestli je v domě ještě někdo.": "Povedal si, či je v dome ešte niekto.",
  "Řekla jsi, jestli je v domě ještě někdo.": "Povedala si, či je v dome ešte niekto.",
  "Řekli jste, jestli je v domě ještě někdo.": "Povedali ste, či je v dome ešte niekto.",
  "Android aplikace (APK 1.18.7) je kvůli známým vážným vadám stažená a ke stažení zatím není.":
    "Android aplikácia (APK 1.18.7) je kvôli známym vážnym vadám stiahnutá a na stiahnutie zatiaľ nie je.",
  "Klíč instalace (Synthesis Control)": "Kľúč inštalácie (Synthesis Control)",
  "Při prvním spojení se serverem si aplikace sama zdarma aktivuje pseudonymní klíč instalace edice COMMUNITY. Server dostane jen náhodné číslo instalace, název produktu, verzi aplikace a platformu — žádné údaje dítěte ani polohu. Země se posílá jen tehdy, když ji rodič výslovně zvolí v nastavení Licence, kde jde klíč i vypnout a smazat v zařízení i na serveru. Základní funkce klíč nikdy neblokuje.":
    "Pri prvom spojení so serverom si aplikácia sama zadarmo aktivuje pseudonymný kľúč inštalácie edície COMMUNITY. Server dostane len náhodné číslo inštalácie, názov produktu, verziu aplikácie a platformu — žiadne údaje dieťaťa ani polohu. Krajina sa posiela len vtedy, keď ju rodič výslovne zvolí v nastavení Licencia, kde sa dá kľúč aj vypnúť a zmazať v zariadení aj na serveri. Základné funkcie kľúč nikdy neblokuje.",
  "Například:": "Napríklad:",
  "Bezpečně se Samem": "Bezpečne so Samom",
  "Vyber, co se stalo:": "Vyber, čo sa stalo:",
  "Více témat scénářů": "Viac tém scenárov",
  "Méně témat": "Menej tém",
  "Náhodná situace": "Náhodná situácia",
  "Další trénink:": "Ďalší tréning:",
  "Další trénink je teď vlastní sekce přímo na Domově a záložka v Situacích je zrušená: jen tréninkové aktivity ve skupinách Volání a pomoc, Poznej a pamatuj si a Příběhy, každá s vlastní tematickou ikonou a barevnou kartou; na tabletu a počítači jsou karty ve dvou sloupcích. Moje odznaky se přesunuly do Profilů a Písničky se Samem i Vybarvování se Samem do sekce Více (na Domově zůstávají). Vánoční girlanda už nepřekrývá nadpis ani obsah": "Ďalší tréning je teraz vlastná sekcia priamo na Domove a záložka v Situáciách je zrušená: len tréningové aktivity v skupinách Volanie a pomoc, Poznaj a pamätaj si a Príbehy, každá s vlastnou tematickou ikonou a farebnou kartou; na tablete a počítači sú karty v dvoch stĺpcoch. Moje odznaky sa presunuli do Profilov a Pesničky so Samom aj Vyfarbovanie so Samom do sekcie Viac (na Domove zostávajú). Vianočná girlanda už neprekrýva nadpis ani obsah",
  "Volání a pomoc": "Volanie a pomoc",
  "Poznej a pamatuj si": "Poznaj a pamätaj si",
  "Příběhy": "Príbehy",
  "Nebo si povídej volně:": "Alebo sa rozprávaj voľne:",
  "Volný hovor s AI dispečerem": "Voľný hovor s AI dispečerom",
  "Zapnout AI dispečera": "Zapnúť AI dispečera",
  "✕ Ukončit trénink": "✕ Ukončiť tréning",
  "Ukončit trénink": "Ukončiť tréning",
  "TRÉNINK · NENÍ TO SKUTEČNÉ VOLÁNÍ": "TRÉNING · NIE JE TO SKUTOČNÉ VOLANIE",
  "Tohle je jen trénink a hra. Nikdy se odsud doopravdy nikam nedovoláš. Když se něco stane doopravdy, volej":
    "Toto je len tréning a hra. Nikdy sa odtiaľto naozaj nikam nedovoláš. Keď sa niečo stane naozaj, volaj",
  "tísňová linka": "tiesňová linka",
  "Tísňová linka": "Tiesňová linka",
  "záchranka": "záchranka",
  "hasiči": "hasiči",
  "policie": "polícia",
  "Kdy volat které číslo": "Kedy volať ktoré číslo",
  // Písničky se Samem (1.18.8).
  "Písničky se Samem": "Pesničky so Samom",
  "Vývoj APK je dočasně pozastavený, webová verze a PWA fungují a vyvíjejí se dál.":
    "Vývoj APK je dočasne pozastavený, webová verzia a PWA fungujú a vyvíjajú sa ďalej.",
  "Poslechni si písničky o důležitých číslech": "Vypočuj si pesničky o dôležitých číslach",
  "Poslechni si písničky o číslech, která pomáhají.": "Vypočuj si pesničky o číslach, ktoré pomáhajú.",
  "Hymna s čísly 150, 155, 158 a 112 a klidná písnička": "Hymna s číslami 150, 155, 158 a 112 a pokojná pesnička",
  "Hymna — Neboj, víš co dělat (verze 1)": "Hymna — Neboj sa, vieš, čo robiť (verzia 1)",
  "Hymna — Neboj, víš co dělat (verze 2)": "Hymna — Neboj sa, vieš, čo robiť (verzia 2)",
  "Hymna — Neboj, víš co dělat (verze 3)": "Hymna — Neboj sa, vieš, čo robiť (verzia 3)",
  "Hymna — Neboj, víš co dělat (verze 4)": "Hymna — Neboj sa, vieš, čo robiť (verzia 4)",
  "Jsme tu s tebou (verze 1)": "Sme tu s tebou (verzia 1)",
  "Jsme tu s tebou (verze 2)": "Sme tu s tebou (verzia 2)",
  "Klidný hlas, pomalá slova (verze 1)": "Pokojný hlas, pomalé slová (verzia 1)",
  "Klidný hlas, pomalá slova (verze 2)": "Pokojný hlas, pomalé slová (verzia 2)",
  "Kdy volat a kdy ne (verze 1)": "Kedy volať a kedy nie (verzia 1)",
  "Kdy volat a kdy ne (verze 2)": "Kedy volať a kedy nie (verzia 2)",
  "Klidná písnička o dýchání a pomalé řeči při hovoru: nádech, výdech, jedna věta a pak poslouchám.":
    "Pokojná pesnička o dýchaní a pomalej reči pri hovore: nádych, výdych, jedna veta a potom počúvam.",
  "Druhá verze písničky o klidném hlasu a pomalých slovech při hovoru s dispečerem.":
    "Druhá verzia pesničky o pokojnom hlase a pomalých slovách pri hovore s dispečerom.",
  "Krátká písnička o tom, kdy volat pomoc a kdy říct dospělému — linka není hračka.":
    "Krátka pesnička o tom, kedy volať pomoc a kedy povedať dospelému — linka nie je hračka.",
  "Druhá verze písničky o tom, kdy volat a kdy nevolat z legrace.":
    "Druhá verzia pesničky o tom, kedy volať a kedy nevolať zo srandy.",
  "Znělka — Jsme připraveni": "Znelka — Sme pripravení",
  "Se zpěvem": "So spevom",
  "Bez zpěvu": "Bez spevu",
  "Pochod záchranářů (bez zpěvu, verze 1)": "Pochod záchranárov (bez spevu, verzia 1)",
  "Pochod záchranářů (bez zpěvu, verze 2)": "Pochod záchranárov (bez spevu, verzia 2)",
  "Klidné místo ke snění (bez zpěvu, verze 1)": "Pokojné miesto na snívanie (bez spevu, verzia 1)",
  "Klidné místo ke snění (bez zpěvu, verze 2)": "Pokojné miesto na snívanie (bez spevu, verzia 2)",
  "Klidné místo ke snění (bez zpěvu)": "Pokojné miesto na snívanie (bez spevu)",
  "Pochod záchranářů (bez zpěvu)": "Pochod záchranárov (bez spevu)",
  "Text písně": "Text pesničky",
  "Návrh textu — v jednotlivých verzích nahrávky se může mírně lišit.":
    "Návrh textu — v jednotlivých verziách nahrávky sa môže mierne líšiť.",
  "Instrumentální skladba bez zpěvu.": "Inštrumentálna skladba bez spevu.",
  "Hlavní písnička programu. Zpívá se v ní, kdy volat hasiče, záchranku, policii a kdy číslo 112.":
    "Hlavná pesnička programu. Spieva sa v nej, kedy volať hasičov, záchranku, políciu a kedy číslo 112.",
  "Druhá verze hymny s čísly 150, 155, 158 a 112.": "Druhá verzia hymny s číslami 150, 155, 158 a 112.",
  "Delší verze hymny — o odvaze zavolat pomoc a zůstat na lince.":
    "Dlhšia verzia hymny — o odvahe zavolať pomoc a zostať na linke.",
  "Nejdelší verze hymny pro společný poslech a zpívání.":
    "Najdlhšia verzia hymny na spoločné počúvanie a spievanie.",
  "Klidná písnička o tom, že dítě v těžké chvíli není samo a může si říct o pomoc.":
    "Pokojná pesnička o tom, že dieťa v ťažkej chvíli nie je samo a môže si vypýtať pomoc.",
  "Druhá verze klidné písničky, vhodná i jako tichý podkres.":
    "Druhá verzia pokojnej pesničky, vhodná aj ako tichý podkres.",
  "Krátká znělka programu — Samův hudební podpis.": "Krátka znelka programu — Samov hudobný podpis.",
  "Instrumentální pochod bez zpěvu — melodie vhodná jako podkres i k pochodování.":
    "Inštrumentálny pochod bez spevu — melódia vhodná ako podkres aj na pochodovanie.",
  "Druhá verze instrumentálního pochodu bez zpěvu.": "Druhá verzia inštrumentálneho pochodu bez spevu.",
  "Klidná instrumentální skladba bez zpěvu — doporučená jako hudba na pozadí, neruší soustředění.":
    "Pokojná inštrumentálna skladba bez spevu — odporúčaná ako hudba na pozadí, neruší sústredenie.",
  "Druhá verze klidné instrumentální skladby bez zpěvu.":
    "Druhá verzia pokojnej inštrumentálnej skladby bez spevu.",
  "■ Zastavit": "■ Zastaviť",
  // Mini přehrávač (1.18.8).
  "Právě hraje": "Práve hrá",
  "Hudba pozastavená": "Hudba pozastavená",
  "Pozastavit hudbu": "Pozastaviť hudbu",
  "Pokračovat v přehrávání": "Pokračovať v prehrávaní",
  "Zastavit hudbu": "Zastaviť hudbu",
  // Podpora — QR platba a kontrola robota (1.18.8).
  "Naskenuj v bankovní aplikaci a zvol částku.": "Naskenuj v bankovej aplikácii a zvol sumu.",
  "Zobrazit platební údaje": "Zobraziť platobné údaje",
  "Nejsem robot": "Nie som robot",
  "Kolik je": "Koľko je",
  "Potvrdit a zobrazit údaje": "Potvrdiť a zobraziť údaje",
  "Pro ty, kdo QR kód nemůžou naskenovat: textové údaje ukážeme po jednoduché kontrole, aby je nenašly automatické skenery.":
    "Pre tých, ktorí QR kód nemôžu naskenovať: textové údaje ukážeme po jednoduchej kontrole, aby ich nenašli automatické skenery.",
  "To nesedí — zkuste to prosím znovu. Zaškrtněte „Nejsem robot\" a spočítejte příklad.":
    "To nesedí — skúste to prosím znova. Zaškrtnite „Nie som robot\" a vypočítajte príklad.",
  "Stáhnout písničky do aplikace": "Stiahnuť pesničky do aplikácie",
  "✓ Písničky jsou uložené v aplikaci": "✓ Pesničky sú uložené v aplikácii",
  "Po stažení hrají písničky i bez internetu. Stahují se jen na tvoje ťuknutí, ne samy při instalaci.":
    "Po stiahnutí hrajú pesničky aj bez internetu. Sťahujú sa len na tvoje ťuknutie, nie samy pri inštalácii.",
  "uloženo v aplikaci": "uložené v aplikácii",
  "Hudba na pozadí": "Hudba na pozadí",
  "🎵 Hudba na pozadí": "🎵 Hudba na pozadí",
  "Písničky se Samem hrají tiše na běžných obrazovkách. Při hovoru, na číselníku a při předčítání hudba sama ztichne. Klidný režim hudbu vypíná. Výchozí je vypnutá.":
    "Pesničky so Samom hrajú ticho na bežných obrazovkách. Pri hovore, na číselníku a pri predčítaní hudba sama stíchne. Pokojný režim hudbu vypína. Predvolene je vypnutá.",
  "Klidová — Jsme tu s tebou": "Pokojná — Sme tu s tebou",
  "Hlasitost písniček": "Hlasitosť pesničiek",
  "Písničky začínají potichu a hlasitost nabíhá pozvolna. Když chceš hlasitěji, posuň posuvník — hlasitost zařízení funguje jako hlavní regulátor.":
    "Pesničky začínajú potichu a hlasitosť nabieha pozvoľna. Keď chceš hlasnejšie, posuň posuvník — hlasitosť zariadenia funguje ako hlavný regulátor.",
  "Hymna — Neboj, víš co dělat": "Hymna — Neboj sa, vieš, čo robiť",
  "Rodičovská linka": "Rodičovská linka",
  "Nastavení pro rodiče": "Nastavenia pre rodičov",
  "Vyber téma — každé má vlastní krátkou stránku.": "Vyber tému — každá má vlastnú krátku stránku.",
  "Hlas předčítání": "Hlas predčítania",
  "Jazyk": "Jazyk",
  "Čeština": "Čeština",
  "Slovenština": "Slovenčina",
  "Zvuk a hovor": "Zvuk a hovor",
  "Přečíst": "Prečítať",
  "Odeslat": "Odoslať",
  "← Zpět": "← Späť",
  "Zpět": "Späť",
  "Uložit": "Uložiť",
  "Čeká na odborné schválení": "Čaká na odborné schválenie",
  "Zapomenutý PIN": "Zabudnutý PIN",
  "Souhlasím se zveřejněním podnětu (nepovinné)": "Súhlasím so zverejnením podnetu (nepovinné)",
  "Co je Bezpečně se Samem": "Čo je Bezpečne so Samom",
  "Klid a vzhled": "Pokoj a vzhľad",
  "🎄 Vánoční vzhled": "🎄 Vianočný vzhľad",
  "Vánoční vzhled": "Vianočný vzhľad",
  "Velikost prvků": "Veľkosť prvkov",
  "Nejmenší": "Najmenšie",
  "Větší": "Väčšie",
  "Velikost tlačítek a textu v rodičovské části a v menu, 100 % je":
    "Veľkosť tlačidiel a textu v rodičovskej časti a v menu, 100 % je",
  "kompaktní velikost. Změna se ukáže hned při posouvání. Trénink":
    "kompaktná veľkosť. Zmena sa ukáže hneď pri posúvaní. Tréning",
  "pro dítě zůstává vždycky velký.": "pre dieťa zostáva vždy veľký.",
  // P1 bezpečnostní opravy 1.18.21 (SEC-022/062, ROD-269/273/294).
  "Smaže v tomto zařízení nastavení, pokrok, profily dětí, odznaky, vlastní situace, krizovou kartu, rodičovský PIN, souhlas s cookies, lokální statistiky i přihlášení k účtu. Aplikace pak bude jako po první instalaci a PIN i přihlášení bude potřeba nastavit znovu. Účet a data na serveru se tímhle nemažou — ty smažete zvlášť v nastavení Rodič a účet. Smazání je nevratné.":
    "Zmaže v tomto zariadení nastavenia, pokrok, profily detí, odznaky, vlastné situácie, krízovú kartu, rodičovský PIN, súhlas s cookies, lokálne štatistiky aj prihlásenie k účtu. Aplikácia potom bude ako po prvej inštalácii a PIN aj prihlásenie bude treba nastaviť znova. Účet a dáta na serveri sa týmto nemažú — tie zmažete zvlášť v nastaveniach Rodič a účet. Zmazanie je nevratné.",
  "Opravdu smazat všechna data v tomto zařízení, včetně PINu a přihlášení? Serverový účet zůstane.":
    "Naozaj zmazať všetky dáta v tomto zariadení vrátane PINu a prihlásenia? Serverový účet zostane.",
  "Když účet nemáš, jde PIN smazat jen spolu se všemi daty aplikace v tomto zařízení. Smažou se profily dětí, pokrok, nastavení, krizová karta, PIN, souhlas s cookies, lokální statistiky i přihlášení k účtu. Účet a data na serveru se tímhle nemažou — ty se mažou zvlášť v nastavení Rodič a účet. Smazání je nevratné — data nejdou vrátit a aplikace pak bude jako po první instalaci.":
    "Keď účet nemáš, PIN sa dá zmazať len spolu so všetkými dátami aplikácie v tomto zariadení. Zmažú sa profily detí, pokrok, nastavenia, krízová karta, PIN, súhlas s cookies, lokálne štatistiky aj prihlásenie k účtu. Účet a dáta na serveri sa týmto nemažú — tie sa mažú zvlášť v nastaveniach Rodič a účet. Zmazanie je nevratné — dáta sa nedajú vrátiť a aplikácia potom bude ako po prvej inštalácii.",
  "Opravdu smazat všechna data v tomto zařízení? Profily, pokrok, PIN i přihlášení zmizí a nejde to vrátit. Serverový účet zůstane.":
    "Naozaj zmazať všetky dáta v tomto zariadení? Profily, pokrok, PIN aj prihlásenie zmiznú a nedá sa to vrátiť. Serverový účet zostane.",
  "Serverová cesta AI je nedostupná, dokud neověříte e-mail účtu odkazem z e-mailu. Neověřený účet serverovou AI používat nemůže — ověření dokončíte v nastavení Rodič a účet. Trénink i přímá cesta s vlastním klíčem fungují dál.":
    "Serverová cesta AI je nedostupná, kým neoveríte e-mail účtu odkazom z e-mailu. Neoverený účet serverovú AI používať nemôže — overenie dokončíte v nastaveniach Rodič a účet. Tréning aj priama cesta s vlastným kľúčom fungujú ďalej.",
  "Volný hovor s AI — serverová cesta je nedostupná, dokud rodič neověří e-mail účtu odkazem z e-mailu":
    "Voľný hovor s AI — serverová cesta je nedostupná, kým rodič neoverí e-mail účtu odkazom z e-mailu",
  "Pozor: vlastní AI klíč je uložený v tomto zařízení (v úložišti prohlížeče), ne v trezoru. Kdo získá přístup k odemčenému zařízení nebo zneužije chybu stránky, mohl by klíč získat a používat na váš účet. Proto doporučujeme serverovou cestu (klíč drží server, vy žádný nevkládáte), nebo vlastní klíč s co nejmenšími právy a limitem útraty, určený jen pro tuhle aplikaci — a klíč smazat, když AI nepoužíváte.":
    "Pozor: vlastný AI kľúč je uložený v tomto zariadení (v úložisku prehliadača), nie v trezore. Kto získa prístup k odomknutému zariadeniu alebo zneužije chybu stránky, mohol by kľúč získať a používať na váš účet. Preto odporúčame serverovú cestu (kľúč drží server, vy žiadny nevkladáte) alebo vlastný kľúč s čo najmenšími právami a limitom útraty, určený len pre túto aplikáciu — a kľúč zmazať, keď AI nepoužívate.",
  "Přišli jste z odkazu v e-mailu. Zadejte nové heslo k účtu rodiče (aspoň 8 znaků), dvakrát stejně. Rodičovský PIN k tomu nepotřebujete a tahle obrazovka nic jiného neodemyká.":
    "Prišli ste z odkazu v e-maili. Zadajte nové heslo k účtu rodiča (aspoň 8 znakov), dvakrát rovnako. Rodičovský PIN na to nepotrebujete a táto obrazovka nič iné neodomyká.",
  "Přišli jste z ověřovacího odkazu v e-mailu. Ověření právě dokončujeme — rodičovský PIN k tomu nepotřebujete a tahle obrazovka nic jiného neodemyká.":
    "Prišli ste z overovacieho odkazu v e-maili. Overenie práve dokončujeme — rodičovský PIN na to nepotrebujete a táto obrazovka nič iné neodomyká.",
  "Heslo je změněné a e-mail účtu je tím ověřený. Z bezpečnostních důvodů jste byli odhlášeni — přihlaste se novým heslem v nastavení Rodič a účet (přes rodičovský PIN).":
    "Heslo je zmenené a e-mail účtu je tým overený. Z bezpečnostných dôvodov ste boli odhlásení — prihláste sa novým heslom v nastaveniach Rodič a účet (cez rodičovský PIN).",
  "Odkaz pro reset hesla je neplatný nebo vypršel (platí 1 hodinu). Heslo ani účet se nezměnily. Nový odkaz si vyžádejte v nastavení Rodič a účet tlačítkem „Zapomněl/a jsem heslo“.":
    "Odkaz na reset hesla je neplatný alebo vypršal (platí 1 hodinu). Heslo ani účet sa nezmenili. Nový odkaz si vyžiadajte v nastaveniach Rodič a účet tlačidlom „Zabudol/a som heslo“.",
  "E-mail je ověřený. Děkujeme. Z bezpečnostních důvodů jste byli odhlášeni — přihlaste se znovu v nastavení Rodič a účet (přes rodičovský PIN).":
    "E-mail je overený. Ďakujeme. Z bezpečnostných dôvodov ste boli odhlásení — prihláste sa znova v nastaveniach Rodič a účet (cez rodičovský PIN).",
  "Ověřovací odkaz je neplatný nebo vypršel (platí 24 hodin). Účet se nezměnil. Nový odkaz si nechte poslat v nastavení Rodič a účet tlačítkem „Poslat ověřovací e-mail znovu“.":
    "Overovací odkaz je neplatný alebo vypršal (platí 24 hodín). Účet sa nezmenil. Nový odkaz si nechajte poslať v nastaveniach Rodič a účet tlačidlom „Poslať overovací e-mail znova“.",
  "Zpět domů": "Späť domov",
  "← Zpět domů bez dokončení": "← Späť domov bez dokončenia",
  "Smazat všechna data v tomto zařízení": "Zmazať všetky dáta v tomto zariadení",
  "Ano, smazat všechna data": "Áno, zmazať všetky dáta",
  "2. Bez účtu: smazání všech dat v tomto zařízení": "2. Bez účtu: zmazanie všetkých dát v tomto zariadení",
  "Dobrý den": "Dobrý deň",
  "Co se stalo?": "Čo sa stalo?",
  "Nevím.": "Neviem.",
  "Nevím": "Neviem",
  "Ano": "Áno",
  "Ne": "Nie",
  "Bojím se": "Bojím sa",
  "Nevím, co říct": "Neviem, čo povedať",
  "Můj tahák": "Môj ťahák",
  "Moje odznaky": "Moje odznaky",
  "Nauč se svou adresu": "Nauč sa svoju adresu",
  "Najdi nebezpečí": "Nájdi nebezpečenstvo",
  "Rozhodovací příběhy": "Rozhodovacie príbehy",
  // Rozhodovací příběhy — větvený model (1.18.24).
  "Rozhodni sám, co uděláš. Každá volba příběh posune dál — žádná není trest.": "Rozhodni sám, čo urobíš. Každá voľba príbeh posunie ďalej — žiadna nie je trest.",
  "Pamatuj si": "Pamätaj si",
  "ve třech krocích a větví se podle voleb dítěte; riziková volba ukáže následek a jemně vrátí na bezpečnou cestu, na konci je výuková karta Pamatuj si": "v troch krokoch a vetví sa podľa volieb dieťaťa; riziková voľba ukáže následok a jemne vráti na bezpečnú cestu, na konci je výuková karta Pamätaj si",
  "Projít příběh znovu": "Prejsť príbeh znova",
  "Výuková karta": "Výuková karta",
  "Pokračovat": "Pokračovať",
  "Prošel jsi celý příběh. Když se něco takového stane doopravdy, zavolej dospělého, nebo 112 a zůstaň na lince.": "Prešiel si celý príbeh. Keď sa niečo také stane naozaj, zavolaj dospelého, alebo 112 a zostaň na linke.",
  "Otázky a odpovědi všech 23 situací jsou přepracované do větveného hovoru: co se stalo, vlastní bezpečí, kde, stav podle toho, co dítě vidí — vždycky jde poctivě říct i Nevím — pokyn dispečera podle situace a uklidnění. Žádná odpověď o stavu není past a špatná volba není prohra, dispečer dítě jemně vrátí na bezpečnou cestu. U šikany se nejdřív říká dospělému, 158 je pro nebezpečí právě teď a Linka bezpečí 116 111 je informace pro radu. Obsah dál čeká na odbornou revizi": "Otázky a odpovede všetkých 23 situácií sú prepracované do vetveného hovoru: čo sa stalo, vlastné bezpečie, kde, stav podľa toho, čo dieťa vidí — vždy sa dá poctivo povedať aj Neviem — pokyn dispečera podľa situácie a upokojenie. Žiadna odpoveď o stave nie je pasca a zlá voľba nie je prehra, dispečer dieťa jemne vráti na bezpečnú cestu. Pri šikane sa najprv hovorí dospelému, 158 je pre nebezpečenstvo práve teraz a Linka detskej istoty 116 111 je informácia na radu. Obsah ďalej čaká na odbornú revíziu",
  "Rozhodovací příběhy jsou přepracované: příběh se větví podle tvých voleb, riziková volba ukáže následek a jemně tě vrátí na bezpečnou cestu, žádná volba není prohra. Každý příběh má ikonu situace, pokrok ve třech krocích a na konci výukovou kartu Pamatuj si": "Rozhodovacie príbehy sú prepracované: príbeh sa vetví podľa tvojich volieb, riziková voľba ukáže následok a jemne ťa vráti na bezpečnú cestu, žiadna voľba nie je prehra. Každý príbeh má ikonu situácie, pokrok v troch krokoch a na konci výukovú kartu Pamätaj si",
  "Sociální příběhy": "Sociálne príbehy",
  "Podmínky užití": "Podmienky používania",
  "Nápověda": "Pomoc",
  "Verze aplikace": "Verzia aplikácie",
  "Krok": "Krok",
  "nikam nespěcháme": "nikam sa neponáhľame",
  "Odpověz, až budeš připravený. Čas neběží.": "Odpovedz, až budeš pripravený. Čas nebeží.",
  "Nezavěšuj první — čekej, až dispečer řekne, že můžeš.":
    "Nezavesuj prvý — čakaj, až dispečer povie, že môžeš.",
  "Ukončit hovor a zobrazit hodnocení": "Ukončiť hovor a zobraziť hodnotenie",
  "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a.":
    "Zvládol/zvládla si to, pomoc by si úspešne privolal/a.",
  "Tohle byl trénink.": "Toto bol tréning.",
  "Děkuji, adresu mám zapsanou.": "Ďakujem, adresu mám zapísanú.",
  "Kde jste? Řekni mi adresu.": "Kde ste? Povedz mi adresu.",
  "Je u tebe někdo dospělý?": "Je pri tebe niekto dospelý?",
  "Nech telefon zapnutý": "Nechaj telefón zapnutý",
  "dispečer může volat zpátky": "dispečer môže volať späť",
  // 1.18.8: výuková karta a telefonní podoba volného hovoru.
  "Kdy jít do bezpečí": "Kedy ísť do bezpečia",
  "Tréninkový hovor — nikomu se doopravdy nevolá.": "Tréningový hovor — nikomu sa naozaj nevolá.",
  "Tréninkový hovor — nikomu se doopravdy nevolalo.": "Tréningový hovor — nikomu sa naozaj nevolalo.",
  "Psát místo mluvení": "Písať namiesto hovorenia",
  "Stiskni a mluv": "Stlač a hovor",
  "Zavěsit": "Zavesiť",
  "Poslouchám… mluv nahlas.": "Počúvam… hovor nahlas.",
  "Konec hovoru": "Koniec hovoru",
  "Zpátky na trénink": "Späť na tréning",
  // 1.18.9 (P2): české zbytky z auditu a nové texty.
  "Uloženo ✓": "Uložené ✓",
  "Opravdu smazat": "Naozaj zmazať",
  "Vybrat jinou situaci": "Vybrať inú situáciu",
  "Nastavit AI dispečera": "Nastaviť AI dispečera",
  "Volný hovor s AI — AI dispečer je vypnutý, zapne ho rodič v nastavení":
    "Voľný hovor s AI — AI dispečer je vypnutý, zapne ho rodič v nastaveniach",
  "Volný hovor s AI — AI je zapnutá, ale v nastavení chybí klíč":
    "Voľný hovor s AI — AI je zapnutá, ale v nastaveniach chýba kľúč",
  "Volný hovor s AI — chybí souhlas rodiče se serverovým hovorem v nastavení":
    "Voľný hovor s AI — chýba súhlas rodiča so serverovým hovorom v nastaveniach",
  // 1.18.21 po auditu 1.18.20: doložené hybridy a běžné obrazovky
  // nativně slovensky (domov, PIN, kontakt, podnět, changelog,
  // jazyk, témata výuky, Linka detskej istoty, písně česky).
  "Naučím tě, jak zavolat pomoc.": "Naučím ťa, ako zavolať pomoc.",
  "Naučím tě": "Naučím ťa",
  "Témata výuky": "Témy výučby",
  "Která témata se ukazují v Tréninku. Zapnutá témata dítě vidí, vypnutá zůstanou schovaná.":
    "Ktoré témy sa ukazujú v Tréningu. Zapnuté témy dieťa vidí, vypnuté zostanú skryté.",
  "Která témata se ukazují v Tréninku": "Ktoré témy sa ukazujú v Tréningu",
  "Zapnutá témata dítě vidí, vypnutá zůstanou schovaná":
    "Zapnuté témy dieťa vidí, vypnuté zostanú skryté",
  "v nastavení „Témata výuky\"": "v nastaveniach „Témy výučby\"",
  "nastavení „Témata výuky\"": "nastavenia „Témy výučby\"",
  "Našel jsi chybu, máš dotaz, nebo nápad, co zlepšit? Napiš nám — odpovíme na e-mail, který zadáš.":
    "Našiel si chybu, máš otázku alebo nápad, čo zlepšiť? Napíš nám — odpovieme na e-mail, ktorý zadáš.",
  "Jméno (nepovinné, max.": "Meno (nepovinné, max.",
  "znaků)": "znakov)",
  "znaků": "znakov",
  "E-mail (povinný — jinak ti nemůžeme odpovědět)":
    "E-mail (povinný — inak ti nemôžeme odpovedať)",
  "jinak ti nemůžeme odpovědět": "inak ti nemôžeme odpovedať",
  "Zpráva (": "Správa (",
  "znaků, povinná)": "znakov, povinná)",
  "Tvůj podnět (": "Tvoj podnet (",
  "znaků, povinný)": "znakov, povinný)",
  "Podnět pro nás": "Podnet pre nás",
  "Máš nápad, co zlepšit, nebo nám chceš něco říct? Napiš nám — podněty od rodičů nám pomáhají program Bezpečně se Samem vylepšovat.":
    "Máš nápad, čo zlepšiť, alebo nám chceš niečo povedať? Napíš nám — podnety od rodičov nám pomáhajú program Bezpečne so Samom vylepšovať.",
  "Co je nového": "Čo je nové",
  "Bezpečně se Samem • verze": "Bezpečne so Samom • verzia",
  "Verze": "Verzia",
  "verze": "verzia",
  "Přečtěte si prosím": "Prečítajte si prosím",
  "přečtěte": "prečítajte",
  "Přečíst odpověď": "Prečítať odpoveď",
  "Přečíst znovu": "Prečítať znova",
  "Zadej rodičovský PIN": "Zadaj rodičovský PIN",
  "Nejdřív zadej současný PIN.": "Najprv zadaj súčasný PIN.",
  "Změna PINu": "Zmena PINu",
  "PRO RODIČE": "PRE RODIČOV",
  "Tahle část je jen pro rodiče. Trénink ani tahák zamčené nejsou — dítě se k nim dostane bez PINu.":
    "Táto časť je len pre rodičov. Tréning ani ťahák zamknuté nie sú — dieťa sa k nim dostane bez PINu.",
  "Tohle není správný PIN, nic se neděje.": "Toto nie je správny PIN, nič sa nedeje.",
  "do krátké pauzy": "do krátkej prestávky",
  "Moje adresa a důležitá čísla": "Moja adresa a dôležité čísla",
  "důležitá čísla": "dôležité čísla",
  "důležitých číslech": "dôležitých číslach",
  "Adresa je to nejdůležitější.": "Adresa je to najdôležitejšie.",
  "Adresa je důležitá.": "Adresa je dôležitá.",
  "Tohle si můžeš přečíst i při skutečném volání.":
    "Toto si môžeš prečítať aj pri skutočnom volaní.",
  "při skutečném volání": "pri skutočnom volaní",
  "nikdy skutečné volání": "nikdy skutočné volanie",
  "nenahrazuje skutečné volání": "nenahrádza skutočné volanie",
  "Bezpečně se Samem — trénink volání pomoci":
    "Bezpečne so Samom — tréning volania pomoci",
  "trénink volání pomoci": "tréning volania pomoci",
  "Trénink volání tísňových linek pro děti — klidně, bez spěchu a bez známek.":
    "Tréning volania tiesňových liniek pre deti — pokojne, bez zhonu a bez známok.",
  "Výchozí jazyk aplikace": "Predvolený jazyk aplikácie",
  "Celá aplikace po slovensky": "Celá aplikácia po slovensky",
  // Popisek volby slovenštiny je v komponentě už slovensky; bez
  // téhle identity ho slovník slov („slovensky" → „po slovensky")
  // přeložil podruhé na „Celá aplikácia po po slovensky" (1.20.1 QA).
  "Celá aplikácia po slovensky": "Celá aplikácia po slovensky",
  "Jazyk celé aplikace — obrazovky, scénáře, výuka, nápověda, podmínky i hlas dispečera.":
    "Jazyk celej aplikácie — obrazovky, scenáre, výučba, pomoc, podmienky aj hlas dispečera.",
  "Tísňová čísla 112, 150, 155 a 158 jsou v obou jazycích stejná.":
    "Tiesňové čísla 112, 150, 155 a 158 sú v oboch jazykoch rovnaké.",
  "Tísňová čísla": "Tiesňové čísla",
  "v bezpečí": "v bezpečí",
  "v nebezpečí": "v nebezpečenstve",
  "do bezpečí": "do bezpečia",
  "Jsi v bezpečí?": "Si v bezpečí?",
  "jsem v bezpečí": "som v bezpečí",
  // Linka detskej istoty (SK 116 111); česká Rodičovská linka
  // se ve slovenštině označuje jako česká.
  "Jak mluvit s Linkou bezpečí": "Ako hovoriť s Linkou detskej istoty",
  "Linka bezpečí": "Linka detskej istoty",
  "Linkou bezpečí": "Linkou detskej istoty",
  "Linky bezpečí": "Linky detskej istoty",
  "Linku bezpečí": "Linku detskej istoty",
  "Linka bezpečí 116 111": "Linka detskej istoty 116 111",
  "Konzultant Linky bezpečí": "Konzultant Linky detskej istoty",
  "Pro dospělé: Rodičovská linka": "Pre dospelých: česká Rodičovská linka",
  "děti a studenti do 26 let": "deti a študenti do 26 rokov",
  "Nemusíš říkat svoje jméno.": "Nemusíš hovoriť svoje meno.",
  "Není to tísňové číslo — když ti někdo ubližuje právě teď a jsi v nebezpečí, volej 158.":
    "Nie je to tiesňové číslo — keď ti niekto ubližuje práve teraz a si v nebezpečenstve, volaj 158.",
  // Písničky se zpěvem jsou česky — přiznat i ve slovenštině.
  "Písničky se zpěvem jsou česky.": "Pesničky so spevom sú po česky — slovenská verzia zatiaľ nie je.",
  // Běžné obrazovky: rozcestníky, nastavení, nápověda, hodnocení.
  "Která témata se ukazují v Tréninku.": "Ktoré témy sa ukazujú v Tréningu.",
  "Vlastní situace": "Vlastné situácie",
  "Vlastní situace od rodičů — vytvořit, upravit, smazat":
    "Vlastné situácie od rodičov — vytvoriť, upraviť, zmazať",
  "Jak Bezpečně se Samem funguje — pro děti i rodiče. Vyber kategorii.":
    "Ako Bezpečne so Samom funguje — pre deti aj rodičov. Vyber kategóriu.",
  "Co je Bezpečně se Samem, jak hrát, tísňová čísla":
    "Čo je Bezpečne so Samom, ako hrať, tiesňové čísla",
  "Odznaky jsou za odvahu trénovat — ne za výkon. Získáš je za to, že trénuješ, ne za to, že jsi bez chyby.":
    "Odznaky sú za odvahu trénovať — nie za výkon. Získaš ich za to, že trénuješ, nie za to, že si bez chyby.",
  "Máš jich": "Máš ich",
  "Dokonči svůj první tréninkový hovor.": "Dokonči svoj prvý tréningový hovor.",
  "Děkujeme! Zpráva je odeslaná, ozveme se na zadaný e-mail.":
    "Ďakujeme! Správa je odoslaná, ozveme sa na zadaný e-mail.",
  "E-mail použijeme jen na odpověď. Po vyřízení zprávy ho smažeme.":
    "E-mail použijeme len na odpoveď. Po vybavení správy ho zmažeme.",
  "Odesílám…": "Odosielam…",
  "Odeslat zprávu": "Odoslať správu",
  "Zkusit odeslat znovu": "Skúsiť odoslať znova",
  "Odeslání se teď nepovedlo — server není dostupný. Zprávu jsme uložili do tohoto zařízení, nic se neztratilo.":
    "Odoslanie sa teraz nepodarilo — server nie je dostupný. Správu sme uložili do tohto zariadenia, nič sa nestratilo.",
  "Zprávu se nepodařilo odeslat — zkontroluj vyplnění a zkus to znovu.":
    "Správu sa nepodarilo odoslať — skontroluj vyplnenie a skús to znova.",
  "Třeba Jana": "Napríklad Jana",
  "Kategorie": "Kategória",
  // 1.18.22 UX opravy.
  "Jen trénink": "Len tréning",
  "Hlas": "Hlas",
  "Přečíst otázku": "Prečítať otázku",
  "Další trénink": "Ďalší tréning",
  "O písničce": "O pesničke",
  "Text písně a o písničce": "Text piesne a o pesničke",
  "Změna se hned ukáže i uloží pro toto dítě": "Zmena sa hneď ukáže aj uloží pre toto dieťa",
  "Co vánoční vzhled dělá": "Čo vianočný vzhľad robí",
  "K čemu adresa slouží": "Na čo adresa slúži",
  "Anonymní součty běží všem bez souhlasu; otisk IP jen se souhlasem": "Anonymné súčty bežia všetkým bez súhlasu; odtlačok IP len so súhlasom",
  "Podrobnosti o statistikách a otisku IP": "Podrobnosti o štatistikách a odtlačku IP",
  "Jak automatické aktualizace fungují": "Ako automatické aktualizácie fungujú",
  "Starší verze": "Staršie verzie",
  "Skrýt starší verze": "Skryť staršie verzie",
  "Témata níže se rozbalují ťuknutím": "Témy nižšie sa rozbaľujú ťuknutím",
  "Otevřít přehled poskytovatelů v nastavení": "Otvoriť prehľad poskytovateľov v nastavení",
};

/** Slovník slov cs → sk (malá písmena; velká se odvodí). */
export const WORDS_SK: Record<string, string> = {
  "nevím": "neviem", "slyším": "počujem", "dělat": "robiť",
  "pomůže": "pomôže", "dokud": "kým", "říkej": "hovor",
  a: "a", aby: "aby", adresa: "adresa",
  adresu: "adresu", adresy: "adresy", ai: "AI",
  ale: "ale", alergická: "alergická", alergie: "alergia",
  ani: "ani", ano: "áno", aplikace: "aplikácia",
  aplikaci: "aplikáciu", aplikace_: "aplikácie", asi: "asi",
  až: "až", bez: "bez", bezpečí: "bezpečie",
  bezpečná: "bezpečná", bezpečné: "bezpečné", bezpečně: "bezpečne",
  bezpečnosti: "bezpečnosti", bezpečnost: "bezpečnosť", bezplatná: "bezplatná",
  bezvědomí: "bezvedomie", během: "počas", bolest: "bolesť",
  bolí: "bolí", bouřka: "búrka", bouřce: "búrke",
  bude: "bude", budeš: "budeš", budou: "budú",
  byl: "bol", byla: "bola", byli: "boli",
  bylo: "bolo", bytě: "byte", být: "byť",
  celý: "celý", celou: "celú", celé: "celé",
  číslo: "číslo", čísla: "čísla", čísle: "čísle",
  číselník: "číselník", cizí: "cudzí", cizího: "cudzieho",
  cizím: "cudzím", cizímu: "cudziemu", co: "čo",
  člověk: "človek", člověka: "človeka", člověku: "človeku",
  člověkem: "človekom", člověk_: "človek", další: "ďalší",
  další_: "ďalšie", dát: "dať", děti: "deti",
  dětem: "deťom", dítě: "dieťa", dítěte: "dieťaťa",
  dítěti: "dieťaťu", děti_: "deti", děkuji: "ďakujem",
  den: "deň", dne: "dňa", dnes: "dnes",
  do: "do", dobře: "dobre", dobrý: "dobrý",
  doma: "doma", domov: "domov", domů: "domov",
  doprava: "doprava", dopravní: "dopravná", dospělý: "dospelý",
  dospělého: "dospelého", dospělému: "dospelému", dospělým: "dospelým",
  dospělí: "dospelí", dveře: "dvere", dveří: "dverí",
  dvě: "dve", dva: "dva", dýchá: "dýcha",
  dýchání: "dýchanie", dusí: "dusí", důvodu: "dôvodu",
  důvod: "dôvod", elektřina: "elektrina", elektřiny: "elektriny",
  funguje: "funguje", hasiči: "hasiči", hasič: "hasič",
  hasičů: "hasičov", hlas: "hlas", hlasu: "hlasu",
  hlasem: "hlasom", hlasové: "hlasové", hlavní: "hlavný",
  hledat: "hľadať", hned: "hneď", hodně: "veľa",
  hovor: "hovor", hovoru: "hovoru", hoří: "horí",
  hra: "hra", hrudník: "hrudník", hvězdičky: "hviezdičky",
  hvězdička: "hviezdička", hvězdičku: "hviezdičku", i: "i",
  ihned: "ihneď", ilustrace: "ilustrácia", informace: "informácie",
  jak: "ako", jako: "ako", jaké: "aké",
  jakou: "akú", jaký: "aký", je: "je",
  jeden: "jeden", jedna: "jedna", jedno: "jedno",
  jeho: "jeho", její: "jej", jejich: "ich",
  jen: "len", ještě: "ešte", jestli: "či",
  jsi: "si", jsem: "som", jsme: "sme",
  jste: "ste", jsou: "sú", jít: "ísť",
  jdi: "choď", jde: "ide", jdu: "idem",
  jmenuje: "volá", jméno: "meno", jména: "mena",
  kam: "kam", kapesník: "vreckovka", každý: "každý",
  každá: "každá", každé: "každé", kde: "kde",
  když: "keď", klidně: "pokojne", klidný: "pokojný",
  klidném: "pokojnom", klidná: "pokojná", klidné: "pokojné",
  klíč: "kľúč", klíče: "kľúča", kolem: "okolo",
  kolik: "koľko", konzultant: "konzultant", konzultantem: "konzultantom",
  kousnutí: "uhryznutie", kousl: "uhryzol", krev: "krv",
  krve: "krvi", krvácí: "krváca", krvácení: "krvácanie",
  který: "ktorý", která: "ktorá", které: "ktoré",
  kterou: "ktorú", kvůli: "kvôli", lék: "liek",
  lékař: "lekár", lékaře: "lekára", lidé: "ľudia",
  lidem: "ľuďom", lidi: "ľudí", linka: "linka",
  linku: "linku", linky: "linky", linkou: "linkou",
  mám: "mám", máš: "máš", má: "má",
  máte: "máte", mají: "majú", město: "mesto",
  města: "mesta", městě: "meste", místo: "miesto",
  místa: "miesta", místě: "mieste", mluví: "hovorí",
  mluvit: "hovoriť", mluv: "hovor", může: "môže",
  můžeš: "môžeš", můžeme: "môžeme", můžete: "môžete",
  můžou: "môžu", může_: "môže", muž: "muž",
  muže: "muža", na: "na", nad: "nad",
  najdi: "nájdi", najít: "nájsť", například: "napríklad",
  nastavení: "nastavenia", nastavení_: "nastavení", nastavený: "nastavený",
  ne: "nie", nebo: "alebo", nech: "nechaj",
  necháš: "necháš", nechceš: "nechceš", nechci: "nechcem",
  něco: "niečo", něcoho: "niečoho", nedýchá: "nedýcha",
  nejdřív: "najprv", někde: "niekde", někdo: "niekto",
  někoho: "niekoho", někomu: "niekomu", někým: "niekým",
  někteří: "niektorí", není: "nie je", nejsou: "nie sú",
  nemůže: "nemôže", nemůžeš: "nemôžeš", nemám: "nemám",
  nemáš: "nemáš", nereaguje: "nereaguje", nesmí: "nesmie",
  nesmíš: "nesmieš", než: "než", nic: "nič",
  nikdo: "nikto", nikam: "nikam", nikdy: "nikdy",
  nízký: "nízky", noha: "noha", nohu: "nohu",
  nohy: "nohy", nové: "nové", nový: "nový",
  nová: "nová", nyní: "teraz", o: "o",
  občas: "občas", obrázek: "obrázok", obrázku: "obrázku",
  od: "od", odpověď: "odpoveď", odpovědi: "odpovede",
  odpovědět: "odpovedať", odpověz: "odpovedz", odkud: "odkiaľ",
  odvoz: "odvoz", odveze: "odvezie", okno: "okno",
  okna: "okná", okolo: "okolo", on: "on",
  ona: "ona", oni: "oni", ony: "ony",
  otrava: "otrava", otravy: "otravy", otevřít: "otvoriť",
  otevři: "otvor", pak: "potom", pamatuj: "pamätaj",
  paní: "pani", pán: "pán", pěkně: "pekne",
  píše: "píše", po: "po", pod: "pod",
  podle: "podľa", pokud: "ak", policie: "polícia",
  policista: "policajt", policistka: "policajtka", pomoci: "pomoci",
  pomoc: "pomoc", pomocí: "pomocou",
  popálenina: "popálenina", popsat: "opísať", popiš: "opíš",
  poslechnout: "vypočuť", poslouchej: "počúvaj", poslouchat: "počúvať",
  potom: "potom", povodeň: "povodeň", požár: "požiar",
  požáru: "požiari", práce: "práca", praskla: "praskla",
  právě: "práve", pravidla: "pravidlá", pro: "pre",
  proč: "prečo", protože: "pretože", prosím: "prosím",
  první: "prvý", prvního: "prvého", před: "pred",
  předčítání: "predčítanie", přečíst: "prečítať", přečte: "prečíta",
  přes: "cez", přesně: "presne", při: "pri",
  příběh: "príbeh", příběhy: "príbehy", příště: "nabudúce",
  příklad: "príklad", přivolal: "privolal", přivolat: "privolať",
  půjdu: "pôjdem", pustit: "pustiť", rána: "rana",
  ránu: "ranu", rány: "rany", reakce: "reakcia",
  režim: "režim", režimu: "režime", rodič: "rodič",
  rodiče: "rodičia", rodičů: "rodičov", rodičům: "rodičom",
  rodičovská: "rodičovská", rodičovské: "rodičovskej", rok: "rok",
  roky: "roky", rozumím: "rozumiem", rozumíš: "rozumieš",
  ruka: "ruka", ruku: "ruku", ruky: "ruky",
  ruce: "ruke", rychle: "rýchlo", rychlost: "rýchlosť",
  sám: "sám", sama: "sama", sami: "sami",
  scénář: "scenár", scénáře: "scenáre", scénářů: "scenárov",
  scénářích: "scenároch", situace: "situácia", situaci: "situáciu",
  situací: "situácií", situace_: "situácie", sklo: "sklo",
  skoro: "skoro", skutečné: "skutočné", skutečně: "skutočne",
  slyšíš: "počuješ", slyšet: "počuť", smí: "smie",
  smíš: "smieš", snaž: "snaž", souhlas: "súhlas",
  souhlasu: "súhlasu", spadl: "spadol", spadla: "spadla",
  spadlo: "spadlo", správně: "správne", správná: "správna",
  správné: "správne", s: "s", se: "sa",
  si: "si", státní: "štátny", stát: "štát",
  státě: "štáte", stojí: "stojí", stojíš: "stojíš",
  strach: "strach", student: "študent", studenti: "študenti",
  studenty: "študentov", studenou: "studenou", super: "super",
  svoje: "svoje", svou: "svoju", svůj: "svoj",
  svoje_: "svoje", škola: "škola", školy: "školy",
  škole: "škole", šikana: "šikana", šikany: "šikany",
  ta: "tá", tahák: "ťahák", taháku: "ťaháku",
  tak: "tak", také: "tiež", taky: "tiež",
  tam: "tam", teď: "teraz", telefon: "telefón",
  telefonu: "telefónu", telefonem: "telefónom", ten: "ten",
  tento: "tento", této: "tejto", tísňová: "tiesňová",
  tísňové: "tiesňové", tísňovou: "tiesňovú", tísňových: "tiesňových",
  to: "to", toho: "toho", tohle: "toto",
  tohle_: "toto", tom: "tom", tomu: "tomu",
  topí: "topí", trochu: "trochu", trénink: "tréning",
  tréninku: "tréningu", trénink_: "tréning", trénovat: "trénovať",
  třese: "trasie", třást: "triasť", tu: "tu",
  tady: "tu", ty: "ty", tvá: "tvoja",
  tvé: "tvoje", tvůj: "tvoj", tvoje: "tvoje",
  tvoji: "tvoji", u: "pri", ubližuje: "ubližuje",
  ubližují: "ubližujú", ubližovat: "ubližovať", učitel: "učiteľ",
  učitele: "učiteľa", ulice: "ulica", ulici: "ulicu",
  ulice_: "ulice", umí: "vie", umíš: "vieš",
  umět: "vedieť", uprostřed: "uprostred", úraz: "úraz",
  úrazu: "úrazu", ústa: "ústa", ústům: "ústam",
  úst: "úst", uvnitř: "vnútri", už: "už",
  v: "v", vážný: "vážny", vážně: "vážne",
  ve: "vo", vedle: "vedľa", ven: "von",
  venku: "vonku", veselý: "veselý", veselé: "veselé",
  věc: "vec", věci: "veci", věcí: "vecí",
  vědomí: "vedomie", věk: "vek", věku: "veku",
  věta: "veta", větu: "vetu", věty: "vety",
  větší: "väčší", větší_: "väčšie", víc: "viac",
  více: "viac", vidíš: "vidíš", vidět: "vidieť",
  vlastní: "vlastný", vlastní_: "vlastné", vloupání: "vlámanie",
  voda: "voda", vody: "vody", vodě: "vode",
  vodou: "vodou", volat: "volať", volej: "volaj",
  volání: "volanie", volá: "volá", voláš: "voláš",
  volám: "volám", volají: "volajú", volně: "voľne",
  volný: "voľný", volného: "voľného", volném: "voľnom",
  volání_: "volania", vrátit: "vrátiť", vrátiš: "vrátiš",
  vrátí: "vráti", všechno: "všetko", všichni: "všetci",
  všechny: "všetky", všech: "všetkých", výběr: "výber",
  vybrat: "vybrať", vyber: "vyber", vybereš: "vyberieš",
  výborně: "výborne", výška: "výška", výšky: "výšky",
  výšce: "výške", vzít: "vziať", vždy: "vždy",
  vždycky: "vždy", z: "z", za: "za",
  začátek: "začiatok", začátku: "začiatku", začít: "začať",
  začíná: "začína", zadat: "zadať", zachránit: "zachrániť",
  záchranka: "záchranka", záchranky: "záchranky", záchranář: "záchranár",
  záchranáři: "záchranári", záchranné: "záchranné", záchranných: "záchranných",
  zajít: "zájsť", zamknout: "zamknúť", zamkni: "zamkni",
  zamčený: "zamknutý", zápach: "zápach", zápachu: "zápachu",
  zapnutý: "zapnutý", zapnuté: "zapnuté", zapnout: "zapnúť",
  zapni: "zapni", zatím: "zatiaľ", zavolat: "zavolať",
  zavolej: "zavolaj", zavolal: "zavolal", zavoláš: "zavoláš",
  zavolá: "zavolá", zdravý: "zdravý", zdraví: "zdravie",
  zdravotnice: "zdravotníčka", zranil: "zranil", zraněný: "zranený",
  zranění: "zranenie", zraněných: "zranených", zlomenina: "zlomenina",
  zlomeniny: "zlomeniny", zlomit: "zlomiť", zkus: "skús",
  zkusit: "skúsiť", zkusíš: "skúsiš", znám: "poznám",
  znáš: "poznáš", znát: "poznať", známý: "známy",
  znovu: "znova", zpět: "späť", zpátky: "späť",
  zůstaň: "zostaň", zůstat: "zostať", zůstanu: "zostanem",
  zůstaneš: "zostaneš", zůstává: "zostáva", zůstávají: "zostávajú",
  záchvat: "záchvat", záchvatu: "záchvatu", zvířete: "zvierata",
  zvíře: "zviera", zvířetem: "zvieratom", zvířata: "zvieratá",
  život: "život", života: "života", žít: "žiť",
  žena: "žena", ženy: "ženy", ženu: "ženu",
  ženský: "ženský", mužský: "mužský", dál: "ďalej", hledej: "hľadaj", pryč: "preč", zvládl: "zvládol", zvládla: "zvládla", rozhlédni: "rozhliadni", pozadí: "pozadia", neotvírej: "neotváraj", počkej: "počkaj", chvíli: "chvíľu", podívej: "pozri", uloženo: "uložené", smazat: "zmazať", opravdu: "naozaj", nechat: "nechať", chybí: "chýba", zapnutá: "zapnutá", žebřík: "rebrík",
  žebříku: "rebríka", číslo_: "čísla", čísly: "číslami",
  číst: "čítať", čte: "číta", čteš: "čítaš",
  člověk__: "človek", červené: "červené", červená: "červená",
  červené_: "červené", černý: "čierny", čas: "čas",
  času: "času", často: "často", časté: "časté",
  část: "časť", části: "časti", čeká: "čaká",
  čekají: "čakajú", čekat: "čakať", čekej: "čakaj",
  čekám: "čakám", čekáš: "čakáš", česky: "česky",
  český: "český", česká: "česká", české: "české",
  čeština: "čeština", češtiny: "češtiny", češtině: "češtine",
  šla: "išla", šel: "išiel", šli: "išli",
  říct: "povedať", řekni: "povedz", řekneš: "povieš",
  řekne: "povie", řeknou: "povedia", říkám: "hovorím",
  říkáš: "hovoríš", říká: "hovorí", říkat: "hovoriť",
  řekl: "povedal", řekla: "povedala", bezpečím: "bezpečím",
  nechoď: "nechoď", nechoďte: "nechoďte", nesedej: "nesadaj",
  nesahaj: "nesiahaj", nesahej: "nesiahaj", sahat: "siahať",
  dotýkat: "dotýkať", nedotýkej: "nedotýkaj", otevřené: "otvorené",
  otevřený: "otvorený", zavřený: "zatvorený", zavři: "zatvor",
  zavřít: "zatvoriť", dveřmi: "dverami", dveřím: "dverám",
  okny: "oknami", místnosti: "miestnosti", místnost: "miestnosť",
  pokoji: "izbe", pokoj: "izba", pokoje: "izby",
  kuchyni: "kuchyni", kuchyně: "kuchyňa", zahradě: "záhrade",
  zahrada: "záhrada", parku: "parku", park: "park",
  obchodu: "obchodu", obchod: "obchod", hřiště: "ihrisko",
  hřišti: "ihrisku", rybníka: "rybníka", rybník: "rybník",
  břehu: "brehu", břeh: "breh", stromu: "stromu",
  strom: "strom", auta: "auta", auto: "auto",
  autu: "autu", autem: "autom", autě: "aute",
  chodníku: "chodníku", chodník: "chodník", silnici: "ceste",
  silnice: "cesta", silnicí: "cestou", nehoda: "nehoda",
  nehody: "nehody", nehodě: "nehode", cyklista: "cyklista",
  řidič: "vodič", řidiče: "vodiča", plyn: "plyn",
  plynu: "plynu", kouř: "dym", kouře: "dymu",
  oheň: "oheň", ohně: "ohňa", plameny: "plamene",
  hořet: "horieť", hořelo: "horelo", pálí: "páli",
  pálit: "páliť", horká: "horúca", horké: "horúce",
  horký: "horúci", studená: "studená", studené: "studené",
  chladit: "chladiť", chlaď: "chlaď", konvice: "kanvica",
  konvici: "kanvicu", sporák: "sporák", nůž: "nôž",
  nože: "noža", nožem: "nožom", střep: "črep",
  střepem: "črepom", střepy: "črepy", prst: "prst",
  prstu: "prsta", prsty: "prsty", skvrny: "škvrny",
  skvrna: "škvrna", tváři: "tvári", tvář: "tvár",
  oříšky: "oriešky", oříšek: "oriešok", jídlo: "jedlo",
  jídla: "jedla", jedl: "jedol", jedla: "jedla",
  snědl: "zjedol", snědla: "zjedla", vypil: "vypil",
  vypila: "vypila", napil: "napil", napila: "napila",
  láhev: "fľaša", láhve: "fľaše", čisticí: "čistiaci",
  čisticího: "čistiaceho", prostředek: "prostriedok", prostředku: "prostriedku",
  zvrací: "zvracia", zvracet: "vracať", kašle: "kašle",
  kašel: "kašeľ", kašlat: "kašľať", zaskočilo: "zaskočilo",
  zaskočila: "zaskočila", krk: "krk", krku: "krku",
  ústa_: "ústa", dech: "dych", dechu: "dychu",
  vzduch: "vzduch", vzduchu: "vzduchu", vědomím: "vedomím",
  vědomí_: "vedomia", reaguje: "reaguje", reagovat: "reagovať",
  hýbe: "hýbe", hýbat: "hýbať", nehýbe: "nehýbe",
  pohybuje: "pohybuje", leží: "leží", ležet: "ležať",
  sedí: "sedí", sedět: "sedieť", sedni: "sadni",
  stoupnout: "postaviť", vstaň: "vstaň", omdlel: "odpadol",
  omdlela: "odpadla", nemocný: "chorý", nemocná: "chorá",
  nemoc: "choroba", špatně: "zle", špatný: "zlý",
  špatná: "zlá", špatné: "zlé", dobře_: "dobre",
  lepší: "lepší", nejlepší: "najlepší", horší: "horší",
  malý: "malý", malá: "malá", malé: "malé",
  velký: "veľký", velká: "veľká", velké: "veľké",
  nový_: "nový", stará: "stará", starý: "starý",
  staré: "staré", mladý: "mladý", silný: "silný",
  silná: "silná", silné: "silné", slabý: "slabý",
  rychlý: "rýchly", rychlá: "rýchla", pomalý: "pomalý",
  pomalu: "pomaly", pomalá: "pomalá", normální: "normálny",
  normálně: "normálne", jiný: "iný", jiná: "iná",
  jiné: "iné", jiného: "iného", jiném: "inom",
  další__: "ďalšie", ostatní: "ostatní", ostatní_: "ostatné",
  první_: "prvé", druhý: "druhý", třetí: "tretí",
  čtvrtý: "štvrtý", pátý: "piaty", šestý: "šiesty",
  sedmý: "siedmy", osmý: "ôsmy", devátý: "deviaty",
  desátý: "desiaty",
  // 1.18.18 (VIEW-117 až 120, APP-139): tvary z doložených chyb.
  já: "ja", klidu: "pokoji", skutečná: "skutočná",
  přihlášení: "prihlásenie", registrace: "registrácia",
  registraci: "registráciu", zkusíme: "skúsime",
  ztratil: "stratil", nemůžu: "nemôžem", známého: "známeho",
  srazilo: "zrazilo", hodnocení: "hodnotenie",
  dovnitř: "dovnútra", nahoru: "hore", výtahem: "výťahom",
  nejezdi: "nejazdi", zvenku: "zvonku",
  nezavěšuj: "nezavesuj", neřekne: "nepovie",
  uslyšíš: "počuješ", pípnutí: "pípnutie", doopravdy: "naozaj",
  chci: "chcem", hrát: "hrať", vypnutý: "vypnutý",
  přehledy: "prehľady", přehled: "prehľad", vytvořit: "vytvoriť",
  míru: "mieru", svému: "svojmu", podmínky: "podmienky",
  obou: "oboch", jazycích: "jazykoch", stejná: "rovnaká",
  téhle: "tejto", nevracej: "nevracaj", oken: "okien",
  zásuvek: "zásuviek", míst: "miest", sklepa: "pivnice",
  cvičení: "cvičenie", sebou: "sebou",
  // 1.18.21: doložené hybridy + běžné tvary.
  tě: "ťa", témata: "témy", témat: "tém", tématu: "téme",
  tématem: "témou", výuky: "výučby", výuka: "výučba", výuce: "výučbe",
  výuku: "výučbu", znaků: "znakov", znak: "znak", znaky: "znaky",
  našel: "našiel", našla: "našla", našli: "našli", jinak: "inak",
  nemůžeme: "nemôžeme", nemůžete: "nemôžete", verze: "verzia",
  verzi: "verzii", přečtěte: "prečítajte", přečteš: "prečítaš",
  zadej: "zadaj", zadejte: "zadajte", zadáš: "zadáš", zadat_: "zadať",
  tahle: "táto", zbývají: "zostávajú",
  zbývá: "zostáva", zbývající: "zostávajúce", krátké: "krátke",
  krátká: "krátka", krátký: "krátky", krátkou: "krátkou",
  krátce: "krátko", pauzy: "prestávky", pauza: "prestávka",
  důležitá: "dôležitá", důležité: "dôležité", důležitý: "dôležitý",
  důležitých: "dôležitých", důležitým: "dôležitým",
  nejdůležitější: "najdôležitejšie", skutečném: "skutočnom",
  skutečný: "skutočný", skutečnou: "skutočnú", skutečných: "skutočných",
  voláním: "volaním", výchozí: "predvolený", výchozí_: "predvolené",
  ukazují: "ukazujú", ukazuje: "ukazuje",
  zapnuté_: "zapnuté", vypnutá: "vypnutá", schovaná: "skrytá",
  schované: "skryté", zůstanou: "zostanú", zamčené: "zamknuté",
  současný: "súčasný", současného: "súčasného",
  chybu: "chybu", dotaz: "otázka", nápad: "nápad", zlepšit: "zlepšiť",
  napiš: "napíš", napíšeš: "napíšeš", odpovíme: "odpovieme",
  odpoví: "odpovie", nepovinné: "nepovinné", povinný: "povinný",
  povinná: "povinná", povinné: "povinné", zpráva: "správa",
  zprávu: "správu", zprávy: "správy", zprávě: "správe",
  podnět: "podnet", podněty: "podnety", podnětu: "podnetu",
  podnětů: "podnetov", nového: "nového", novém: "novom",
  obrazovky: "obrazovky", obrazovka: "obrazovka", obrazovce: "obrazovke",
  nápověda: "pomoc", nápovědy: "pomoci", nápovědu: "pomoc",
  pokračovat: "pokračovať", pokračuj: "pokračuj", hotovo: "hotovo",
  hotový: "hotový", hotová: "hotová", hotové: "hotové",
  děkujeme: "ďakujeme", zkuste: "skúste", zkontroluj: "skontroluj",
  zkontrolujte: "skontrolujte", odeslat: "odoslať", odesílám: "odosielam",
  odeslaná: "odoslaná", odeslané: "odoslané", vyřízení: "vybavenie",
  smažeme: "zmažeme", ztratilo: "stratilo", dostupný: "dostupný",
  dostupná: "dostupná", dostupné: "dostupné", kategorie: "kategória",
  kategorii: "kategóriu", kategoriemi: "kategóriami", třeba: "napríklad",
  například_: "napríklad", studentů: "študentov",
  let: "rokov", roku: "roku", letech: "rokoch", anonymní: "anonymná",
  anonymně: "anonymne", zdarma: "zadarmo", nonstop: "nonstop",
  konzultant_: "konzultant", dospělé: "dospelí", dospělým_: "dospelým",
  rodičovská_: "rodičovská", česká_: "česká", českou: "českú",
  české_: "české", česky_: "po česky", slovensky: "po slovensky",
  písničky: "pesničky", písnička: "pesnička", písničku: "pesničku",
  zpěvem: "spevom", zpěv: "spev", poslechni: "vypočuj",
  pomáhají: "pomáhajú", pomáhá: "pomáha", pomáhám: "pomáham",
  známek: "známok", spěchu: "zhonu", spěch: "zhon",
  klidně_: "pokojne", linek: "liniek", linkách: "linkách",
  tísňovým: "tiesňovým",
  odznaky: "odznaky", odznak: "odznak", odznaků: "odznakov",
  odvahu: "odvahu", výkon: "výkon", získáš: "získaš",
  dokonči: "dokonči", dokončit: "dokončiť", tréninkový: "tréningový",
  tréninkového: "tréningového", tréninkové: "tréningové",
  svoji: "svoji",
  nebezpečí: "nebezpečenstvo", nebezpečí_: "nebezpečenstva",
  ubližuje_: "ubližuje", právě_: "práve", teď_: "teraz",
  "Další učení, písničky, nápověda a nastavení": "Ďalšie učenie, pesničky, pomoc a nastavenia",
  "Další učení, nápověda a nastavení": "Ďalšie učenie, pomoc a nastavenia",
  "Učení a zábava": "Učenie a zábava",
  "Učení": "Učenie",
  "Zábava": "Zábava",
  "Pro rodiče — za PINem": "Pre rodičov — za PINom",
  "Další učení, nápověda a nastavení. Citlivé věci pro rodiče jsou za PINem.": "Ďalšie učenie, pomoc a nastavenia. Citlivé veci pre rodičov sú za PINom.",
  "Vyber kategorii — nastavení není rozbalené celé najednou.": "Vyber kategóriu — nastavenia nie sú rozbalené celé naraz.",
  "Zvuk a jazyk": "Zvuk a jazyk",
  "Za PINem rodiče": "Za PINom rodiča",

};

function applyCase(source: string, translated: string): string {
  if (!source) return translated;
  if (source === source.toUpperCase() && source !== source.toLowerCase()) {
    return translated.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase()) {
    return translated[0].toUpperCase() + translated.slice(1);
  }
  return translated;
}

/** Pravidelné hláskové rozdíly pro slova mimo slovník. */
function ruleTranslate(word: string): string {
  let w = word;
  w = w.replace(/ř/g, "r").replace(/Ř/g, "R");
  w = w.replace(/ě/g, "e").replace(/Ě/g, "E");
  w = w.replace(/ů/g, "ú").replace(/Ů/g, "Ú");
  // mě/mně → me, bě → be, pě → pe, vě → ve (po slovníku jen zbytky)
  w = w.replace(/mě/g, "me").replace(/Mě/g, "Me");
  w = w.replace(/bě/g, "be").replace(/Bě/g, "Be");
  w = w.replace(/pě/g, "pe").replace(/Pě/g, "Pe");
  w = w.replace(/vě/g, "ve").replace(/Vě/g, "Ve");
  // koncovky -ou → -ú (jsou→sú řeší slovník; tady např. „celou" řeší slovník)
  if (/ou$/.test(w) && w.length > 3) w = w.slice(0, -2) + "ú";
  if (/Ou$/.test(w) && w.length > 3) w = w.slice(0, -2) + "Ú";
  return w;
}

const PHRASE_KEYS = Object.keys(PHRASES_SK).sort((a, b) => b.length - a.length);

/**
 * Fráze se nahrazují jen na hranicích slov (1.18.18, VIEW-119/120):
 * dřív prostý split/join přepisoval i vnitřek jiných slov —
 * fráze „Ne" → „Nie" tak z „Nejdřív" udělala „Niejdrív"
 * a z „Nezavěšuj" „Niezavešuj". Regex se kompiluje jednou
 * pro každou frázi a použije se jen když je fráze v textu
 * obsažená (includes níže), takže se nic nekompiluje znovu
 * při každém překladu.
 */
const PHRASE_REGEXES = new Map<string, RegExp>(
  PHRASE_KEYS.map((key) => [
    key,
    new RegExp(
      String.raw`(?<![\p{L}])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\p{L}])`,
      "gu",
    ),
  ]),
);

/**
 * Cache překladů (1.18.8): DOM vrstva překládá při každé mutaci,
 * stejné texty se opakují (nadpisy, tlačítka, titulky). Slovník
 * frází je předpočítaný jednou (PHRASE_KEYS) a fráze se nahrazují
 * jen když jsou v textu obsažené (includes před split/join) —
 * žádné regexe se nekompilují znovu. Cache je omezená, výstup
 * je totožný s nekešovaným překladem.
 */
const TRANSLATE_CACHE = new Map<string, string>();
const TRANSLATE_CACHE_LIMIT = 2000;

/** Přeloží český text do slovenštiny. Čísla a {ADDR} nemění. */
export function translateSk(text: string): string {
  if (!text) return text;
  const cached = TRANSLATE_CACHE.get(text);
  if (cached !== undefined) return cached;
  let out = text;
  /* Přeložené fráze se před slovníkem slov schovají za placeholder
     (1.18.18): jinak slovník přepisoval i slovenský výstup fráze —
     „V pokoji" (z „V klidu") se přes české „pokoji" = izbe
     změnilo na „V izbe". Placeholder není písmeno, takže ho
     slovníkový průchod nechá být, a na konci se vrátí zpět. */
  const phraseHits: string[] = [];
  for (const key of PHRASE_KEYS) {
    if (out.includes(key)) {
      out = out.replace(PHRASE_REGEXES.get(key) as RegExp, () => {
        phraseHits.push(PHRASES_SK[key]);
        return `\uE000${phraseHits.length - 1}\uE001`;
      });
    }
  }
  out = out.replace(/[\p{L}][\p{L}'’-]*/gu, (word) => {
    const lower = word.toLowerCase();
    const hit = WORDS_SK[lower];
    if (hit) return applyCase(word, hit);
    return ruleTranslate(word);
  });
  /* Pojistka (1.20.1 QA): slovník mění „slovensky" na „po
     slovensky", takže text, který už „po slovensky" obsahuje
     (hotový slovenský popisek), nesmí skončit jako „po po
     slovensky". Zdvojené „po" se sjednotí na jedno. */
  out = out.replace(/\b(po)\s+po\s+(slovensky|česky)\b/gi, "$1 $2");
  out = out.replace(/\uE000(\d+)\uE001/g, (_, index: string) => phraseHits[Number(index)]);
  if (TRANSLATE_CACHE.size >= TRANSLATE_CACHE_LIMIT) TRANSLATE_CACHE.clear();
  TRANSLATE_CACHE.set(text, out);
  return out;
}

/** Přeloží podle zvoleného jazyka (cs = beze změny). */
export function localize(text: string, language: AppLanguage | undefined): string {
  return language === "sk" ? translateSk(text) : text;
}

/**
 * DOM vrstva: přeloží viditelné texty a přístupnostní atributy.
 * Přeskakuje vstupy, textarea, script/style a [data-no-translate].
 * Vrací funkci pro odpojení pozorovatele. V češtině se nevolá.
 */
export function applySlovakToDom(root: ParentNode = document.body): () => void {
  // 1.18.21: i titulek stránky a jazyk dokumentu jsou slovensky
  // (dřív zůstával český <title> i lang="cs" při lang=sk).
  if (typeof document !== "undefined") {
    document.documentElement.lang = "sk";
    if (document.title) document.title = translateSk(document.title);
  }
  const ATTRS = ["aria-label", "title", "placeholder", "alt"];
  const translateNode = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement;
      if (!parent || parent.closest("[data-no-translate], script, style, textarea")) return;
      const original = node.nodeValue ?? "";
      if (!/[\p{L}]/u.test(original)) return;
      const translated = translateSk(original);
      if (translated !== original) node.nodeValue = translated;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el.closest("[data-no-translate]")) return;
    for (const attr of ATTRS) {
      const value = el.getAttribute(attr);
      if (value && /[\p{L}]/u.test(value)) {
        const translated = translateSk(value);
        if (translated !== value) el.setAttribute(attr, translated);
      }
    }
    node.childNodes.forEach(translateNode);
  };
  translateNode(root as unknown as Node);
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "characterData") translateNode(m.target);
      m.addedNodes.forEach(translateNode);
    }
  });
  observer.observe(root as unknown as Node, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
