/**
 * Průvodce pro rodiče (1.18.3) — texty kroků.
 *
 * Každý krok = jedna obrazovka, jedno téma: co to je, co nastavit,
 * proč to tak je. Texty odpovídají skutečnému chování aplikace
 * (obrazovky nastavení, profily, krizová karta, PIN, soukromí) —
 * co aplikace neumí, tu není. Bez žargonu, bez emoji (ikony jsou
 * SVG z MenuIcons, viz ParentsGuide.tsx).
 *
 * Pořadí kroků je pevné: profily → adresa a tahák → AI dispečer →
 * zvuk a hovor → vzhled → rodičovský PIN → soukromí a data.
 */

export type GuideTarget =
  | "profiles"
  | "address"
  | "ai"
  | "sound"
  | "appearance"
  | "pin"
  | "privacy";

export type GuideIcon =
  | "family"
  | "home"
  | "robot"
  | "sound"
  | "palette"
  | "lock"
  | "shield";

export interface GuideStep {
  id: GuideTarget;
  /** Nadpis kroku — stejný název jako v nastavení. */
  title: string;
  icon: GuideIcon;
  /** Jedna věta na úvod kroku. */
  intro: string;
  /** Právě tři body: co to je / co nastavit / proč to tak je. */
  points: { label: string; text: string }[];
  /** Kde to v aplikaci najdete (přesná cesta menu). */
  where: string;
}

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: "profiles",
    title: "Profily dětí",
    icon: "family",
    intro:
      "Nejdřív založte profil pro každé dítě. Trénink, hvězdičky i pokrok pak patří tomu, kdo opravdu trénoval.",
    points: [
      {
        label: "Co to je",
        text: "Každé dítě má vlastní profil — jméno, avatara, adresu a svůj pokrok. Hraje vždycky jen aktivní profil.",
      },
      {
        label: "Co nastavit",
        text: "Přidejte profil pro každé dítě: jméno, věk (nepovinný), avatara, adresu a pro koho je profil (kluk, holka, nebo dospělý — určuje jen oslovení). Na obrazovce Profily přepnete, které dítě právě hraje.",
      },
      {
        label: "Proč to tak je",
        text: "Hvězdičky a pokrok patří tomu, kdo trénoval — děti se pak nepřepisují navzájem. Profil si dítě přepne samo, bez PINu; přidávat, upravovat a mazat profily může jen rodič po odemčení PINem. Poslední profil smazat nejde.",
      },
    ],
    where: "Více → Profily dětí (správa jen po odemčení PINem); přepnutí i ze spodního menu „Profily“.",
  },
  {
    id: "address",
    title: "Adresa a tahák",
    icon: "home",
    intro:
      "Adresa dítěte se v tréninku použije místo ukázkové. Krizová karta „Tahák“ je přehled toho, co má dítě při volání po ruce.",
    points: [
      {
        label: "Co to je",
        text: "Jméno, adresa a věk dítěte a údaje krizové karty: upřesnění místa, jak se dostat dovnitř, dospělí v domácnosti, kontakt na blízkého a volitelné zdravotní poznámky.",
      },
      {
        label: "Co nastavit",
        text: "Vyplňte jméno, ulici, číslo domu a město; věk je nepovinný. Na taháku doplňte, co platí u vás doma. Zdravotní poznámky se ukážou jen když to sami zapnete — když povolení vypnete, text poznámek se smaže.",
      },
      {
        label: "Proč to tak je",
        text: "Dispečer se v tréninku ptá na skutečnou adresu, takže si ji dítě zapamatuje. Prázdné položky se na kartě vůbec neobjeví. Jméno, telefon a e-mail se nikam neposílají nikdy. Adresa z taháku se k AI dispečerovi může dostat jen když je AI zapnuté. Profily včetně krizové karty se synchronizují jen se souhlasem rodiče v nastavení účtu; bez něj zůstávají jen v tomto zařízení.",
      },
    ],
    where: "Více → Nastavení → Dítě a rodina → Adresa a tahák (za PINem)",
  },
  {
    id: "ai",
    title: "AI dispečer",
    icon: "robot",
    intro:
      "Když je AI zapnuté a připojení funguje, odpovídá dítěti AI dispečer místo předpřipravených textů. Bez AI jede dál předpřipravený dispečer — dítě nic nepozná.",
    points: [
      {
        label: "Co to je",
        text: "Živé odpovědi dispečera od poskytovatele, kterého si sami vyberete. Výchozí zdarma jsou Groq a Cloudflare — oba netrénují na datech z hovoru. Každý poskytovatel má svůj vlastní klíč, který zůstává jen v tomto zařízení.",
      },
      {
        label: "Co nastavit",
        text: "Zapněte AI, vyberte poskytovatele a vložte jeho klíč. Před prvním hovorem připojení otestujte tlačítkem „Otestovat připojení“. U poskytovatele, který může trénovat na datech (nebo to není ověřené), je potřeba nejdřív výslovně potvrdit, že tomu rozumíte — bez toho se nedá zapnout.",
      },
      {
        label: "Proč to tak je",
        text: "Živé odpovědi trénují věrněji, ale rozhodnutí, komu data z hovoru patří, zůstává na vás. AI nikdy netvrdí, že pomoc je na cestě. Jméno, telefon a e-mail dítěte se do AI nikdy neposílají; adresa z krizové karty jen když je AI zapnuté. Volný hovor je v této verzi dočasně vypnutý pro všechny; scénáře a trénink dál fungují. Safety Core je posílené, ale odborná revize a živý retest stále čekají.",
      },
    ],
    where: "Více → Nastavení → Volání a AI → AI dispečer (za PINem)",
  },
  {
    id: "sound",
    title: "Zvuk a hovor",
    icon: "sound",
    intro:
      "Jak dispečer mluví, jak dítě odpovídá a co mu v hovoru pomůže, když zamrzne nebo se bojí.",
    points: [
      {
        label: "Co to je",
        text: "Předčítání otázek dispečera, klidný režim, záchranné brzdy „Nevím, co říct“ a „Bojím se“, hlasové odpovídání a piktogramy u odpovědí.",
      },
      {
        label: "Co nastavit",
        text: "Předčítání je výchozí zapnuté — hlas jde vypnout i přímo v hovoru přepínačem u dispečera, bez chození do nastavení. Klidný režim vypne animace, na hlas nemá vliv. Brzdy nechte zapnuté. Hlasové odpovídání (mluvení místo klikání) funguje jen v Chrome a Edge; přepis se ukáže k potvrzení a žádná nahrávka se neukládá.",
      },
      {
        label: "Proč to tak je",
        text: "Dítě, které dispečera slyší, trénuje věrněji. Když v hovoru zamrzne nebo se bojí, brzda mu nabídne klidnou kartu s jednoduchou větou — nepočítá se to jako chyba a neubírá hvězdičku. Když v zařízení není český hlas, dispečer mluvit nebude, text zůstane vidět a trénink funguje dál. Pípnutí po vytočení hraje vždy.",
      },
    ],
    where: "Více → Nastavení → Zvuk, jazyk a vzhled → Zvuk a hovor (bez PINu)",
  },
  {
    id: "appearance",
    title: "Vzhled a barvy",
    icon: "palette",
    intro:
      "Motiv, barvy a velikost textu — aby se aplikace dobře četla právě vašemu dítěti.",
    points: [
      {
        label: "Co to je",
        text: "Motiv (světlý, tmavý, nebo podle systému), sedm barevných provedení, tři černá OLED/AMOLED provedení, vlastní barvy, velikost textu a posuvník velikosti prvků.",
      },
      {
        label: "Co nastavit",
        text: "Vyberte, co dítěti vyhovuje. Změna se hned ukáže a hned se uloží. Vzhled se ukládá pro aktivní profil — každé dítě může mít jiný.",
      },
      {
        label: "Proč to tak je",
        text: "Větší text a klidné barvy pomůžou dětem, které hůř čtou. Rozložení a chování aplikace zůstává v obou režimech stejné. Tmavý režim má velmi tmavé pozadí — šetří oči i baterii.",
      },
    ],
    where: "Více → Nastavení → Zvuk, jazyk a vzhled → Vzhled a barvy (bez PINu)",
  },
  {
    id: "pin",
    title: "Rodičovský PIN",
    icon: "lock",
    intro:
      "Čtyři číslice zamykají jen citlivé věci pro rodiče — účet, správu profilů, záznamy hovorů, vlastní situace, AI dispečera, adresu a tahák v nastavení, soukromí a data. Více, běžné nastavení, nápověda a aktualizace jsou bez PINu. Trénink ani tahák se nezamykají.",
    points: [
      {
        label: "Co to je",
        text: "PIN, který se nastaví při prvním vstupu k citlivé věci pro rodiče — zadáte ho dvakrát. Uložený je jen jako otisk (hash) se solí v tomto zařízení, nikdy jako text, a nikam se neposílá.",
      },
      {
        label: "Co nastavit",
        text: "Zvolte PIN, který dítě neuhodne. Změnit ho jde v Nastavení → Zabezpečení a data → Rodičovský PIN. Odemčení platí jen do zavření aplikace — při dalším spuštění jsou citlivé věci zase zamčené, běžné věci dál bez PINu.",
      },
      {
        label: "Proč to tak je",
        text: "Dítě se nedostane k citlivým údajům ani k jejich nastavení — a k tréninku, zvuku, vzhledu, jazyku, nápovědě i aktualizacím se přitom dostane vždycky bez PINu. Špatný PIN znamená jen klidnou hlášku; po 5 pokusech je pauza 30 sekund. Zapomenutý PIN jde resetovat přes přihlášení k rodičovskému účtu; bez účtu jde v aplikaci smazat všechna data v tomto zařízení (smaže profily, pokrok i PIN, nevratně). Tahák s adresou a seznam profilů jsou záměrně čitelné bez PINu, aby je dítě v nouzi našlo hned; upravovat profily může jen rodič po odemčení.",
      },
    ],
    where: "Nastaví se při prvním vstupu k citlivé věci; změna: Více → Nastavení → Zabezpečení a data → Rodičovský PIN",
  },
  {
    id: "privacy",
    title: "Soukromí a data",
    icon: "shield",
    intro:
      "Pokrok, nastavení a profily zůstávají v tomto zařízení, dokud rodič nezapne synchronizaci. Na server jde jen to, co sami zapnete.",
    points: [
      {
        label: "Co to je",
        text: "Anonymní statistiky a smazání všech dat. Souhrnné počty — návštěvy, zahájené a dokončené tréninky, stažení APK, id situace, verze aplikace a anonymní zdroj návštěvy (jen doména odkazu a UTM parametry) — se počítají u všech bez souhlasu, bez cookies a bez ukládání IP adresy. Žádná jména, adresy ani údaje o dítěti; na serveru se uchovávají nejvýš 2 roky.",
      },
      {
        label: "Co nastavit",
        text: "Přepínač Unikátní připojení je souhlas navíc jen s denním otiskem IP pro počet unikátních připojení (IP se neukládá, otisk se do 48 hodin smaže). Když ho vypnete nebo souhlas v cookies liště odmítnete, anonymní součty běží dál a zastaví se jen otisk. Synchronizace dat na server je jen se souhlasem rodiče v Účtu rodiče (Synthesis ID) a jde kdykoli odvolat; po odvolání se data ze serveru vymažou.",
      },
      {
        label: "Proč to tak je",
        text: "Počty nám říkají, jestli aplikace pomáhá, ale nic o vašem dítěti. Všechna data smažete v Nastavení → Zabezpečení a data → Soukromí a data → „Smazat všechna data aplikace“. Smazání je nevratné a aplikace pak bude jako po první instalaci.",
      },
    ],
    where: "Více → Nastavení → Zabezpečení a data → Soukromí a data (za PINem)",
  },
];
