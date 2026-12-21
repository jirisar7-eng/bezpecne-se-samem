/**
 * Naučné moduly 1.20.0 (návrh kap. 11): první tři bezpečnostní
 * A. Co řeknu dispečerovi, B. Bezpečí doma,
 * C. Pocity a pomoc — a tři bezpečná
 * prioritní témata z katalogu (topicCatalog.ts) bez odborného
 * postupu: D. Čísla a tvary, E. Příroda a počasí,
 * F. Můj den a hodiny.
 *
 * Obsah čeká na odbornou revizi (speciální pedagogika / vývojová
 * psychologie, HZS, psychologie) a tak je označený v datech
 * i v rozhraní. Zásady: obecné osoby (žádný konkrétní člen
 * rodiny), simulace nikdy netvrdí, že je pomoc na cestě, max. 3 odpovědi
 * + „Nevím", žádný časový tlak, Linka bezpečí 116 111 jen jako
 * informace (ne volatelné číslo), žádná terapie ani diagnóza.
 * Texty jsou v neutrálním tvaru, aby seděly dětem i dospělým
 * bez zdětinštění; SK překlad je součástí dat (pole `sk`).
 */

import type { LearningModule, LocalizedText } from "../lib/learning";

const L = (cs: string, sk: string): LocalizedText => ({ cs, sk });

const REVIEW_NOTE = L(
  "Obsah čeká na odbornou revizi.",
  "Obsah čaká na odbornú revíziu.",
);

const ALL_MODES = ["preschool", "school", "simple", "adult", "senior"] as const;

export const LEARNING_MODULES: LearningModule[] = [
  {
    id: "prvni-veta",
    world: "bezpecnost-a-pomoc",
    icon: "☎",
    title: L("Co řeknu dispečerovi", "Čo poviem dispečerovi"),
    subtitle: L(
      "Promluvit po pozdravu, říct co se stalo a kde.",
      "Prehovoriť po pozdrave, povedať čo sa stalo a kde.",
    ),
    goal: L(
      "Cíl: po pozdravu dispečera promluvit, říct co se stalo a kde. Klidně a bez spěchu — dispečer se ptá dál a pomáhá.",
      "Cieľ: po pozdrave dispečera prehovoriť, povedať čo sa stalo a kde. Pokojne a bez náhlenia — dispečer sa pýta ďalej a pomáha.",
    ),
    ageHint: L(
      "Obrázková volba s dospělým obvykle od 3 let, samostatně obvykle od 6 let. Horní věková hranice není.",
      "Obrázková voľba s dospelým zvyčajne od 3 rokov, samostatne zvyčajne od 6 rokov. Horná veková hranica nie je.",
    ),
    adultNote: L(
      "Nácvik první věty pomáhá i dospělým: krátce říct, co se stalo a kde, a pak odpovídat na otázky dispečera. Jde o trénink, ne o skutečný hovor.",
      "Nácvik prvej vety pomáha aj dospelým: krátko povedať, čo sa stalo a kde, a potom odpovedať na otázky dispečera. Ide o tréning, nie o skutočný hovor.",
    ),
    reviewStatus: "pending-review",
    reviewNote: REVIEW_NOTE,
    modes: [...ALL_MODES],
    skills: [
      {
        id: "promluvit-po-pozdravu",
        title: L("Promluvit po pozdravu", "Prehovoriť po pozdrave"),
        description: L(
          "Po pozdravu dispečera něco říct, i jen krátce.",
          "Po pozdrave dispečera niečo povedať, aj len krátko.",
        ),
      },
      {
        id: "rict-co-se-stalo",
        title: L("Říct, co se stalo", "Povedať, čo sa stalo"),
        description: L(
          "Jednou větou popsat, co se stalo.",
          "Jednou vetou opísať, čo sa stalo.",
        ),
      },
      {
        id: "rict-kde",
        title: L("Říct, kde", "Povedať, kde"),
        description: L(
          "Říct adresu nebo popsat místo, kde se člověk nachází.",
          "Povedať adresu alebo opísať miesto, kde sa človek nachádza.",
        ),
      },
      {
        id: "zvladnout-ticho-a-strach",
        title: L("Zvládnout ticho a strach", "Zvládnuť ticho a strach"),
        description: L(
          "Když se těžko mluví, říct to dispečerovi a zůstat u telefonu.",
          "Keď sa ťažko hovorí, povedať to dispečerovi a zostať pri telefóne.",
        ),
      },
    ],
    lessons: [
      {
        id: "jak-zacina-hovor",
        title: L("Jak začíná hovor", "Ako sa začína hovor"),
        body: [
          L(
            "Dispečer se nejdřív pozdraví a zeptá se, co se stalo. Stačí odpovědět krátce — třeba jen jednou větou.",
            "Dispečer sa najprv pozdraví a spýta sa, čo sa stalo. Stačí odpovedať krátko — napríklad len jednou vetou.",
          ),
          L(
            "První sdělení říká dvě věci: co se stalo a kde. Například: „Někdo spadl a neodpovídá. Jsme v ulici Lipová 12.\"",
            "Prvé oznámenie hovorí dve veci: čo sa stalo a kde. Napríklad: „Niekto spadol a neodpovedá. Sme v ulici Lipová 12.\"",
          ),
          L(
            "Když adresu neznáme, pomůže popsat místo: název ulice, obchod, zastávka nebo jiný známý bod poblíž.",
            "Keď adresu nepoznáme, pomôže opísať miesto: názov ulice, obchod, zastávka alebo iný známy bod nablízku.",
          ),
        ],
        skillIds: ["promluvit-po-pozdravu", "rict-co-se-stalo", "rict-kde"],
      },
      {
        id: "kdyz-se-tezko-mluvi",
        title: L("Když se těžko mluví", "Keď sa ťažko hovorí"),
        body: [
          L(
            "Strach a ticho jsou v takové chvíli normální. I věta „Bojím se a nevím, co říct\" je platná odpověď — dispečer pak pomáhá otázkami.",
            "Strach a ticho sú v takej chvíli normálne. Aj veta „Bojím sa a neviem, čo povedať\" je platná odpoveď — dispečer potom pomáha otázkami.",
          ),
          L(
            "Telefon se nepokládá jako první. Dispečer se ptá dál a na konci řekne, co bude dál. Trénink je jen nácvik, ne skutečný hovor.",
            "Telefón sa neskladá ako prvý. Dispečer sa pýta ďalej a na konci povie, čo bude ďalej. Tréning je len nácvik, nie skutočný hovor.",
          ),
        ],
        skillIds: ["zvladnout-ticho-a-strach"],
      },
    ],
    activities: [
      {
        id: "pv-pozdrav",
        skillId: "promluvit-po-pozdravu",
        situation: L(
          "Tréninkový hovor. Dispečer říká: „Dobrý den, tísňová linka. Co se stalo?\"",
          "Tréningový hovor. Dispečer hovorí: „Dobrý deň, tiesňová linka. Čo sa stalo?\"",
        ),
        prompt: L("Co je dobrá první odpověď?", "Čo je dobrá prvá odpoveď?"),
        options: [
          {
            id: "a",
            text: L(
              "„Dobrý den, potřebuji pomoc.\"",
              "„Dobrý deň, potrebujem pomoc.\"",
            ),
            correct: true,
            feedback: L(
              "Ano. Krátká odpověď stačí — dispečer se zeptá dál.",
              "Áno. Krátka odpoveď stačí — dispečer sa spýta ďalej.",
            ),
          },
          {
            id: "b",
            text: L("Mlčet a čekat.", "Mlčať a čakať."),
            correct: false,
            feedback: L(
              "Dispečer potřebuje slyšet hlas. I krátká věta pomůže, třeba jen „Potřebuji pomoc.\"",
              "Dispečer potrebuje počuť hlas. Aj krátka veta pomôže, napríklad len „Potrebujem pomoc.\"",
            ),
          },
          {
            id: "c",
            text: L("Položit telefon.", "Zložiť telefón."),
            correct: false,
            feedback: L(
              "Telefon se nepokládá. Zůstat u telefonu a říct aspoň krátkou větu.",
              "Telefón sa neskladá. Zostať pri telefóne a povedať aspoň krátku vetu.",
            ),
          },
        ],
        hint: L(
          "Stačí krátká věta. Dispečer se ptá dál.",
          "Stačí krátka veta. Dispečer sa pýta ďalej.",
        ),
        unknownFeedback: L(
          "Nevadí. Po pozdravu stačí krátká věta, třeba „Dobrý den, potřebuji pomoc.\" Dispečer pak pomáhá otázkami.",
          "Nevadí. Po pozdrave stačí krátka veta, napríklad „Dobrý deň, potrebujem pomoc.\" Dispečer potom pomáha otázkami.",
        ),
      },
      {
        id: "pv-co-se-stalo",
        skillId: "rict-co-se-stalo",
        situation: L(
          "Někdo spadl na zem a neodpovídá, když na něj mluvíme.",
          "Niekto spadol na zem a neodpovedá, keď naňho hovoríme.",
        ),
        prompt: L(
          "Která věta dispečerovi nejlépe řekne, co se stalo?",
          "Ktorá veta dispečerovi najlepšie povie, čo sa stalo?",
        ),
        options: [
          {
            id: "a",
            text: L(
              "„Někdo spadl a neodpovídá.\"",
              "„Niekto spadol a neodpovedá.\"",
            ),
            correct: true,
            feedback: L(
              "Ano. Krátký popis toho, co vidíme, dispečerovi stačí. Ptá se pak dál.",
              "Áno. Krátky opis toho, čo vidíme, dispečerovi stačí. Pýta sa potom ďalej.",
            ),
          },
          {
            id: "b",
            text: L("„Je to hrozné, hrozné!\"", "„Je to hrozné, hrozné!\""),
            correct: false,
            feedback: L(
              "Strach je pochopitelný. Pomůže přidat, co se stalo: „Někdo spadl a neodpovídá.\"",
              "Strach je pochopiteľný. Pomôže pridať, čo sa stalo: „Niekto spadol a neodpovedá.\"",
            ),
          },
          {
            id: "c",
            text: L("„Nic se nestalo.\"", "„Nič sa nestalo.\""),
            correct: false,
            feedback: L(
              "Dispečer potřebuje vědět pravdu o tom, co vidíme. Stačí krátký popis.",
              "Dispečer potrebuje vedieť pravdu o tom, čo vidíme. Stačí krátky opis.",
            ),
          },
        ],
        hint: L(
          "Popsat to, co vidíme, jednou větou.",
          "Opísať to, čo vidíme, jednou vetou.",
        ),
        unknownFeedback: L(
          "Nevadí. Stačí popsat, co vidíme: „Někdo spadl a neodpovídá.\" Nemusíme vědět proč.",
          "Nevadí. Stačí opísať, čo vidíme: „Niekto spadol a neodpovedá.\" Nemusíme vedieť prečo.",
        ),
      },
      {
        id: "pv-kde-adresa",
        skillId: "rict-kde",
        situation: L(
          "Jsme doma, v ulici Lipová 12. Dispečer se ptá: „Kde přesně jste?\"",
          "Sme doma, v ulici Lipová 12. Dispečer sa pýta: „Kde presne ste?\"",
        ),
        prompt: L("Která odpověď nejlépe pomůže?", "Ktorá odpoveď najlepšie pomôže?"),
        options: [
          {
            id: "a",
            text: L("„Lipová 12.\"", "„Lipová 12.\""),
            correct: true,
            feedback: L(
              "Ano. Ulice a číslo domu jsou přesné místo.",
              "Áno. Ulica a číslo domu sú presné miesto.",
            ),
          },
          {
            id: "b",
            text: L("„Doma.\"", "„Doma.\""),
            correct: false,
            feedback: L(
              "„Doma\" nestačí. Pomůže ulice a číslo domu, třeba z taháku u telefonu.",
              "„Doma\" nestačí. Pomôže ulica a číslo domu, napríklad z ťaháka pri telefóne.",
            ),
          },
          {
            id: "c",
            text: L("„Nevím, někde tady.\"", "„Neviem, niekde tu.\""),
            correct: false,
            feedback: L(
              "Když adresu neznáme, pomůže popsat místo poblíž — obchod, zastávku nebo název ulice.",
              "Keď adresu nepoznáme, pomôže opísať miesto nablízku — obchod, zastávku alebo názov ulice.",
            ),
          },
        ],
        hint: L(
          "Ulice a číslo domu. Pomůže i tahák s adresou.",
          "Ulica a číslo domu. Pomôže aj ťahák s adresou.",
        ),
        unknownFeedback: L(
          "Nevadí. Nejlepší je ulice a číslo domu. Když je neznáme, popíšeme známé místo poblíž.",
          "Nevadí. Najlepšia je ulica a číslo domu. Keď ich nepoznáme, opíšeme známe miesto nablízku.",
        ),
      },
      {
        id: "pv-kde-bez-adresy",
        skillId: "rict-kde",
        situation: L(
          "Jsme venku u zastávky autobusu a adresu neznáme.",
          "Sme vonku pri zastávke autobusu a adresu nepoznáme.",
        ),
        prompt: L("Co říct dispečerovi?", "Čo povedať dispečerovi?"),
        options: [
          {
            id: "a",
            text: L(
              "„Jsem u zastávky autobusu, vedle obchodu.\"",
              "„Som pri zastávke autobusu, vedľa obchodu.\"",
            ),
            correct: true,
            feedback: L(
              "Ano. Známé místo poblíž pomůže, i bez přesné adresy.",
              "Áno. Známe miesto nablízku pomôže, aj bez presnej adresy.",
            ),
          },
          {
            id: "b",
            text: L("Nic, adresu přece neznám.", "Nič, adresu predsa nepoznám."),
            correct: false,
            feedback: L(
              "I bez adresy se dá místo popsat: zastávka, obchod, park nebo název ulice.",
              "Aj bez adresy sa dá miesto opísať: zastávka, obchod, park alebo názov ulice.",
            ),
          },
          {
            id: "c",
            text: L(
              "Vymyslet si nějakou adresu.",
              "Vymyslieť si nejakú adresu.",
            ),
            correct: false,
            feedback: L(
              "Adresa se nevymýšlí. Pravdivý popis místa poblíž je lepší.",
              "Adresa sa nevymýšľa. Pravdivý opis miesta nablízku je lepší.",
            ),
          },
        ],
        hint: L(
          "Popsat známé místo poblíž.",
          "Opísať známe miesto nablízku.",
        ),
        unknownFeedback: L(
          "Nevadí. Bez adresy popíšeme, co je poblíž: zastávku, obchod nebo park. Dispečer se ptá dál.",
          "Nevadí. Bez adresy opíšeme, čo je nablízku: zastávku, obchod alebo park. Dispečer sa pýta ďalej.",
        ),
      },
      {
        id: "pv-strach",
        skillId: "zvladnout-ticho-a-strach",
        situation: L(
          "Srdce buší a slova nejdou ven. Dispečer čeká na odpověď.",
          "Srdce búši a slová nejdú von. Dispečer čaká na odpoveď.",
        ),
        prompt: L("Co může pomoct?", "Čo môže pomôcť?"),
        options: [
          {
            id: "a",
            text: L(
              "Říct: „Bojím se a nevím, co říct.\"",
              "Povedať: „Bojím sa a neviem, čo povedať.\"",
            ),
            correct: true,
            feedback: L(
              "Ano. I to je platná odpověď. Dispečer pak pomáhá klidnými otázkami.",
              "Áno. Aj to je platná odpoveď. Dispečer potom pomáha pokojnými otázkami.",
            ),
          },
          {
            id: "b",
            text: L("Položit telefon a odejít.", "Zložiť telefón a odísť."),
            correct: false,
            feedback: L(
              "Zůstat u telefonu pomůže víc. Stačí říct, že se bojíme — dispečer pomáhá dál.",
              "Zostať pri telefóne pomôže viac. Stačí povedať, že sa bojíme — dispečer pomáha ďalej.",
            ),
          },
          {
            id: "c",
            text: L(
              "Mlčet, dokud strach nepřejde.",
              "Mlčať, kým strach neprejde.",
            ),
            correct: false,
            feedback: L(
              "I krátká věta o strachu pomůže. Dispečer pak ví, jak dál ptát.",
              "Aj krátka veta o strachu pomôže. Dispečer potom vie, ako sa ďalej pýtať.",
            ),
          },
        ],
        hint: L(
          "Říct i to, že se bojíme, je odpověď.",
          "Povedať aj to, že sa bojíme, je odpoveď.",
        ),
        unknownFeedback: L(
          "Nevadí. Věta „Bojím se a nevím, co říct\" stačí. Dispečer je zvyklý pomáhat otázkami.",
          "Nevadí. Veta „Bojím sa a neviem, čo povedať\" stačí. Dispečer je zvyknutý pomáhať otázkami.",
        ),
      },
      {
        id: "pv-zaver",
        skillId: "promluvit-po-pozdravu",
        situation: L(
          "Dispečer se ptá dál a hovor ještě neskončil.",
          "Dispečer sa pýta ďalej a hovor ešte neskončil.",
        ),
        prompt: L("Co je dobrý další krok?", "Čo je dobrý ďalší krok?"),
        options: [
          {
            id: "a",
            text: L(
              "Zůstat u telefonu a odpovídat.",
              "Zostať pri telefóne a odpovedať.",
            ),
            correct: true,
            feedback: L(
              "Ano. Telefon se nepokládá jako první. V tréninku bychom tak hovor zvládli až do konce.",
              "Áno. Telefón sa neskladá ako prvý. V tréningu by sme tak hovor zvládli až do konca.",
            ),
          },
          {
            id: "b",
            text: L(
              "Položit telefon, už jsem řekl dost.",
              "Zložiť telefón, už som povedal dosť.",
            ),
            correct: false,
            feedback: L(
              "Dispečer může potřebovat ještě něco vědět. Zůstat u telefonu, dokud hovor neukončí dispečer.",
              "Dispečer môže potrebovať ešte niečo vedieť. Zostať pri telefóne, kým hovor neukončí dispečer.",
            ),
          },
          {
            id: "c",
            text: L("Odejít od telefonu pryč.", "Odísť od telefónu preč."),
            correct: false,
            feedback: L(
              "U telefonu se zůstává, aby šlo odpovídat na další otázky.",
              "Pri telefóne sa zostáva, aby sa dalo odpovedať na ďalšie otázky.",
            ),
          },
        ],
        hint: L(
          "Telefon pokládá až dispečer na konci.",
          "Telefón skladá až dispečer na konci.",
        ),
        unknownFeedback: L(
          "Nevadí. Zůstat u telefonu a odpovídat, dokud hovor neukončí dispečer.",
          "Nevadí. Zostať pri telefóne a odpovedať, kým hovor neukončí dispečer.",
        ),
      },
    ],
  },
  {
    id: "bezpecny-domov",
    world: "bezpecnost-a-pomoc",
    icon: "⌂",
    title: L(
      "Bezpečí doma",
      "Bezpečie doma",
    ),
    subtitle: L(
      "Poznat riziko, odejít do bezpečí a najít dospělého.",
      "Poznať riziko, odísť do bezpečia a nájsť dospelého.",
    ),
    goal: L(
      "Cíl: poznat riziko doma, odejít na bezpečné místo a říct o tom dospělému.",
      "Cieľ: poznať riziko doma, odísť na bezpečné miesto a povedať o tom dospelému.",
    ),
    ageHint: L(
      "S dospělým obvykle od 3 let, samostatně obvykle od 6 let. Horní věková hranice není.",
      "S dospelým zvyčajne od 3 rokov, samostatne zvyčajne od 6 rokov. Horná veková hranica nie je.",
    ),
    adultNote: L(
      "Pro dospělé a seniory: sporák, svíčky, čisticí prostředky a nečekaný návštěvník u dveří. Zdravotní doporučení modul nedává; čeká na odbornou revizi.",
      "Pre dospelých a seniorov: sporák, sviečky, čistiace prostriedky a nečakaný návštevník pri dverách. Zdravotné odporúčania modul nedáva; čaká na odbornú revíziu.",
    ),
    reviewStatus: "pending-review",
    reviewNote: REVIEW_NOTE,
    modes: [...ALL_MODES],
    skills: [
      {
        id: "poznat-riziko-doma",
        title: L("Poznat riziko doma", "Poznať riziko doma"),
        description: L(
          "Všimnout si kouře, ohně, horkého sporáku nebo nebezpečné láhve.",
          "Všimnúť si dym, oheň, horúci sporák alebo nebezpečnú fľašu.",
        ),
      },
      {
        id: "odejit-do-bezpeci",
        title: L("Odejít do bezpečí", "Odísť do bezpečia"),
        description: L(
          "Při nebezpečí odejít pryč, neschovávat se uvnitř.",
          "Pri nebezpečenstve odísť preč, neschovávať sa vnútri.",
        ),
      },
      {
        id: "bezpecne-misto",
        title: L("Najít bezpečné místo", "Nájsť bezpečné miesto"),
        description: L(
          "Znát domluvené místo setkání venku, mimo nebezpečí.",
          "Poznať dohodnuté miesto stretnutia vonku, mimo nebezpečenstva.",
        ),
      },
      {
        id: "najit-dospeleho",
        title: L("Najít dospělého", "Nájsť dospelého"),
        description: L(
          "Říct o riziku dospělému, kterému lze věřit.",
          "Povedať o riziku dospelému, ktorému možno veriť.",
        ),
      },
    ],
    lessons: [
      {
        id: "rizika-doma",
        title: L("Rizika doma", "Riziká doma"),
        body: [
          L(
            "Kouř, oheň, silný zápach plynu, horký sporák a láhve s čisticími prostředky jsou rizika. Na nebezpečné věci se nesahá a nic se neochutnává.",
            "Dym, oheň, silný zápach plynu, horúci sporák a fľaše s čistiacimi prostriedkami sú riziká. Na nebezpečné veci sa nesiaha a nič sa neochutnáva.",
          ),
          L(
            "Při kouři nebo ohni se odchází ven. Uvnitř se nikdo neschovává a pro věci se nikdo nevrací.",
            "Pri dyme alebo ohni sa odchádza von. Vnútri sa nikto neschováva a po veci sa nikto nevracia.",
          ),
        ],
        skillIds: ["poznat-riziko-doma", "odejit-do-bezpeci"],
      },
      {
        id: "misto-setkani",
        title: L("Bezpečné místo a dospělý", "Bezpečné miesto a dospelý"),
        body: [
          L(
            "Bezpečné místo setkání je venku, dál od domu — třeba u sousedního domu nebo na rohu ulice. Domlouvá se předem s dospělým.",
            "Bezpečné miesto stretnutia je vonku, ďalej od domu — napríklad pri susednom dome alebo na rohu ulice. Dohaduje sa vopred s dospelým.",
          ),
          L(
            "Z bezpečného místa se řekne dospělému, co se stalo. Když dospělý není poblíž, volá se z bezpečného místa na číslo 150 při požáru nebo 112.",
            "Z bezpečného miesta sa povie dospelému, čo sa stalo. Keď dospelý nie je nablízku, volá sa z bezpečného miesta na číslo 150 pri požiari alebo 112.",
          ),
        ],
        skillIds: ["bezpecne-misto", "najit-dospeleho"],
      },
    ],
    activities: [
      {
        id: "bd-kour",
        skillId: "odejit-do-bezpeci",
        situation: L(
          "Z kuchyně jde kouř a je cítit spálenina.",
          "Z kuchyne ide dym a cítiť spáleninu.",
        ),
        prompt: L("Co je bezpečný další krok?", "Čo je bezpečný ďalší krok?"),
        options: [
          {
            id: "a",
            text: L(
              "Odejít ven na bezpečné místo a říct dospělému.",
              "Odísť von na bezpečné miesto a povedať dospelému.",
            ),
            correct: true,
            feedback: L(
              "Ano. Nejdřív ven do bezpečí, pak říct dospělému nebo volat 150 z bezpečného místa.",
              "Áno. Najprv von do bezpečia, potom povedať dospelému alebo volať 150 z bezpečného miesta.",
            ),
          },
          {
            id: "b",
            text: L(
              "Schovat se pod postel a čekat.",
              "Schovať sa pod posteľ a čakať.",
            ),
            correct: false,
            feedback: L(
              "Uvnitř se při kouři neschovává. Bezpečná cesta vede ven.",
              "Vnútri sa pri dyme neschováva. Bezpečná cesta vedie von.",
            ),
          },
          {
            id: "c",
            text: L(
              "Jít se podívat blíž, co hoří.",
              "Ísť sa pozrieť bližšie, čo horí.",
            ),
            correct: false,
            feedback: L(
              "Ke kouři a ohni se blíž nechodí. Odejdeme ven a řekneme dospělému.",
              "K dymu a ohňu sa bližšie nechodí. Odídeme von a povieme dospelému.",
            ),
          },
        ],
        hint: L("Nejdřív ven, pak pomoc.", "Najprv von, potom pomoc."),
        unknownFeedback: L(
          "Nevadí. Při kouři se odchází ven na bezpečné místo a řekne se dospělému. Uvnitř se nikdo neschovává.",
          "Nevadí. Pri dyme sa odchádza von na bezpečné miesto a povie sa dospelému. Vnútri sa nikto neschováva.",
        ),
      },
      {
        id: "bd-lahev",
        skillId: "poznat-riziko-doma",
        visual: { kind: "warning-bottle" },
        situation: L(
          "Na zemi stojí otevřená láhev s čisticím prostředkem.",
          "Na zemi stojí otvorená fľaša s čistiacim prostriedkom.",
        ),
        prompt: L("Co je bezpečné?", "Čo je bezpečné?"),
        options: [
          {
            id: "a",
            text: L(
              "Nesahat na ni a říct dospělému.",
              "Nesiahať na ňu a povedať dospelému.",
            ),
            correct: true,
            feedback: L(
              "Ano. Na čisticí prostředky se nesahá a nikdy se neochutnávají.",
              "Áno. Na čistiace prostriedky sa nesiaha a nikdy sa neochutnávajú.",
            ),
          },
          {
            id: "b",
            text: L("Ochutnat, co v ní je.", "Ochutnať, čo v nej je."),
            correct: false,
            feedback: L(
              "Nikdy neochutnávat. Láhve s čisticími prostředky mohou ublížit.",
              "Nikdy neochutnávať. Fľaše s čistiacimi prostriedkami môžu ublížiť.",
            ),
          },
          {
            id: "c",
            text: L(
              "Přelít ji do sklenice na pití.",
              "Preliať ju do pohára na pitie.",
            ),
            correct: false,
            feedback: L(
              "Čisticí prostředky nepatří do sklenice na pití. Řekneme dospělému.",
              "Čistiace prostriedky nepatria do pohára na pitie. Povieme dospelému.",
            ),
          },
        ],
        hint: L(
          "Nesahat, neochutnávat, říct dospělému.",
          "Nesiahať, neochutnávať, povedať dospelému.",
        ),
        unknownFeedback: L(
          "Nevadí. Na láhev se nesahá a nic se neochutnává. Řekne se dospělému.",
          "Nevadí. Na fľašu sa nesiaha a nič sa neochutnáva. Povie sa dospelému.",
        ),
      },
      {
        id: "bd-svicka",
        skillId: "poznat-riziko-doma",
        visual: { kind: "candle-curtain" },
        situation: L(
          "Zapálená svíčka stojí těsně vedle záclony.",
          "Zapálená sviečka stojí tesne vedľa záclony.",
        ),
        prompt: L("Proč je to riziko a co dál?", "Prečo je to riziko a čo ďalej?"),
        options: [
          {
            id: "a",
            text: L(
              "Záclona může chytit. Říct dospělému a držet se dál.",
              "Záclona môže chytiť. Povedať dospelému a držať sa ďalej.",
            ),
            correct: true,
            feedback: L(
              "Ano. Oheň blízko látky je riziko. Dospělý svíčku přesune nebo zhasne.",
              "Áno. Oheň blízko látky je riziko. Dospelý sviečku presunie alebo zhasne.",
            ),
          },
          {
            id: "b",
            text: L(
              "Není to riziko, svíčka je malá.",
              "Nie je to riziko, sviečka je malá.",
            ),
            correct: false,
            feedback: L(
              "I malý plamen může zapálit záclonu. Řekneme dospělému.",
              "Aj malý plameň môže zapáliť záclonu. Povieme dospelému.",
            ),
          },
          {
            id: "c",
            text: L(
              "Přisunout záclonu blíž ke svíčce.",
              "Prisunúť záclonu bližšie k sviečke.",
            ),
            correct: false,
            feedback: L(
              "Látka patří od ohně dál, ne blíž. Řekneme dospělému.",
              "Látka patrí od ohňa ďalej, nie bližšie. Povieme dospelému.",
            ),
          },
        ],
        hint: L(
          "Oheň a látka vedle sebe jsou riziko.",
          "Oheň a látka vedľa seba sú riziko.",
        ),
        unknownFeedback: L(
          "Nevadí. Plamen blízko záclony je riziko. Držíme se dál a řekneme dospělému.",
          "Nevadí. Plameň blízko záclony je riziko. Držíme sa ďalej a povieme dospelému.",
        ),
      },
      {
        id: "bd-misto-setkani",
        skillId: "bezpecne-misto",
        situation: L(
          "Doma je kouř a všichni odcházejí ven.",
          "Doma je dym a všetci odchádzajú von.",
        ),
        prompt: L(
          "Které místo setkání je bezpečné?",
          "Ktoré miesto stretnutia je bezpečné?",
        ),
        options: [
          {
            id: "a",
            text: L(
              "Venku dál od domu, na domluveném místě.",
              "Vonku ďalej od domu, na dohodnutom mieste.",
            ),
            correct: true,
            feedback: L(
              "Ano. Místo setkání je venku a dál od nebezpečí, domluvené předem.",
              "Áno. Miesto stretnutia je vonku a ďalej od nebezpečenstva, dohodnuté vopred.",
            ),
          },
          {
            id: "b",
            text: L("V kuchyni u sporáku.", "V kuchyni pri sporáku."),
            correct: false,
            feedback: L(
              "Uvnitř u zdroje kouře bezpečno není. Místo setkání je venku.",
              "Vnútri pri zdroji dymu bezpečno nie je. Miesto stretnutia je vonku.",
            ),
          },
          {
            id: "c",
            text: L(
              "Zpátky uvnitř pro oblíbenou věc.",
              "Späť vnútri po obľúbenú vec.",
            ),
            correct: false,
            feedback: L(
              "Pro věci se dovnitř nevrací. Zůstáváme venku na bezpečném místě.",
              "Po veci sa dovnútra nevracia. Zostávame vonku na bezpečnom mieste.",
            ),
          },
        ],
        hint: L(
          "Venku, dál od domu, domluvené předem.",
          "Vonku, ďalej od domu, dohodnuté vopred.",
        ),
        unknownFeedback: L(
          "Nevadí. Bezpečné místo setkání je venku dál od domu a domlouvá se předem s dospělým.",
          "Nevadí. Bezpečné miesto stretnutia je vonku ďalej od domu a dohaduje sa vopred s dospelým.",
        ),
      },
      {
        id: "bd-navstevnik",
        skillId: "najit-dospeleho",
        situation: L(
          "U dveří zvoní někdo cizí a chce otevřít. Doma je i dospělý v jiné místnosti.",
          "Pri dverách zvoní niekto cudzí a chce otvoriť. Doma je aj dospelý v inej miestnosti.",
        ),
        prompt: L("Co je bezpečné?", "Čo je bezpečné?"),
        options: [
          {
            id: "a",
            text: L(
              "Neotevírat a zavolat dospělého.",
              "Neotvárať a zavolať dospelého.",
            ),
            correct: true,
            feedback: L(
              "Ano. Dveře cizímu člověku neotevíráme. Rozhoduje dospělý.",
              "Áno. Dvere cudziemu človeku neotvárame. Rozhoduje dospelý.",
            ),
          },
          {
            id: "b",
            text: L(
              "Otevřít a zeptat se, co chce.",
              "Otvoriť a spýtať sa, čo chce.",
            ),
            correct: false,
            feedback: L(
              "Cizímu člověku se dveře neotevírají. Zavoláme dospělého.",
              "Cudziemu človeku sa dvere neotvárajú. Zavoláme dospelého.",
            ),
          },
          {
            id: "c",
            text: L(
              "Říct přes dveře, že jsme doma sami.",
              "Povedať cez dvere, že sme doma sami.",
            ),
            correct: false,
            feedback: L(
              "Cizímu člověku se neříká, kdo je doma. Zavoláme dospělého a dveře necháme zavřené.",
              "Cudziemu človeku sa nehovorí, kto je doma. Zavoláme dospelého a dvere necháme zatvorené.",
            ),
          },
        ],
        hint: L(
          "Dveře zůstanou zavřené, rozhoduje dospělý.",
          "Dvere zostanú zatvorené, rozhoduje dospelý.",
        ),
        unknownFeedback: L(
          "Nevadí. Dveře cizímu člověku neotevíráme a zavoláme dospělého.",
          "Nevadí. Dvere cudziemu človeku neotvárame a zavoláme dospelého.",
        ),
      },
      {
        id: "bd-zapach-plynu",
        skillId: "odejit-do-bezpeci",
        visual: { kind: "gas-leave" },
        situation: L(
          "Doma je silně cítit plyn.",
          "Doma je silno cítiť plyn.",
        ),
        prompt: L("Co je bezpečný další krok?", "Čo je bezpečný ďalší krok?"),
        options: [
          {
            id: "a",
            text: L(
              "Odejít ven a z bezpečného místa říct dospělému nebo volat 112.",
              "Odísť von a z bezpečného miesta povedať dospelému alebo volať 112.",
            ),
            correct: true,
            feedback: L(
              "Ano. Při zápachu plynu se odchází ven a pomoc se volá až z bezpečného místa.",
              "Áno. Pri zápachu plynu sa odchádza von a pomoc sa volá až z bezpečného miesta.",
            ),
          },
          {
            id: "b",
            text: L(
              "Rozsvítit a hledat, odkud plyn jde.",
              "Rozsvietiť a hľadať, odkiaľ plyn ide.",
            ),
            correct: false,
            feedback: L(
              "Zdroj zápachu se nehledá. Odejdeme ven do bezpečí.",
              "Zdroj zápachu sa nehľadá. Odídeme von do bezpečia.",
            ),
          },
          {
            id: "c",
            text: L("Zůstat doma a větrat.", "Zostať doma a vetrať."),
            correct: false,
            feedback: L(
              "Bezpečnější je odejít ven a říct dospělému z bezpečného místa.",
              "Bezpečnejšie je odísť von a povedať dospelému z bezpečného miesta.",
            ),
          },
        ],
        hint: L(
          "Ven do bezpečí, pomoc volat až odtud.",
          "Von do bezpečia, pomoc volať až odtiaľ.",
        ),
        unknownFeedback: L(
          "Nevadí. Při silném zápachu plynu se odchází ven a dospělému se říká až z bezpečného místa.",
          "Nevadí. Pri silnom zápachu plynu sa odchádza von a dospelému sa hovorí až z bezpečného miesta.",
        ),
      },
    ],
  },
  {
    id: "emoce-hranice-pomoc",
    world: "emoce-a-vztahy",
    icon: "♥",
    title: L(
      "Pocity a pomoc",
      "Pocity a pomoc",
    ),
    subtitle: L(
      "Pojmenovat pocit, zklidnit se a říct bezpečné osobě.",
      "Pomenovať pocit, upokojiť sa a povedať bezpečnej osobe.",
    ),
    goal: L(
      "Cíl: pojmenovat pocit, najít způsob zklidnění, poznat nebezpečné tajemství a říct o něm bezpečné osobě.",
      "Cieľ: pomenovať pocit, nájsť spôsob upokojenia, poznať nebezpečné tajomstvo a povedať o ňom bezpečnej osobe.",
    ),
    ageHint: L(
      "S dospělým obvykle od 3 let, samostatně obvykle od 6 let. Horní věková hranice není.",
      "S dospelým zvyčajne od 3 rokov, samostatne zvyčajne od 6 rokov. Horná veková hranica nie je.",
    ),
    adultNote: L(
      "Modul není terapie ani diagnóza. Učí pojmenovat pocit a cestu k pomoci. Linka bezpečí 116 111 je uvedena jen jako informace.",
      "Modul nie je terapia ani diagnóza. Učí pomenovať pocit a cestu k pomoci. Linka bezpečia 116 111 je uvedená len ako informácia.",
    ),
    reviewStatus: "pending-review",
    reviewNote: REVIEW_NOTE,
    modes: [...ALL_MODES],
    skills: [
      {
        id: "pojmenovat-pocit",
        title: L("Pojmenovat pocit", "Pomenovať pocit"),
        description: L(
          "Říct, jaký pocit právě je — strach, smutek, vztek nebo radost.",
          "Povedať, aký pocit práve je — strach, smútok, hnev alebo radosť.",
        ),
      },
      {
        id: "zklidnit-se",
        title: L("Zklidnit se", "Upokojiť sa"),
        description: L(
          "Zvolit klidný způsob: pomalý dech, pauza, tiché místo.",
          "Zvoliť pokojný spôsob: pomalý dych, pauza, tiché miesto.",
        ),
      },
      {
        id: "nebezpecne-tajemstvi",
        title: L("Poznat nebezpečné tajemství", "Poznať nebezpečné tajomstvo"),
        description: L(
          "Tajemství o ubližování nebo dotýkání se nikdy nedrží.",
          "Tajomstvo o ubližovaní alebo dotýkaní sa nikdy nedrží.",
        ),
      },
      {
        id: "rict-bezpecne-osobe",
        title: L("Říct bezpečné osobě", "Povedať bezpečnej osobe"),
        description: L(
          "Říct dospělému, kterému lze věřit; když nepomůže, říct dalšímu.",
          "Povedať dospelému, ktorému možno veriť; keď nepomôže, povedať ďalšiemu.",
        ),
      },
    ],
    lessons: [
      {
        id: "pocity",
        title: L("Pocity mají jména", "Pocity majú mená"),
        body: [
          L(
            "Strach, smutek, vztek i radost jsou normální pocity. Pojmenovat pocit pomáhá: „Mám strach.\" „Jsem smutný/smutná.\" Žádný pocit není špatný.",
            "Strach, smútok, hnev aj radosť sú normálne pocity. Pomenovať pocit pomáha: „Mám strach.\" „Som smutný/smutná.\" Žiadny pocit nie je zlý.",
          ),
          L(
            "Ke zklidnění může pomoct pomalý dech, pauza na tichém místě nebo napít se vody. Když pocit nezmizí, pomůže říct o něm dospělému.",
            "Na upokojenie môže pomôcť pomalý dych, pauza na tichom mieste alebo napiť sa vody. Keď pocit nezmizne, pomôže povedať o ňom dospelému.",
          ),
        ],
        skillIds: ["pojmenovat-pocit", "zklidnit-se"],
      },
      {
        id: "tajemstvi-a-pomoc",
        title: L("Tajemství a cesta k pomoci", "Tajomstvo a cesta k pomoci"),
        body: [
          L(
            "Překvapení, které brzy potěší, je v pořádku. Tajemství o ubližování, dotýkání nebo strachu se nikdy nedrží — řekne se bezpečné osobě. Není to ničí vina, komu se ubližuje.",
            "Prekvapenie, ktoré čoskoro poteší, je v poriadku. Tajomstvo o ubližovaní, dotýkaní alebo strachu sa nikdy nedrží — povie sa bezpečnej osobe. Nie je to ničia vina, komu sa ubližuje.",
          ),
          L(
            "Bezpečná osoba je dospělý, který naslouchá a věří. Když první dospělý nepomůže, řekne se dalšímu. Pomoc nabízí i Linka bezpečí na čísle 116 111 — tady je uvedena jen jako informace, z modulu se nevolá.",
            "Bezpečná osoba je dospelý, ktorý počúva a verí. Keď prvý dospelý nepomôže, povie sa ďalšiemu. Pomoc ponúka aj Linka bezpečia na čísle 116 111 — tu je uvedená len ako informácia, z modulu sa nevolá.",
          ),
        ],
        skillIds: ["nebezpecne-tajemstvi", "rict-bezpecne-osobe"],
      },
    ],
    activities: [
      {
        id: "eh-pocit-strach",
        skillId: "pojmenovat-pocit",
        situation: L(
          "Před těžkým úkolem buší srdce a chce se brečet.",
          "Pred ťažkou úlohou búši srdce a chce sa plakať.",
        ),
        prompt: L("Jaký pocit to může být?", "Aký pocit to môže byť?"),
        options: [
          {
            id: "a",
            text: L("Strach nebo obava.", "Strach alebo obava."),
            correct: true,
            feedback: L(
              "Ano. Bušící srdce často patří ke strachu. Pojmenovat pocit je první krok.",
              "Áno. Búšiace srdce často patrí k strachu. Pomenovať pocit je prvý krok.",
            ),
          },
          {
            id: "b",
            text: L("Žádný, pocity neexistují.", "Žiadny, pocity neexistujú."),
            correct: false,
            feedback: L(
              "Pocity existují a jsou normální. Bušící srdce může znamenat strach.",
              "Pocity existujú a sú normálne. Búšiace srdce môže znamenať strach.",
            ),
          },
          {
            id: "c",
            text: L(
              "Pocit je špatný a musí pryč hned.",
              "Pocit je zlý a musí preč hneď.",
            ),
            correct: false,
            feedback: L(
              "Žádný pocit není špatný. Strach se dá pojmenovat a pak se hledá zklidnění nebo pomoc.",
              "Žiadny pocit nie je zlý. Strach sa dá pomenovať a potom sa hľadá upokojenie alebo pomoc.",
            ),
          },
        ],
        hint: L(
          "Bušící srdce a slzy často znamenají strach.",
          "Búšiace srdce a slzy často znamenajú strach.",
        ),
        unknownFeedback: L(
          "Nevadí. Bušící srdce často patří ke strachu nebo obavě. Pojmenovat pocit pomáhá.",
          "Nevadí. Búšiace srdce často patrí k strachu alebo obave. Pomenovať pocit pomáha.",
        ),
      },
      {
        id: "eh-zklidneni",
        skillId: "zklidnit-se",
        situation: L(
          "Vztek je velký a ruce se třesou.",
          "Hnev je veľký a ruky sa trasú.",
        ),
        prompt: L("Co může pomoct ke zklidnění?", "Čo môže pomôcť na upokojenie?"),
        options: [
          {
            id: "a",
            text: L(
              "Pauza, pomalý dech a tiché místo.",
              "Pauza, pomalý dych a tiché miesto.",
            ),
            correct: true,
            feedback: L(
              "Ano. Pauza a pomalý dech pomáhají. Když vztek nezmizí, pomůže říct dospělému.",
              "Áno. Pauza a pomalý dych pomáhajú. Keď hnev nezmizne, pomôže povedať dospelému.",
            ),
          },
          {
            id: "b",
            text: L("Udeřit do něčeho silou.", "Uderiť do niečoho silou."),
            correct: false,
            feedback: L(
              "Udeřit může ublížit. Bezpečnější je pauza a pomalý dech.",
              "Uderiť môže ublížiť. Bezpečnejšia je pauza a pomalý dych.",
            ),
          },
          {
            id: "c",
            text: L("Zadržet dech co nejdéle.", "Zadržať dych čo najdlhšie."),
            correct: false,
            feedback: L(
              "Dech se nezadržuje. Pomáhá pomalé, klidné dýchání a pauza.",
              "Dych sa nezadržiava. Pomáha pomalé, pokojné dýchanie a pauza.",
            ),
          },
        ],
        hint: L("Pauza a pomalý dech.", "Pauza a pomalý dych."),
        unknownFeedback: L(
          "Nevadí. Pomáhá pauza, pomalý dech a tiché místo. Dech se nezadržuje.",
          "Nevadí. Pomáha pauza, pomalý dych a tiché miesto. Dych sa nezadržiava.",
        ),
      },
      {
        id: "eh-tajemstvi",
        skillId: "nebezpecne-tajemstvi",
        situation: L(
          "Někdo říká: „Tohle je naše tajemství. Nikomu neříkej, že se tě dotýkám, jinak bude zle.\"",
          "Niekto hovorí: „Toto je naše tajomstvo. Nikomu nehovor, že sa ťa dotýkam, inak bude zle.\"",
        ),
        prompt: L("Co je správné udělat?", "Čo je správne urobiť?"),
        options: [
          {
            id: "a",
            text: L(
              "Tajemství nedržet a říct bezpečné osobě.",
              "Tajomstvo nedržať a povedať bezpečnej osobe.",
            ),
            correct: true,
            feedback: L(
              "Ano. Tajemství o dotýkání se nikdy nedrží. Není to vina toho, komu se ubližuje.",
              "Áno. Tajomstvo o dotýkaní sa nikdy nedrží. Nie je to vina toho, komu sa ubližuje.",
            ),
          },
          {
            id: "b",
            text: L(
              "Tajemství držet, slib je slib.",
              "Tajomstvo držať, sľub je sľub.",
            ),
            correct: false,
            feedback: L(
              "Nebezpečné tajemství se nedrží, ani když to někdo přikáže. Řekne se bezpečné osobě.",
              "Nebezpečné tajomstvo sa nedrží, ani keď to niekto prikáže. Povie sa bezpečnej osobe.",
            ),
          },
          {
            id: "c",
            text: L(
              "Říct to jen tomu, kdo to přikázal.",
              "Povedať to len tomu, kto to prikázal.",
            ),
            correct: false,
            feedback: L(
              "Říká se jinému dospělému, kterému lze věřit — ne tomu, kdo ubližuje.",
              "Hovorí sa inému dospelému, ktorému možno veriť — nie tomu, kto ubližuje.",
            ),
          },
        ],
        hint: L(
          "Tajemství o dotýkání se nedrží.",
          "Tajomstvo o dotýkaní sa nedrží.",
        ),
        unknownFeedback: L(
          "Nevadí. Tajemství o dotýkání nebo ubližování se nikdy nedrží. Řekne se bezpečné osobě a není to ničí vina, komu se ubližuje.",
          "Nevadí. Tajomstvo o dotýkaní alebo ubližovaní sa nikdy nedrží. Povie sa bezpečnej osobe a nie je to ničia vina, komu sa ubližuje.",
        ),
      },
      {
        id: "eh-prekvapeni",
        skillId: "nebezpecne-tajemstvi",
        situation: L(
          "Chystá se oslava a dárek má být překvapení do zítřka.",
          "Chystá sa oslava a darček má byť prekvapenie do zajtra.",
        ),
        prompt: L("Je to nebezpečné tajemství?", "Je to nebezpečné tajomstvo?"),
        options: [
          {
            id: "a",
            text: L(
              "Ne. Překvapení brzy potěší a nikomu neubližuje.",
              "Nie. Prekvapenie čoskoro poteší a nikomu neubližuje.",
            ),
            correct: true,
            feedback: L(
              "Ano. Překvapení, které brzy potěší, je v pořádku. Nebezpečné je tajemství o ubližování.",
              "Áno. Prekvapenie, ktoré čoskoro poteší, je v poriadku. Nebezpečné je tajomstvo o ubližovaní.",
            ),
          },
          {
            id: "b",
            text: L(
              "Ano, každé tajemství je nebezpečné.",
              "Áno, každé tajomstvo je nebezpečné.",
            ),
            correct: false,
            feedback: L(
              "Překvapení, které brzy potěší, nebezpečné není. Nebezpečné je tajemství o ubližování nebo dotýkání.",
              "Prekvapenie, ktoré čoskoro poteší, nebezpečné nie je. Nebezpečné je tajomstvo o ubližovaní alebo dotýkaní.",
            ),
          },
          {
            id: "c",
            text: L(
              "Neví se, dokud se neprozradí.",
              "Nevie sa, kým sa neprezradí.",
            ),
            correct: false,
            feedback: L(
              "Pozná se podle toho, zda někdo ubližuje nebo nahání strach. Dárek na oslavu neubližuje.",
              "Pozná sa podľa toho, či niekto ubližuje alebo naháňa strach. Darček na oslavu neubližuje.",
            ),
          },
        ],
        hint: L(
          "Ubližuje někomu? Dárek neubližuje.",
          "Ubližuje niekomu? Darček neubližuje.",
        ),
        unknownFeedback: L(
          "Nevadí. Překvapení, které brzy potěší, je v pořádku. Nebezpečné tajemství je o ubližování, dotýkání nebo strachu.",
          "Nevadí. Prekvapenie, ktoré čoskoro poteší, je v poriadku. Nebezpečné tajomstvo je o ubližovaní, dotýkaní alebo strachu.",
        ),
      },
      {
        id: "eh-bezpecna-osoba",
        skillId: "rict-bezpecne-osobe",
        situation: L(
          "Někdo opakovaně ubližuje a první dospělý, kterému jsme to řekli, nepomohl.",
          "Niekto opakovane ubližuje a prvý dospelý, ktorému sme to povedali, nepomohol.",
        ),
        prompt: L("Co dál?", "Čo ďalej?"),
        options: [
          {
            id: "a",
            text: L(
              "Říct dalšímu dospělému, dokud někdo nepomůže.",
              "Povedať ďalšiemu dospelému, kým niekto nepomôže.",
            ),
            correct: true,
            feedback: L(
              "Ano. Když první dospělý nepomůže, říká se dalšímu. Pomoc nabízí i Linka bezpečí 116 111.",
              "Áno. Keď prvý dospelý nepomôže, hovorí sa ďalšiemu. Pomoc ponúka aj Linka bezpečia 116 111.",
            ),
          },
          {
            id: "b",
            text: L(
              "Přestat o tom mluvit úplně.",
              "Prestať o tom hovoriť úplne.",
            ),
            correct: false,
            feedback: L(
              "Mlčet nepomůže. Říká se dalšímu dospělému, dokud někdo nepomůže.",
              "Mlčať nepomôže. Hovorí sa ďalšiemu dospelému, kým niekto nepomôže.",
            ),
          },
          {
            id: "c",
            text: L(
              "Oplatit ubližování stejně.",
              "Oplatiť ubližovanie rovnako.",
            ),
            correct: false,
            feedback: L(
              "Oplácení ubližování nepomůže. Bezpečná cesta je říct dospělému.",
              "Oplácanie ubližovania nepomôže. Bezpečná cesta je povedať dospelému.",
            ),
          },
        ],
        hint: L(
          "Když jeden dospělý nepomůže, zkusit dalšího.",
          "Keď jeden dospelý nepomôže, skúsiť ďalšieho.",
        ),
        unknownFeedback: L(
          "Nevadí. Říká se dalšímu dospělému, dokud někdo nepomůže. Informace o pomoci má i Linka bezpečí 116 111.",
          "Nevadí. Hovorí sa ďalšiemu dospelému, kým niekto nepomôže. Informácie o pomoci má aj Linka bezpečia 116 111.",
        ),
      },
      {
        id: "eh-hranice",
        skillId: "rict-bezpecne-osobe",
        situation: L(
          "Někdo chce obejmout, ale nám to není příjemné.",
          "Niekto chce objať, ale nám to nie je príjemné.",
        ),
        prompt: L("Co je v pořádku říct?", "Čo je v poriadku povedať?"),
        options: [
          {
            id: "a",
            text: L(
              "„Ne, děkuji. Nechci obejmout.\"",
              "„Nie, ďakujem. Nechcem objať.\"",
            ),
            correct: true,
            feedback: L(
              "Ano. Každý může odmítnout dotek, který mu není příjemný. Hranice těla platí pro všechny.",
              "Áno. Každý môže odmietnuť dotyk, ktorý mu nie je príjemný. Hranice tela platia pre všetkých.",
            ),
          },
          {
            id: "b",
            text: L(
              "Nic, odmítnout se nesmí.",
              "Nič, odmietnuť sa nesmie.",
            ),
            correct: false,
            feedback: L(
              "Odmítnout dotek se smí vždy. „Ne, děkuji\" stačí.",
              "Odmietnuť dotyk sa smie vždy. „Nie, ďakujem\" stačí.",
            ),
          },
          {
            id: "c",
            text: L(
              "Jen když to dovolí dospělý.",
              "Len keď to dovolí dospelý.",
            ),
            correct: false,
            feedback: L(
              "O vlastním těle rozhoduje každý sám. Odmítnout dotek se smí vždy.",
              "O vlastnom tele rozhoduje každý sám. Odmietnuť dotyk sa smie vždy.",
            ),
          },
        ],
        hint: L(
          "„Ne, děkuji\" je platná odpověď.",
          "„Nie, ďakujem\" je platná odpoveď.",
        ),
        unknownFeedback: L(
          "Nevadí. Dotek, který není příjemný, se smí odmítnout: „Ne, děkuji.\" Když to někdo nerespektuje, řekne se bezpečné osobě.",
          "Nevadí. Dotyk, ktorý nie je príjemný, sa smie odmietnuť: „Nie, ďakujem.\" Keď to niekto nerešpektuje, povie sa bezpečnej osobe.",
        ),
      },
    ],
  },
  {
    id: "pocitani-a-tvary",
    world: "matematika-a-logika",
    icon: "●▲",
    title: L("Čísla a tvary", "Čísla a tvary"),
    subtitle: L(
      "Počítat předměty, porovnávat množství a poznat tvary.",
      "Počítať predmety, porovnávať množstvo a poznať tvary.",
    ),
    goal: L(
      "Cíl: spočítat malé množství, říct, kde je víc nebo míň, a poznat kruh, čtverec a trojúhelník. Klidně a bez spěchu.",
      "Cieľ: spočítať malé množstvo, povedať, kde je viac alebo menej, a poznať kruh, štvorec a trojuholník. Pokojne a bez náhlenia.",
    ),
    ageHint: L(
      "S dospělým obvykle od 3 let, samostatně obvykle od 5 let. Horní věková hranice není.",
      "S dospelým zvyčajne od 3 rokov, samostatne zvyčajne od 5 rokov. Horná veková hranica nie je.",
    ),
    adultNote: L(
      "Čísla a tvary pomáhají i v běžném životě: množství, velikost a pořadí. Modul neobsahuje odborný postup a nehodnotí rychlost.",
      "Čísla a tvary pomáhajú aj v bežnom živote: množstvo, veľkosť a poradie. Modul neobsahuje odborný postup a nehodnotí rýchlosť.",
    ),
    reviewStatus: "pending-review",
    reviewNote: REVIEW_NOTE,
    modes: [...ALL_MODES],
    skills: [
      {
        id: "spocitat-male-mnozstvi",
        title: L("Spočítat malé množství", "Spočítať malé množstvo"),
        description: L(
          "Ukázat na každý předmět jednou a říct, kolik jich je.",
          "Ukázať na každý predmet raz a povedať, koľko ich je.",
        ),
      },
      {
        id: "porovnat-mnozstvi",
        title: L("Porovnat množství", "Porovnať množstvo"),
        description: L(
          "Říct, kde je víc, kde míň a kde stejně.",
          "Povedať, kde je viac, kde menej a kde rovnako.",
        ),
      },
      {
        id: "poznat-tvary",
        title: L("Poznat tvary", "Poznať tvary"),
        description: L(
          "Poznat kruh, čtverec a trojúhelník a počet jejich stran.",
          "Poznať kruh, štvorec a trojuholník a počet ich strán.",
        ),
      },
      {
        id: "vzory-a-rady",
        title: L("Vzory a řady", "Vzory a rady"),
        description: L(
          "Doplnit další prvek vzoru nebo číselné řady.",
          "Doplniť ďalší prvok vzoru alebo číselného radu.",
        ),
      },
    ],
    lessons: [
      {
        id: "pocitame-pomalu",
        title: L("Počítáme pomalu", "Počítame pomaly"),
        body: [
          L(
            "Při počítání ukážeme na každý předmět právě jednou a řekneme jedno číslo. Poslední číslo říká, kolik předmětů celkem je.",
            "Pri počítaní ukážeme na každý predmet práve raz a povieme jedno číslo. Posledné číslo hovorí, koľko predmetov celkom je.",
          ),
          L(
            "Množství porovnáme tak, že předměty spárujeme jeden k jednomu. Kde něco zbude, tam je víc. Když nezbude nic, je množství stejné.",
            "Množstvo porovnáme tak, že predmety spárujeme jeden k jednému. Kde niečo zostane, tam je viac. Keď nezostane nič, je množstvo rovnaké.",
          ),
        ],
        skillIds: ["spocitat-male-mnozstvi", "porovnat-mnozstvi"],
      },
      {
        id: "tvary-kolem-nas",
        title: L("Tvary kolem nás", "Tvary okolo nás"),
        body: [
          L(
            "Kruh je kulatý a nemá žádné rohy. Čtverec má čtyři stejně dlouhé strany a čtyři rohy. Trojúhelník má tři strany a tři rohy.",
            "Kruh je guľatý a nemá žiadne rohy. Štvorec má štyri rovnako dlhé strany a štyri rohy. Trojuholník má tri strany a tri rohy.",
          ),
          L(
            "Vzor se opakuje stále stejně, třeba kruh, čtverec, kruh, čtverec. Další prvek poznáme podle toho, co se opakuje.",
            "Vzor sa opakuje stále rovnako, napríklad kruh, štvorec, kruh, štvorec. Ďalší prvok poznáme podľa toho, čo sa opakuje.",
          ),
        ],
        skillIds: ["poznat-tvary", "vzory-a-rady"],
      },
    ],
    activities: [
      {
        id: "pt-spocitej-tecky",
        skillId: "spocitat-male-mnozstvi",
        visual: { kind: "dots", count: 3 },
        situation: L("Na obrázku jsou tečky: ● ● ●", "Na obrázku sú bodky: ● ● ●"),
        prompt: L("Kolik teček je na obrázku?", "Koľko bodiek je na obrázku?"),
        options: [
          {
            id: "a",
            text: L("Tři.", "Tri."),
            correct: true,
            feedback: L(
              "Ano. Jedna, dvě, tři — celkem tři tečky.",
              "Áno. Jedna, dve, tri — celkom tri bodky.",
            ),
          },
          {
            id: "b",
            text: L("Dvě.", "Dve."),
            correct: false,
            feedback: L(
              "Zkusíme pomalu znovu: jedna, dvě, tři. Tečky jsou tři.",
              "Skúsime pomaly znova: jedna, dve, tri. Bodky sú tri.",
            ),
          },
          {
            id: "c",
            text: L("Pět.", "Päť."),
            correct: false,
            feedback: L(
              "Pět jich není. Jedna, dvě, tři — celkem tři tečky.",
              "Päť ich nie je. Jedna, dve, tri — celkom tri bodky.",
            ),
          },
        ],
        hint: L(
          "Ukaž na každou tečku jednou a počítej nahlas.",
          "Ukáž na každú bodku raz a počítaj nahlas.",
        ),
        unknownFeedback: L(
          "Nevadí. Jedna, dvě, tři — na obrázku jsou tři tečky. Poslední číslo říká celkové množství.",
          "Nevadí. Jedna, dve, tri — na obrázku sú tri bodky. Posledné číslo hovorí celkové množstvo.",
        ),
      },
      {
        id: "pt-vic-nebo-min",
        skillId: "porovnat-mnozstvi",
        visual: { kind: "compare", left: 5, right: 3 },
        situation: L(
            "V jedné misce je pět jablek, ve druhé tři jablka.",
            "V jednej miske je päť jabĺk, v druhej tri jablká.",
          ),
        prompt: L("Kde je jablek víc?", "Kde je jabĺk viac?"),
        options: [
          {
            id: "a",
            text: L("V misce s pěti jablky.", "V miske s piatimi jablkami."),
            correct: true,
            feedback: L(
              "Ano. Pět je víc než tři.",
              "Áno. Päť je viac ako tri.",
            ),
          },
          {
            id: "b",
            text: L("V misce se třemi jablky.", "V miske s tromi jablkami."),
            correct: false,
            feedback: L(
              "Tři je míň než pět. Víc jablek je v misce s pěti.",
              "Tri je menej ako päť. Viac jabĺk je v miske s piatimi.",
            ),
          },
          {
            id: "c",
            text: L("V obou stejně.", "V oboch rovnako."),
            correct: false,
            feedback: L(
              "Stejně to není. Pět je víc než tři.",
              "Rovnako to nie je. Päť je viac ako tri.",
            ),
          },
        ],
        hint: L(
          "Porovnej čísla pět a tři. Které je větší?",
          "Porovnaj čísla päť a tri. Ktoré je väčšie?",
        ),
        unknownFeedback: L(
          "Nevadí. Pět je víc než tři, takže víc jablek je v misce s pěti jablky.",
          "Nevadí. Päť je viac ako tri, takže viac jabĺk je v miske s piatimi jablkami.",
        ),
      },
      {
        id: "pt-kruh",
        skillId: "poznat-tvary",
        visual: { kind: "shape", shape: "circle" },
        situation: L(
            "Na obrázku je kulatý tvar bez rohů, jako míč z boku.",
            "Na obrázku je guľatý tvar bez rohov, ako lopta zboku.",
          ),
        prompt: L("Jak se tvar jmenuje?", "Ako sa tvar volá?"),
        options: [
          {
            id: "a",
            text: L("Kruh.", "Kruh."),
            correct: true,
            feedback: L(
              "Ano. Kulatý tvar bez rohů je kruh.",
              "Áno. Guľatý tvar bez rohov je kruh.",
            ),
          },
          {
            id: "b",
            text: L("Čtverec.", "Štvorec."),
            correct: false,
            feedback: L(
              "Čtverec má čtyři strany a čtyři rohy. Kulatý tvar bez rohů je kruh.",
              "Štvorec má štyri strany a štyri rohy. Guľatý tvar bez rohov je kruh.",
            ),
          },
          {
            id: "c",
            text: L("Trojúhelník.", "Trojuholník."),
            correct: false,
            feedback: L(
              "Trojúhelník má tři strany a tři rohy. Kulatý tvar bez rohů je kruh.",
              "Trojuholník má tri strany a tri rohy. Guľatý tvar bez rohov je kruh.",
            ),
          },
        ],
        hint: L(
          "Kulatý a bez rohů.",
          "Guľatý a bez rohov.",
        ),
        unknownFeedback: L(
          "Nevadí. Kulatý tvar bez rohů je kruh. Čtverec má čtyři rohy a trojúhelník tři.",
          "Nevadí. Guľatý tvar bez rohov je kruh. Štvorec má štyri rohy a trojuholník tri.",
        ),
      },
      {
        id: "pt-ctverec-strany",
        skillId: "poznat-tvary",
        visual: { kind: "shape", shape: "square" },
        situation: L(
            "Na obrázku je čtverec. Jeho strany jsou stejně dlouhé.",
            "Na obrázku je štvorec. Jeho strany sú rovnako dlhé.",
          ),
        prompt: L("Kolik stran má čtverec?", "Koľko strán má štvorec?"),
        options: [
          {
            id: "a",
            text: L("Čtyři.", "Štyri."),
            correct: true,
            feedback: L(
              "Ano. Čtverec má čtyři strany a čtyři rohy.",
              "Áno. Štvorec má štyri strany a štyri rohy.",
            ),
          },
          {
            id: "b",
            text: L("Tři.", "Tri."),
            correct: false,
            feedback: L(
              "Tři strany má trojúhelník. Čtverec má čtyři strany.",
              "Tri strany má trojuholník. Štvorec má štyri strany.",
            ),
          },
          {
            id: "c",
            text: L("Žádnou, je kulatý.", "Žiadnu, je guľatý."),
            correct: false,
            feedback: L(
              "Kulatý bez stran je kruh. Čtverec má čtyři strany.",
              "Guľatý bez strán je kruh. Štvorec má štyri strany.",
            ),
          },
        ],
        hint: L(
          "Spočítej strany dokola, jednu po druhé.",
          "Spočítať strany dokola, jednu po druhej.",
        ),
        unknownFeedback: L(
          "Nevadí. Čtverec má čtyři stejně dlouhé strany a čtyři rohy.",
          "Nevadí. Štvorec má štyri rovnako dlhé strany a štyri rohy.",
        ),
      },
      {
        id: "pt-vzor",
        skillId: "vzory-a-rady",
        visual: { kind: "pattern", sequence: ["circle", "square", "circle", "square"] },
        situation: L(
            "Vzor jde takto: kruh, čtverec, kruh, čtverec, …",
            "Vzor ide takto: kruh, štvorec, kruh, štvorec, …",
          ),
        prompt: L("Co patří dál?", "Čo patrí ďalej?"),
        options: [
          {
            id: "a",
            text: L("Kruh.", "Kruh."),
            correct: true,
            feedback: L(
              "Ano. Tvary se střídají: po čtverci zase kruh.",
              "Áno. Tvary sa striedajú: po štvorci zase kruh.",
            ),
          },
          {
            id: "b",
            text: L("Čtverec.", "Štvorec."),
            correct: false,
            feedback: L(
              "Čtverec už byl. Ve vzoru se střídají, takže dál patří kruh.",
              "Štvorec už bol. Vo vzore sa striedajú, takže ďalej patrí kruh.",
            ),
          },
          {
            id: "c",
            text: L("Trojúhelník.", "Trojuholník."),
            correct: false,
            feedback: L(
              "Trojúhelník ve vzoru není. Střídá se kruh a čtverec, dál patří kruh.",
              "Trojuholník vo vzore nie je. Strieda sa kruh a štvorec, ďalej patrí kruh.",
            ),
          },
        ],
        hint: L(
          "Řekni si vzor nahlas: kruh, čtverec, kruh, čtverec…",
          "Povedz si vzor nahlas: kruh, štvorec, kruh, štvorec…",
        ),
        unknownFeedback: L(
          "Nevadí. Vzor střídá kruh a čtverec. Po čtverci patří dál kruh.",
          "Nevadí. Vzor strieda kruh a štvorec. Po štvorci patrí ďalej kruh.",
        ),
      },
      {
        id: "pt-rada-cisel",
        skillId: "vzory-a-rady",
        visual: { kind: "number-sequence", numbers: [1, 2, 3] },
        situation: L(
            "Číselná řada jde takto: 1, 2, 3, …",
            "Číselný rad ide takto: 1, 2, 3, …",
          ),
        prompt: L("Které číslo patří dál?", "Ktoré číslo patrí ďalej?"),
        options: [
          {
            id: "a",
            text: L("Číslo 4.", "Číslo 4."),
            correct: true,
            feedback: L(
              "Ano. Po trojce následuje čtyřka.",
              "Áno. Po trojke nasleduje štvorka.",
            ),
          },
          {
            id: "b",
            text: L("Číslo 2.", "Číslo 2."),
            correct: false,
            feedback: L(
              "Dvojka už v řadě byla. Po trojce následuje čtyřka.",
              "Dvojka už v rade bola. Po trojke nasleduje štvorka.",
            ),
          },
          {
            id: "c",
            text: L("Číslo 10.", "Číslo 10."),
            correct: false,
            feedback: L(
              "Desítka je dál. Hned po trojce následuje čtyřka.",
              "Desiatka je ďalej. Hneď po trojke nasleduje štvorka.",
            ),
          },
        ],
        hint: L(
          "Počítej nahlas: jedna, dvě, tři…",
          "Počítaj nahlas: jedna, dve, tri…",
        ),
        unknownFeedback: L(
          "Nevadí. Řada 1, 2, 3 pokračuje číslem 4.",
          "Nevadí. Rad 1, 2, 3 pokračuje číslom 4.",
        ),
      },
    ],
  },
  {
    id: "rocni-obdobi-a-pocasi",
    world: "priroda",
    icon: "☀",
    title: L("Příroda a počasí", "Príroda a počasie"),
    subtitle: L(
      "Poznat jaro, léto, podzim a zimu a obléct se podle počasí.",
      "Poznať jar, leto, jeseň a zimu a obliecť sa podľa počasia.",
    ),
    goal: L(
      "Cíl: poznat čtyři roční období podle přírody a zvolit oblečení podle počasí. Klidně a bez spěchu.",
      "Cieľ: poznať štyri ročné obdobia podľa prírody a zvoliť oblečenie podľa počasia. Pokojne a bez náhlenia.",
    ),
    ageHint: L(
      "S dospělým obvykle od 2 let, samostatně obvykle od 5 let. Horní věková hranice není.",
      "S dospelým zvyčajne od 2 rokov, samostatne zvyčajne od 5 rokov. Horná veková hranica nie je.",
    ),
    adultNote: L(
      "Pozorování počasí a ročních období pomáhá plánovat den a oblečení. Modul nedává předpověď ani zdravotní doporučení.",
      "Pozorovanie počasia a ročných období pomáha plánovať deň a oblečenie. Modul nedáva predpoveď ani zdravotné odporúčanie.",
    ),
    reviewStatus: "pending-review",
    reviewNote: REVIEW_NOTE,
    modes: [...ALL_MODES],
    skills: [
      {
        id: "poznat-rocni-obdobi",
        title: L("Poznat roční období", "Poznať ročné obdobie"),
        description: L(
          "Přiřadit jaro, léto, podzim a zimu k tomu, co vidíme venku.",
          "Priradiť jar, leto, jeseň a zimu k tomu, čo vidíme vonku.",
        ),
      },
      {
        id: "pocasi-dnes",
        title: L("Počasí dnes", "Počasie dnes"),
        description: L(
          "Popsat počasí: slunce, déšť, sníh, vítr nebo mráz.",
          "Opísať počasie: slnko, dážď, sneh, vietor alebo mráz.",
        ),
      },
      {
        id: "obleceni-podle-pocasi",
        title: L("Oblečení podle počasí", "Oblečenie podľa počasia"),
        description: L(
          "Zvolit oblečení a pomůcky podle toho, jaké je počasí.",
          "Zvoliť oblečenie a pomôcky podľa toho, aké je počasie.",
        ),
      },
      {
        id: "zmeny-v-prirode",
        title: L("Změny v přírodě", "Zmeny v prírode"),
        description: L(
          "Všimnout si květů, listí a dalších změn během roku.",
          "Všimnúť si kvety, lístie a ďalšie zmeny počas roka.",
        ),
      },
    ],
    lessons: [
      {
        id: "ctyri-obdobi",
        title: L("Čtyři roční období", "Štyri ročné obdobia"),
        body: [
          L(
            "Rok má čtyři roční období: jaro, léto, podzim a zimu. Na jaře kvetou květiny a stromy mají nové listy. V létě bývá teplo a den je dlouhý.",
            "Rok má štyri ročné obdobia: jar, leto, jeseň a zimu. Na jar kvitnú kvety a stromy majú nové listy. V lete býva teplo a deň je dlhý.",
          ),
          L(
            "Na podzim listí žloutne a padá ze stromů. V zimě bývá chladno a může padat sníh. Po zimě zase přichází jaro.",
            "Na jeseň lístie žltne a padá zo stromov. V zime býva chladno a môže padať sneh. Po zime zase prichádza jar.",
          ),
        ],
        skillIds: ["poznat-rocni-obdobi", "zmeny-v-prirode"],
      },
      {
        id: "pocasi-a-obleceni",
        title: L("Počasí a oblečení", "Počasie a oblečenie"),
        body: [
          L(
            "Počasí se mění i během jednoho období. Když prší, pomůže pláštěnka nebo deštník. Když je mráz a sněží, pomůže teplá čepice, rukavice a teplé boty.",
            "Počasie sa mení aj počas jedného obdobia. Keď prší, pomôže pršiplášť alebo dáždnik. Keď je mráz a sneží, pomôže teplá čiapka, rukavice a teplé topánky.",
          ),
          L(
            "Před odchodem ven se podíváme z okna nebo na teploměr a zvolíme oblečení podle toho, co vidíme.",
            "Pred odchodom von sa pozrieme z okna alebo na teplomer a zvolíme oblečenie podľa toho, čo vidíme.",
          ),
        ],
        skillIds: ["pocasi-dnes", "obleceni-podle-pocasi"],
      },
    ],
    activities: [
      {
        id: "ro-snih",
        skillId: "poznat-rocni-obdobi",
        situation: L(
            "Venku padá sníh a na zemi je bílá pokrývka.",
            "Vonku padá sneh a na zemi je biela pokrývka.",
          ),
        prompt: L("Které roční období to nejspíš je?", "Ktoré ročné obdobie to najskôr je?"),
        options: [
          {
            id: "a",
            text: L("Zima.", "Zima."),
            correct: true,
            feedback: L(
              "Ano. Sníh a chlad patří nejčastěji k zimě.",
              "Áno. Sneh a chlad patria najčastejšie k zime.",
            ),
          },
          {
            id: "b",
            text: L("Léto.", "Leto."),
            correct: false,
            feedback: L(
              "V létě bývá teplo a sníh nepadá. Sníh patří k zimě.",
              "V lete býva teplo a sneh nepadá. Sneh patrí k zime.",
            ),
          },
          {
            id: "c",
            text: L("Jaro.", "Jar."),
            correct: false,
            feedback: L(
              "Na jaře kvetou květiny a rostou nové listy. Sníh patří k zimě.",
              "Na jar kvitnú kvety a rastú nové listy. Sneh patrí k zime.",
            ),
          },
        ],
        hint: L(
          "Sníh a chlad.",
          "Sneh a chlad.",
        ),
        unknownFeedback: L(
          "Nevadí. Sníh a bílá pokrývka patří nejčastěji k zimě.",
          "Nevadí. Sneh a biela pokrývka patria najčastejšie k zime.",
        ),
      },
      {
        id: "ro-kvety",
        skillId: "zmeny-v-prirode",
        situation: L(
            "Stromy mají nové zelené listy a kvetou květiny.",
            "Stromy majú nové zelené listy a kvitnú kvety.",
          ),
        prompt: L("Které roční období to je?", "Ktoré ročné obdobie to je?"),
        options: [
          {
            id: "a",
            text: L("Jaro.", "Jar."),
            correct: true,
            feedback: L(
              "Ano. Nové listy a květy patří k jaru.",
              "Áno. Nové listy a kvety patria k jari.",
            ),
          },
          {
            id: "b",
            text: L("Podzim.", "Jeseň."),
            correct: false,
            feedback: L(
              "Na podzim listí žloutne a padá. Nové listy a květy patří k jaru.",
              "Na jeseň lístie žltne a padá. Nové listy a kvety patria k jari.",
            ),
          },
          {
            id: "c",
            text: L("Zima.", "Zima."),
            correct: false,
            feedback: L(
              "V zimě bývá chladno a stromy nové listy nemají. Květy patří k jaru.",
              "V zime býva chladno a stromy nové listy nemajú. Kvety patria k jari.",
            ),
          },
        ],
        hint: L(
          "Nové listy a květy po zimě.",
          "Nové listy a kvety po zime.",
        ),
        unknownFeedback: L(
          "Nevadí. Nové zelené listy a květy patří k jaru.",
          "Nevadí. Nové zelené listy a kvety patria k jari.",
        ),
      },
      {
        id: "ro-listi",
        skillId: "poznat-rocni-obdobi",
        situation: L(
            "Listí na stromech je žluté a oranžové a padá na zem.",
            "Lístie na stromoch je žlté a oranžové a padá na zem.",
          ),
        prompt: L("Které roční období to je?", "Ktoré ročné obdobie to je?"),
        options: [
          {
            id: "a",
            text: L("Podzim.", "Jeseň."),
            correct: true,
            feedback: L(
              "Ano. Barevné padající listí patří k podzimu.",
              "Áno. Farebné padajúce lístie patrí k jeseni.",
            ),
          },
          {
            id: "b",
            text: L("Jaro.", "Jar."),
            correct: false,
            feedback: L(
              "Na jaře listy rostou nové a zelené. Padající barevné listí patří k podzimu.",
              "Na jar listy rastú nové a zelené. Padajúce farebné lístie patrí k jeseni.",
            ),
          },
          {
            id: "c",
            text: L("Léto.", "Leto."),
            correct: false,
            feedback: L(
              "V létě jsou listy zelené a den je dlouhý. Padající barevné listí patří k podzimu.",
              "V lete sú listy zelené a deň je dlhý. Padajúce farebné lístie patrí k jeseni.",
            ),
          },
        ],
        hint: L(
          "Žluté a oranžové listí padá ze stromů.",
          "Žlté a oranžové lístie padá zo stromov.",
        ),
        unknownFeedback: L(
          "Nevadí. Barevné listí, které padá ze stromů, patří k podzimu.",
          "Nevadí. Farebné lístie, ktoré padá zo stromov, patrí k jeseni.",
        ),
      },
      {
        id: "ro-dest",
        skillId: "obleceni-podle-pocasi",
        situation: L(
            "Venku prší a jdeme ven na procházku.",
            "Vonku prší a ideme von na prechádzku.",
          ),
        prompt: L("Co si vzít s sebou?", "Čo si vziať so sebou?"),
        options: [
          {
            id: "a",
            text: L("Pláštěnku nebo deštník.", "Pršiplášť alebo dáždnik."),
            correct: true,
            feedback: L(
              "Ano. Pláštěnka nebo deštník chrání před deštěm.",
              "Áno. Pršiplášť alebo dáždnik chráni pred dažďom.",
            ),
          },
          {
            id: "b",
            text: L("Sluneční brýle a sandály.", "Slnečné okuliare a sandále."),
            correct: false,
            feedback: L(
              "Do deště se hodí pláštěnka nebo deštník a pevné boty.",
              "Do dažďa sa hodí pršiplášť alebo dáždnik a pevné topánky.",
            ),
          },
          {
            id: "c",
            text: L("Jen tričko bez bundy.", "Len tričko bez bundy."),
            correct: false,
            feedback: L(
              "V dešti by tričko zmoklo. Pomůže pláštěnka nebo deštník.",
              "V daždi by tričko zmoklo. Pomôže pršiplášť alebo dáždnik.",
            ),
          },
        ],
        hint: L(
          "Něco proti dešti.",
          "Niečo proti dažďu.",
        ),
        unknownFeedback: L(
          "Nevadí. Když prší, pomůže pláštěnka nebo deštník.",
          "Nevadí. Keď prší, pomôže pršiplášť alebo dáždnik.",
        ),
      },
      {
        id: "ro-mraz",
        skillId: "obleceni-podle-pocasi",
        situation: L(
            "Venku je mráz, sněží a fouká studený vítr.",
            "Vonku je mráz, sneží a fúka studený vietor.",
          ),
        prompt: L("Jaké oblečení se hodí?", "Aké oblečenie sa hodí?"),
        options: [
          {
            id: "a",
            text: L(
              "Teplá bunda, čepice, rukavice a teplé boty.",
              "Teplá bunda, čiapka, rukavice a teplé topánky.",
            ),
            correct: true,
            feedback: L(
              "Ano. V mrazu a sněhu pomůže teplé oblečení od hlavy po paty.",
              "Áno. V mraze a snehu pomôže teplé oblečenie od hlavy po päty.",
            ),
          },
          {
            id: "b",
            text: L("Kraťasy a tričko.", "Kraťasy a tričko."),
            correct: false,
            feedback: L(
              "V mrazu by v kraťasech byla velká zima. Hodí se teplá bunda, čepice a rukavice.",
              "V mraze by v kraťasoch bola veľká zima. Hodí sa teplá bunda, čiapka a rukavice.",
            ),
          },
          {
            id: "c",
            text: L("Plavky a sandály.", "Plavky a sandále."),
            correct: false,
            feedback: L(
              "Plavky patří k vodě v létě. Do mrazu a sněhu patří teplé oblečení.",
              "Plavky patria k vode v lete. Do mrazu a snehu patrí teplé oblečenie.",
            ),
          },
        ],
        hint: L(
          "Teplé oblečení na celé tělo.",
          "Teplé oblečenie na celé telo.",
        ),
        unknownFeedback: L(
          "Nevadí. V mrazu a sněhu pomůže teplá bunda, čepice, rukavice a teplé boty.",
          "Nevadí. V mraze a snehu pomôže teplá bunda, čiapka, rukavice a teplé topánky.",
        ),
      },
      {
        id: "ro-leto",
        skillId: "pocasi-dnes",
        situation: L(
            "Svítí slunce, je teplo a den je dlouhý. Večer je dlouho světlo.",
            "Svieti slnko, je teplo a deň je dlhý. Večer je dlho svetlo.",
          ),
        prompt: L("Které roční období to nejspíš je?", "Ktoré ročné obdobie to najskôr je?"),
        options: [
          {
            id: "a",
            text: L("Léto.", "Leto."),
            correct: true,
            feedback: L(
              "Ano. Teplo a dlouhý den patří nejčastěji k létu.",
              "Áno. Teplo a dlhý deň patria najčastejšie k letu.",
            ),
          },
          {
            id: "b",
            text: L("Zima.", "Zima."),
            correct: false,
            feedback: L(
              "V zimě bývá chladno a den je krátký. Teplo a dlouhý den patří k létu.",
              "V zime býva chladno a deň je krátky. Teplo a dlhý deň patria k letu.",
            ),
          },
          {
            id: "c",
            text: L("Podzim.", "Jeseň."),
            correct: false,
            feedback: L(
              "Na podzim se den zkracuje a listí padá. Teplo a dlouhý den patří k létu.",
              "Na jeseň sa deň skracuje a lístie padá. Teplo a dlhý deň patria k letu.",
            ),
          },
        ],
        hint: L(
          "Teplo a dlouho světlo.",
          "Teplo a dlho svetlo.",
        ),
        unknownFeedback: L(
          "Nevadí. Teplo a dlouhý den patří nejčastěji k létu.",
          "Nevadí. Teplo a dlhý deň patria najčastejšie k letu.",
        ),
      },
    ],
  },
  {
    id: "cas-a-denni-plan",
    world: "zivotni-dovednosti",
    icon: "◷",
    title: L("Můj den a hodiny", "Môj deň a hodiny"),
    subtitle: L(
      "Části dne, hodiny, dny v týdnu a pořadí činností.",
      "Časti dňa, hodiny, dni v týždni a poradie činností.",
    ),
    goal: L(
      "Cíl: poznat části dne, přečíst celou hodinu, znát pořadí dnů a seřadit denní plán. Klidně a bez spěchu.",
      "Cieľ: poznať časti dňa, prečítať celú hodinu, poznať poradie dní a zoradiť denný plán. Pokojne a bez náhlenia.",
    ),
    ageHint: L(
      "S dospělým obvykle od 4 let, samostatně obvykle od 6 let. Horní věková hranice není.",
      "S dospelým zvyčajne od 4 rokov, samostatne zvyčajne od 6 rokov. Horná veková hranica nie je.",
    ),
    adultNote: L(
      "Přehledný denní plán pomáhá každému věku. Modul nepoužívá časový tlak, tresty ani odpočítávání.",
      "Prehľadný denný plán pomáha každému veku. Modul nepoužíva časový tlak, tresty ani odpočítavanie.",
    ),
    reviewStatus: "pending-review",
    reviewNote: REVIEW_NOTE,
    modes: [...ALL_MODES],
    skills: [
      {
        id: "casti-dne",
        title: L("Části dne", "Časti dňa"),
        description: L(
          "Poznat ráno, poledne, odpoledne, večer a noc.",
          "Poznať ráno, poludnie, popoludnie, večer a noc.",
        ),
      },
      {
        id: "hodiny-zaklad",
        title: L("Hodiny — základ", "Hodiny — základ"),
        description: L(
          "Přečíst celou hodinu na hodinách s ručičkami.",
          "Prečítať celú hodinu na hodinách s ručičkami.",
        ),
      },
      {
        id: "dny-v-tydnu",
        title: L("Dny v týdnu", "Dni v týždni"),
        description: L(
          "Znát pořadí dnů od pondělí do neděle.",
          "Poznať poradie dní od pondelka do nedele.",
        ),
      },
      {
        id: "poradi-denniho-planu",
        title: L("Pořadí denního plánu", "Poradie denného plánu"),
        description: L(
          "Seřadit činnosti dne: co je první a co potom.",
          "Zoradiť činnosti dňa: čo je prvé a čo potom.",
        ),
      },
    ],
    lessons: [
      {
        id: "den-ma-casti",
        title: L("Den má části", "Deň má časti"),
        body: [
          L(
            "Den začíná ránem, kdy vstáváme a snídáme. V poledne bývá oběd. Odpoledne je čas na práci, učení nebo procházku a večer se den chýlí ke konci. V noci spíme.",
            "Deň sa začína ránom, keď vstávame a raňajkujeme. Na poludnie býva obed. Popoludní je čas na prácu, učenie alebo prechádzku a večer sa deň chýli ku koncu. V noci spíme.",
          ),
          L(
            "Týden má sedm dnů: pondělí, úterý, středa, čtvrtek, pátek, sobota a neděle. Po neděli zase přichází pondělí.",
            "Týždeň má sedem dní: pondelok, utorok, streda, štvrtok, piatok, sobota a nedeľa. Po nedeli zase prichádza pondelok.",
          ),
        ],
        skillIds: ["casti-dne", "dny-v-tydnu"],
      },
      {
        id: "hodiny-a-plan",
        title: L("Hodiny a plán", "Hodiny a plán"),
        body: [
          L(
            "Na hodinách s ručičkami ukazuje krátká ručička hodinu a dlouhá ručička minuty. Když dlouhá ručička míří nahoru na dvanáctku, je právě celá hodina.",
            "Na hodinách s ručičkami ukazuje krátka ručička hodinu a dlhá ručička minúty. Keď dlhá ručička mieri nahor na dvanástku, je práve celá hodina.",
          ),
          L(
            "Denní plán řadí činnosti za sebou: nejdřív snídaně, potom cesta, potom další činnost. Plán pomáhá vědět, co bude dál, a může se podle potřeby změnit.",
            "Denný plán radí činnosti za sebou: najprv raňajky, potom cesta, potom ďalšia činnosť. Plán pomáha vedieť, čo bude ďalej, a môže sa podľa potreby zmeniť.",
          ),
        ],
        skillIds: ["hodiny-zaklad", "poradi-denniho-planu"],
      },
    ],
    activities: [
      {
        id: "cd-rano",
        skillId: "casti-dne",
        situation: L(
            "Vstáváme z postele a chystáme snídani. Venku se rozednívá.",
            "Vstávame z postele a chystáme raňajky. Vonku sa rozvidnieva.",
          ),
        prompt: L("Která část dne to je?", "Ktorá časť dňa to je?"),
        options: [
          {
            id: "a",
            text: L("Ráno.", "Ráno."),
            correct: true,
            feedback: L(
              "Ano. Vstávání a snídaně patří k ránu.",
              "Áno. Vstávanie a raňajky patria k ránu.",
            ),
          },
          {
            id: "b",
            text: L("Večer.", "Večer."),
            correct: false,
            feedback: L(
              "Večer se den chýlí ke konci a chystáme se ke spánku. Vstávání patří k ránu.",
              "Večer sa deň chýli ku koncu a chystáme sa na spánok. Vstávanie patrí k ránu.",
            ),
          },
          {
            id: "c",
            text: L("Noc.", "Noc."),
            correct: false,
            feedback: L(
              "V noci spíme a je tma. Rozednívání a snídaně patří k ránu.",
              "V noci spíme a je tma. Rozvidnievanie a raňajky patria k ránu.",
            ),
          },
        ],
        hint: L(
          "Vstávání a snídaně.",
          "Vstávanie a raňajky.",
        ),
        unknownFeedback: L(
          "Nevadí. Vstávání a snídaně patří k ránu, na začátek dne.",
          "Nevadí. Vstávanie a raňajky patria k ránu, na začiatok dňa.",
        ),
      },
      {
        id: "cd-poledne",
        skillId: "casti-dne",
        situation: L(
            "Slunce je vysoko na obloze a chystá se oběd.",
            "Slnko je vysoko na oblohe a chystá sa obed.",
          ),
        prompt: L("Která část dne to je?", "Ktorá časť dňa to je?"),
        options: [
          {
            id: "a",
            text: L("Poledne.", "Poludnie."),
            correct: true,
            feedback: L(
              "Ano. Oběd a slunce vysoko patří k poledni.",
              "Áno. Obed a slnko vysoko patria k poludniu.",
            ),
          },
          {
            id: "b",
            text: L("Ráno.", "Ráno."),
            correct: false,
            feedback: L(
              "Ráno vstáváme a snídáme. Oběd patří k poledni.",
              "Ráno vstávame a raňajkujeme. Obed patrí k poludniu.",
            ),
          },
          {
            id: "c",
            text: L("Večer.", "Večer."),
            correct: false,
            feedback: L(
              "Večer slunce zapadá. Slunce vysoko a oběd patří k poledni.",
              "Večer slnko zapadá. Slnko vysoko a obed patria k poludniu.",
            ),
          },
        ],
        hint: L(
          "Oběd uprostřed dne.",
          "Obed uprostred dňa.",
        ),
        unknownFeedback: L(
          "Nevadí. Slunce vysoko na obloze a oběd patří k poledni, doprostřed dne.",
          "Nevadí. Slnko vysoko na oblohe a obed patria k poludniu, doprostred dňa.",
        ),
      },
      {
        id: "cd-hodiny-tri",
        skillId: "hodiny-zaklad",
        visual: { kind: "clock", hour: 3, minute: 0 },
        situation: L(
            "Na hodinách míří krátká ručička na trojku a dlouhá ručička nahoru na dvanáctku.",
            "Na hodinách mieri krátka ručička na trojku a dlhá ručička nahor na dvanástku.",
          ),
        prompt: L("Kolik je hodin?", "Koľko je hodín?"),
        options: [
          {
            id: "a",
            text: L("Tři hodiny.", "Tri hodiny."),
            correct: true,
            feedback: L(
              "Ano. Krátká ručička na trojce a dlouhá nahoře znamená tři hodiny.",
              "Áno. Krátka ručička na trojke a dlhá hore znamená tri hodiny.",
            ),
          },
          {
            id: "b",
            text: L("Dvanáct hodin.", "Dvanásť hodín."),
            correct: false,
            feedback: L(
              "Dvanáctku ukazuje dlouhá ručička, to znamená celou hodinu. Krátká ručička na trojce říká, že jsou tři hodiny.",
              "Dvanástku ukazuje dlhá ručička, to znamená celú hodinu. Krátka ručička na trojke hovorí, že sú tri hodiny.",
            ),
          },
          {
            id: "c",
            text: L("Šest hodin.", "Šesť hodín."),
            correct: false,
            feedback: L(
              "Šestku by ukazovala krátká ručička dole. Tady je krátká ručička na trojce, takže jsou tři hodiny.",
              "Šestku by ukazovala krátka ručička dole. Tu je krátka ručička na trojke, takže sú tri hodiny.",
            ),
          },
        ],
        hint: L(
          "Hodinu ukazuje krátká ručička.",
          "Hodinu ukazuje krátka ručička.",
        ),
        unknownFeedback: L(
          "Nevadí. Krátká ručička ukazuje hodinu — tady trojku. Dlouhá ručička nahoře znamená celou hodinu. Jsou tři hodiny.",
          "Nevadí. Krátka ručička ukazuje hodinu — tu trojku. Dlhá ručička hore znamená celú hodinu. Sú tri hodiny.",
        ),
      },
      {
        id: "cd-den-po-pondeli",
        skillId: "dny-v-tydnu",
        situation: L(
            "Dnes je pondělí, první den týdne.",
            "Dnes je pondelok, prvý deň týždňa.",
          ),
        prompt: L("Který den bude zítra?", "Ktorý deň bude zajtra?"),
        options: [
          {
            id: "a",
            text: L("Úterý.", "Utorok."),
            correct: true,
            feedback: L(
              "Ano. Po pondělí následuje úterý.",
              "Áno. Po pondelku nasleduje utorok.",
            ),
          },
          {
            id: "b",
            text: L("Pátek.", "Piatok."),
            correct: false,
            feedback: L(
              "Pátek je až ke konci pracovního týdne. Hned po pondělí je úterý.",
              "Piatok je až ku koncu pracovného týždňa. Hneď po pondelku je utorok.",
            ),
          },
          {
            id: "c",
            text: L("Neděle.", "Nedeľa."),
            correct: false,
            feedback: L(
              "Neděle je poslední den týdne. Po pondělí následuje úterý.",
              "Nedeľa je posledný deň týždňa. Po pondelku nasleduje utorok.",
            ),
          },
        ],
        hint: L(
          "Řekni si dny nahlas: pondělí, úterý…",
          "Povedz si dni nahlas: pondelok, utorok…",
        ),
        unknownFeedback: L(
          "Nevadí. Týden jde pondělí, úterý, středa a dál. Po pondělí je úterý.",
          "Nevadí. Týždeň ide pondelok, utorok, streda a ďalej. Po pondelku je utorok.",
        ),
      },
      {
        id: "cd-poradi-rana",
        skillId: "poradi-denniho-planu",
        situation: L(
            "Ranní plán má tři kroky: snídaně, oblékání a cesta ven.",
            "Ranný plán má tri kroky: raňajky, obliekanie a cesta von.",
          ),
        prompt: L("Který krok je v plánu první?", "Ktorý krok je v pláne prvý?"),
        options: [
          {
            id: "a",
            text: L("Snídaně.", "Raňajky."),
            correct: true,
            feedback: L(
              "Ano. V tomto plánu je první snídaně, potom oblékání a cesta ven.",
              "Áno. V tomto pláne sú prvé raňajky, potom obliekanie a cesta von.",
            ),
          },
          {
            id: "b",
            text: L("Cesta ven.", "Cesta von."),
            correct: false,
            feedback: L(
              "Cesta ven je v plánu až poslední, po snídani a oblékání.",
              "Cesta von je v pláne až posledná, po raňajkách a obliekaní.",
            ),
          },
          {
            id: "c",
            text: L("Oblékání.", "Obliekanie."),
            correct: false,
            feedback: L(
              "Oblékání je v plánu druhé. První je snídaně.",
              "Obliekanie je v pláne druhé. Prvé sú raňajky.",
            ),
          },
        ],
        hint: L(
          "Plán čteme od začátku: snídaně, oblékání, cesta ven.",
          "Plán čítame od začiatku: raňajky, obliekanie, cesta von.",
        ),
        unknownFeedback: L(
          "Nevadí. Plán jde snídaně, oblékání a nakonec cesta ven. První je snídaně.",
          "Nevadí. Plán ide raňajky, obliekanie a nakoniec cesta von. Prvé sú raňajky.",
        ),
      },
      {
        id: "cd-vecer",
        skillId: "casti-dne",
        situation: L(
            "Venku se stmívá, chystá se večeře a po ní odpočinek před spánkem.",
            "Vonku sa stmieva, chystá sa večera a po nej odpočinok pred spánkom.",
          ),
        prompt: L("Která část dne to je?", "Ktorá časť dňa to je?"),
        options: [
          {
            id: "a",
            text: L("Večer.", "Večer."),
            correct: true,
            feedback: L(
              "Ano. Stmívání a večeře patří k večeru.",
              "Áno. Stmievanie a večera patria k večeru.",
            ),
          },
          {
            id: "b",
            text: L("Poledne.", "Poludnie."),
            correct: false,
            feedback: L(
              "V poledne je slunce vysoko a bývá oběd. Stmívání a večeře patří k večeru.",
              "Na poludnie je slnko vysoko a býva obed. Stmievanie a večera patria k večeru.",
            ),
          },
          {
            id: "c",
            text: L("Ráno.", "Ráno."),
            correct: false,
            feedback: L(
              "Ráno se rozednívá a snídáme. Stmívání a večeře patří k večeru.",
              "Ráno sa rozvidnieva a raňajkujeme. Stmievanie a večera patria k večeru.",
            ),
          },
        ],
        hint: L(
          "Stmívá se a chystá se večeře.",
          "Stmieva sa a chystá sa večera.",
        ),
        unknownFeedback: L(
          "Nevadí. Stmívání, večeře a odpočinek před spánkem patří k večeru.",
          "Nevadí. Stmievanie, večera a odpočinok pred spánkom patria k večeru.",
        ),
      },
    ],
  },
];

/** Modul podle id, nebo undefined. */
export function learningModuleById(id: string): LearningModule | undefined {
  return LEARNING_MODULES.find((module) => module.id === id);
}
